import { useCallback, useEffect, useState } from "react";
import type * as React from "react";
import { VIEWPOINTS, TOUR_DWELL_SECONDS } from "@/config/viewpoints.config";
import { horizonRadius } from "@/physics/kerr";
import type { SimulationParams } from "@/types/simulation";
import {
  DEFAULT_AUTO_SPIN,
  DEFAULT_ZOOM,
  createInitialCameraState,
  createInitialCinematicState,
  type CameraRig,
  type CameraState,
  type CinematicMode,
} from "./types";
import {
  ORBIT_MAX_DURATION,
  RECOVER_DURATION,
  VIEWPOINT_FLY_DURATION,
  computeDiveFrame,
  computeOrbitFrame,
  computeViewpointFlyPose,
  orbitFeel,
  smoothstep,
  viewpointPose,
  type CameraPose,
} from "./cinematic-sequences";

interface TourDeps {
  setParams: React.Dispatch<React.SetStateAction<SimulationParams>>;
  setCameraState: React.Dispatch<React.SetStateAction<CameraState>>;
}

function pose({ theta, phi, viewZoom }: CameraState, zoom: number): CameraPose {
  return { theta, phi, zoom: viewZoom ?? zoom };
}

function applyPose(state: CameraState, target: CameraPose) {
  state.theta = target.theta;
  state.phi = target.phi;
  state.viewZoom = target.zoom;
}

/** The camera owns one clock. Controls, flight and dwell all use that clock.
 * Nothing in a tour writes the user's zoom, pause, URL or auto-pan settings. */
