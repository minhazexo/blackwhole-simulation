import { useState, useRef, useEffect, useMemo } from "react";
import { clampAndValidate } from "@/utils/validation";
import type { MouseState, SimulationParams } from "@/types/simulation";
import { physicsBridge } from "@/engine/physics-bridge";
import { pushLiveCamera } from "@/engine/camera-live";
import {
  DEFAULT_AUTO_SPIN,
  MAX_ZOOM,
  MIN_ZOOM,
  createInitialCameraState,
  createInitialCinematicState,
} from "./camera/types";
import type {
  CameraRig,
  CameraState,
  CinematicState,
  TouchState,
} from "./camera/types";
import { useCameraInput } from "./camera/useCameraInput";
import { useCameraTour } from "./camera/useCameraTour";
// Geometric Units: G = c = 1

// Preserve the historical export API of this module. Canonical definitions
// live in ./camera/*; the math helper is re-exported so existing imports
// (e.g. `@/hooks/useCamera`) keep working.
export type {
  CameraState,
  CinematicState,
  TouchState,
  ViewportDimensions,
} from "./camera/types";
export { calculateInitialZoom } from "./camera/cinematic-sequences";

/**
 * Integrates manual and directed camera motion into one pose per frame.
 */
export function useCamera(
  params: SimulationParams,
  setParams: React.Dispatch<React.SetStateAction<SimulationParams>>,
) {
  // Sync auto-spin state to physics bridge
  useEffect(() => {
    physicsBridge.setAutoSpin(!!params.autoSpin);
  }, [params.autoSpin]);

  // --- Source of Truth: Physics Ref ---
  const physicsRef = useRef<CameraState>(createInitialCameraState());

  // React state for rendering synchronization (throttled).
  // Seeded from a fresh factory object (same values as physicsRef's
  // initial state). All updates clone, so identity is never shared.
  const [cameraState, setCameraState] = useState<CameraState>(() =>
    createInitialCameraState(),
  );

  const mouse = useMemo<MouseState>(() => {
    // Normalize derived state from the REACT state (for rendering UI/Uniforms)
    const x = cameraState.theta / (2 * Math.PI);
    const y = cameraState.phi / Math.PI;
    return { x, y };
  }, [cameraState.theta, cameraState.phi]);

  const isDragging = useRef(false);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const touchState = useRef<TouchState>({
    touches: [],
    initialDistance: 0,
    initialAngle: 0,
    initialCenter: { x: 0, y: 0 },
  });

  // Last camera pose pushed to React (theta/phi + timestamp). The loop
  // syncs through this gate so idle auto-spin doesn't re-render the whole
  // App tree 30x/sec. Shared with input handlers via the rig for dedupe.
  // Declared with the other refs (above the rig memo) to avoid TDZ.
  const lastSynced = useRef({ theta: 0, phi: 0, time: 0 });

  // --- Cinematic State Machine (Physics Side) ---
  const cinematicRef = useRef<CinematicState>(createInitialCinematicState());

  const paramsRef = useRef(params);
  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  // Single shared rig passed down to the sub-hooks (no duplicated ref state).
  const rig = useMemo<CameraRig>(
    () => ({
      physicsRef,
      cinematicRef,
      isDragging,
      lastMousePos,
      touchState,
      paramsRef,
      lastSynced,
    }),
    [],
  );

  const tour = useCameraTour(rig, { setParams, setCameraState });
  const { stepCinematic } = tour;
  const input = useCameraInput(rig, {
    setParams,
    setCameraState,
    stopCinematic: tour.stopCinematic,
  });

  // --- Physics Animation Loop ---
  useEffect(() => {
    let animationFrameId: number;
    let frameCount = 0;
    // The live camera bus carries all three coordinates at display rate.
    // Idle/interactive drift is slow → evaluate every 6 frames (10Hz) and
    // push only on real movement (see gate below).
    const ACTIVE_UI_MS = 100;
    const SYNC_INTERVAL_IDLE = 6;
    // Radians of accumulated camera motion that justifies a React sync.
    // Auto-spin advances ~0.001 rad/frame, so idle pushes land roughly
    // every 4-6 frames anyway; the gate's real job is killing the
    // fully-static 30Hz churn (paused velocities, dwell phases).
    const SYNC_EPSILON_RAD = 0.004;
    // Heartbeat so UI/uniforms never go stale while mounted.
    const SYNC_HEARTBEAT_MS = 500;

    const applyMomentum = () => {
      const state = rig.physicsRef.current; // Direct access to shared state
      const cine = rig.cinematicRef.current;
      const now = performance.now();

      // Calculate delta time in seconds (max 0.1s to prevent huge jumps on lag)
      const elapsed = Math.max(0, (now - cine.lastTime) * 0.001);
      const dt = Math.min(elapsed, 0.1);
      cine.lastTime = now;
      // Normalised 60Hz step count. The camera's momentum/damping constants
      // (damping = 0.92, drag velocities) were
      // authored per rendered frame; multiplying by this factor keeps the
      // same feel at 60fps while making the motion refresh-rate independent
      // (a 144Hz panel used to integrate 2.4x faster than a 60Hz one).
      const step = dt * 60;

      if (document.hidden) {
        animationFrameId = requestAnimationFrame(applyMomentum);
        return;
      }
      if (cine.active || cine.recovering) {
        stepCinematic(elapsed);
      } else if (!rig.paramsRef.current.paused) {
        // --- INTERACTIVE MODE: USER CONTROL ---
        // Apply Drag Inertia / Momentum (per-60Hz-frame constants, scaled
        // by the actual elapsed step so the decay is wall-clock based).
        const damping = Math.pow(state.damping, step);
        state.thetaVelocity *= damping;
        state.phiVelocity *= damping;
        state.zoomVelocity *= damping;

        state.theta += state.thetaVelocity * step;
        state.phi += state.phiVelocity * step;

        // Cam Auto-Pan is specified in radians per second.
        const spinSpeed = rig.paramsRef.current.autoSpin ?? DEFAULT_AUTO_SPIN;
        if (
          !rig.isDragging.current &&
          rig.touchState.current.touches.length === 0 &&
          Math.abs(state.thetaVelocity) < 0.0001
        ) {
          state.theta += spinSpeed * dt;
        }

        // Constraints
        state.phi = Math.max(0.001, state.phi);
        state.phi = Math.min(state.phi, Math.PI);
        state.theta = state.theta % (2 * Math.PI);
        if (state.theta < 0) state.theta += 2 * Math.PI;

        // Deadzone
        if (Math.abs(state.thetaVelocity) < 0.00001) state.thetaVelocity = 0;
        if (Math.abs(state.phiVelocity) < 0.00001) state.phiVelocity = 0;
        if (Math.abs(state.zoomVelocity) < 0.00001) state.zoomVelocity = 0;
      }

      // Publish the integrated pose at rAF rate for the renderers (see
      // engine/camera-live). Placed AFTER integration so readers get this
      // tick's pose (≤1 frame lag regardless of rAF ordering). This is what
      // makes camera motion smooth: the React sync below is gated to ~10Hz
      // idle, which would otherwise step the uniforms visibly (judder →
      // dizziness with auto-spin on).
      pushLiveCamera(state.theta, state.phi, state.viewZoom);

      // Only the live readouts need periodic React updates.
      const fastPath = cine.active || cine.recovering;
      frameCount++;
      if (
        fastPath
          ? now - rig.lastSynced.current.time >= ACTIVE_UI_MS
          : frameCount >= SYNC_INTERVAL_IDLE
      ) {
        frameCount = 0;
        // Shortest wrapped distance for theta (mod 2π).
        let dTheta =
          Math.abs(state.theta - rig.lastSynced.current.theta) % (2 * Math.PI);
        if (dTheta > Math.PI) dTheta = 2 * Math.PI - dTheta;
        const dPhi = Math.abs(state.phi - rig.lastSynced.current.phi);
        const heartbeat = now - rig.lastSynced.current.time > SYNC_HEARTBEAT_MS;

        if (
          cine.recovering ||
          (cine.active && !cine.tourPaused) ||
          dTheta > SYNC_EPSILON_RAD ||
          dPhi > SYNC_EPSILON_RAD ||
          heartbeat
        ) {
          rig.lastSynced.current = {
            theta: state.theta,
            phi: state.phi,
            time: now,
          };
          setCameraState({ ...state }); // Clone to trigger re-render

          // Only manual zoom changes are persisted.
          if (!fastPath && Math.abs(state.zoomVelocity) > 0.0001) {
            setParams((prev) => ({
              ...prev,
              zoom: clampAndValidate(
                prev.zoom + state.zoomVelocity * step,
                MIN_ZOOM,
                MAX_ZOOM,
                prev.zoom,
              ),
            }));
          }
        }
      }

      animationFrameId = requestAnimationFrame(applyMomentum);
    };

    animationFrameId = requestAnimationFrame(applyMomentum);
    return () => cancelAnimationFrame(animationFrameId);
  }, [rig, setParams, stepCinematic]);

  return {
    mouse,
    cameraState,
    handleMouseDown: input.handleMouseDown,
    handleMouseMove: input.handleMouseMove,
    handleMouseUp: input.handleMouseUp,
    handleWheel: input.handleWheel,
    handleTouchStart: input.handleTouchStart,
    handleTouchMove: input.handleTouchMove,
    handleTouchEnd: input.handleTouchEnd,
    nudgeCamera: input.nudgeCamera,
    startCinematic: tour.startCinematic,
    startViewpoint: tour.startViewpoint,
    startAllViewpointsTour: tour.startAllViewpointsTour,
    nextViewpoint: tour.nextViewpoint,
    prevViewpoint: tour.prevViewpoint,
    toggleTourPause: tour.toggleTourPause,
    tourPaused: tour.tourPaused,
    goToTourIndex: tour.goToTourIndex,
    reducedMotion: tour.reducedMotion,
    stopCinematic: tour.stopCinematic,
    resetCamera: tour.resetCamera,
    isCinematic: tour.isCinematic,
    cinematicMode: tour.cinematicMode,
    currentViewpointId: tour.currentViewpointId,
    currentViewpointDef: tour.currentViewpointDef,
    tourIndex: tour.tourIndex,
    tourTotal: tour.tourTotal,
  };
}