export function useCameraTour(
  {
    cinematicRef,
    physicsRef,
    paramsRef,
    isDragging: draggingRef,
    touchState: touchRef,
  }: CameraRig,
  { setParams, setCameraState }: TourDeps,
) {
  const [cinematicMode, setMode] = useState<CinematicMode>(null);
  const [tourIndex, setIndex] = useState(0);
  const [tourPaused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const currentViewpointDef =
    cinematicMode === "viewpoint" || cinematicMode === "viewpoints-tour"
      ? VIEWPOINTS[tourIndex]
      : null;

  useEffect(() => {
    const syncClock = () => {
      cinematicRef.current.lastTime = performance.now();
    };
    document.addEventListener("visibilitychange", syncClock);
    return () => document.removeEventListener("visibilitychange", syncClock);
  }, [cinematicRef]);

  const start = useCallback(
    (mode: NonNullable<CinematicMode>, index = 0) => {
      const def = VIEWPOINTS[index];
      if (!def) return;
      const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")
        .matches;
      const state = physicsRef.current;
      const from = pose(physicsRef.current, paramsRef.current.zoom);
      draggingRef.current = false;
      touchRef.current.touches = [];
      state.thetaVelocity = state.phiVelocity = state.zoomVelocity = 0;
      state.sceneSeconds = 0;
      const previous = cinematicRef.current;
      const cine = {
        ...createInitialCinematicState(),
        active: true,
        mode,
        lastTime: performance.now(),
        startParams: previous.recovering ? previous.startParams : from,
        from,
        tourIndex: index,
        tourPaused: reduced,
        reducedMotion: reduced,
      };
      cinematicRef.current = cine;
      if (mode === "dive") {
        cine.velocity = -0.15;
        cine.angularMomentum = from.zoom ** 2 * 0.3;
      }
      if (reduced && (mode === "viewpoints-tour" || mode === "viewpoint"))
        applyPose(state, def.camera);
      setCameraState({ ...state });
      setIndex(index);
      setMode(mode);
      setReducedMotion(reduced);
      setPaused(reduced);
    },
    [
      cinematicRef,
      physicsRef,
      paramsRef,
      draggingRef,
      touchRef,
      setCameraState,
    ],
  );

  const startAllViewpointsTour = useCallback(
    () => start("viewpoints-tour"),
    [start],
  );
  const startViewpoint = useCallback(
    (id: string) =>
      start(
        "viewpoint",
        VIEWPOINTS.findIndex((v) => v.id === id),
      ),
    [start],
  );
  const startCinematic = useCallback(
    (mode: "orbit" | "dive") => start(mode),
    [start],
  );

  const stopCinematic = useCallback(() => {
    const cine = cinematicRef.current;
    if (!cine.active) return;
    cine.active = false;
    cine.mode = null;
    cine.from = pose(physicsRef.current, paramsRef.current.zoom);
    cine.recovering = !cine.reducedMotion;
    cine.elapsed = 0;
    cine.lastTime = performance.now();
    if (!cine.recovering) {
      const state = physicsRef.current;
      applyPose(state, cine.startParams);
      state.viewZoom = undefined;
      setCameraState({ ...state });
    }
    setMode(null);
    setPaused(false);
  }, [cinematicRef, physicsRef, paramsRef, setCameraState]);

  const goToTourIndex = useCallback(
    (index: number) => {
      const cine = cinematicRef.current;
      const scene = VIEWPOINTS[index];
      if (cine.mode !== "viewpoints-tour" || !scene) return;
      cine.from = pose(physicsRef.current, paramsRef.current.zoom);
      cine.tourIndex = index;
      cine.lastTime = performance.now();
      cine.elapsed = 0;
      const state = physicsRef.current;
      state.sceneSeconds = 0;
      // Paused visitors can step through full shots without having to press
      // play each time. Resume starts at the beginning of the new dwell.
      if (cine.tourPaused || cine.reducedMotion) {
        applyPose(state, scene.camera);
        if (!cine.reducedMotion)
          state.sceneSeconds = cine.elapsed = VIEWPOINT_FLY_DURATION;
      }
      setCameraState({ ...state });
      setIndex(index);
    },
    [cinematicRef, physicsRef, paramsRef, setCameraState],
  );

  const nextViewpoint = useCallback(() => {
    const cine = cinematicRef.current;
    if (cine.mode !== "viewpoints-tour") return;
    if (cine.tourIndex + 1 >= VIEWPOINTS.length) stopCinematic();
    else goToTourIndex(cine.tourIndex + 1);
  }, [cinematicRef, goToTourIndex, stopCinematic]);

  const prevViewpoint = useCallback(
    () => goToTourIndex(cinematicRef.current.tourIndex - 1),
    [cinematicRef, goToTourIndex],
  );

  const toggleTourPause = useCallback(() => {
    const cine = cinematicRef.current;
    if (!cine.active) return;
    cine.lastTime = performance.now();
    cine.tourPaused = !cine.tourPaused;
    setCameraState({ ...physicsRef.current });
    setPaused(cine.tourPaused);
  }, [cinematicRef, physicsRef, setCameraState]);

  const stepCinematic = useCallback(
    (elapsed: number) => {
      const cine = cinematicRef.current;
      const state = physicsRef.current;
      if (cine.recovering) {
        cine.elapsed += elapsed;
        const progress = smoothstep(0, RECOVER_DURATION, cine.elapsed);
        applyPose(
          state,
          computeViewpointFlyPose(cine.from, cine.startParams, progress),
        );
        if (progress >= 1) {
          cine.recovering = false;
          state.viewZoom = undefined;
          state.sceneSeconds = undefined;
          setCameraState({ ...state });
        }
        return;
      }
      if (cine.tourPaused) return;
      const t = (cine.elapsed += elapsed);
      state.sceneSeconds = t;
      const dt = Math.min(0.1, elapsed);
      if (cine.mode === "viewpoints-tour" || cine.mode === "viewpoint") {
        const scene = VIEWPOINTS[cine.tourIndex];
        if (!scene) return stopCinematic();
        applyPose(
          state,
          viewpointPose(cine.from, scene, t, cine.reducedMotion),
        );
        const flight = cine.reducedMotion ? 0 : VIEWPOINT_FLY_DURATION;
        if (cine.mode === "viewpoints-tour" && t >= flight + TOUR_DWELL_SECONDS)
          nextViewpoint();
      } else if (cine.mode === "orbit") {
        if (t >= ORBIT_MAX_DURATION) return stopCinematic();
        const frame = computeOrbitFrame(t);
        const feel = orbitFeel(t);
        const zoom = state.viewZoom ?? cine.from.zoom;
        state.viewZoom =
          zoom +
          (frame.targetDist + feel.breathe - zoom) * (1 - Math.exp(-1.5 * dt));
        state.phi +=
          (frame.targetPhi + feel.wobbleY - state.phi) *
          (1 - Math.exp(-1.1 * dt));
        state.theta += (frame.orbitSpeed + feel.wobbleX) * dt;
      } else if (cine.mode === "dive") {
        // A directed spiral, not a freely falling geodesic. Stay outside
        // the renderer's Kerr horizon guard (r/M = 2 * zoom).
        const dive = computeDiveFrame(t);
        const r = state.viewZoom ?? cine.from.zoom;
        cine.velocity -= (dive.gravityScale * dt) / (r * r + 0.1);
        const next = r + cine.velocity * dt;
        const limit = (1.01 * horizonRadius(1, paramsRef.current.spin)) / 2;
        if (next <= limit) return stopCinematic();
        state.viewZoom = next;
        state.theta +=
          dt *
          (Math.min(1.4, cine.angularMomentum / (next * next + 0.1)) +
            dive.thetaWobble);
        state.phi +=
          dt * ((Math.PI / 2 - state.phi) * dive.phiDriftRate + dive.phiWobble);
      }
    },
    [
      cinematicRef,
      paramsRef,
      physicsRef,
      nextViewpoint,
      stopCinematic,
      setCameraState,
    ],
  );

  const resetCamera = useCallback(() => {
    cinematicRef.current = createInitialCinematicState();
    physicsRef.current = createInitialCameraState();
    setCameraState({ ...physicsRef.current });
    setMode(null);
    setPaused(false);
    setParams((prev) => ({
      ...prev,
      zoom: DEFAULT_ZOOM,
      autoSpin: DEFAULT_AUTO_SPIN,
      paused: false,
    }));
  }, [cinematicRef, physicsRef, setCameraState, setParams]);

  return {
    isCinematic: cinematicMode !== null,
    cinematicMode,
    currentViewpointDef,
    currentViewpointId: currentViewpointDef?.id ?? null,
    tourIndex,
    tourTotal: VIEWPOINTS.length,
    tourPaused,
    reducedMotion,
    stepCinematic,
    stopCinematic,
    startCinematic,
    startAllViewpointsTour,
    startViewpoint,
    nextViewpoint,
    prevViewpoint,
    goToTourIndex,
    toggleTourPause,
    resetCamera,
  };
}
