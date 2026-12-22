import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VIEWPOINTS, TOUR_DWELL_SECONDS } from "@/config/viewpoints.config";
import { horizonRadius } from "@/physics/kerr";
import { DEFAULT_PARAMS } from "@/types/simulation";
import {
  createInitialCameraState,
  createInitialCinematicState,
  type CameraRig,
} from "@/hooks/camera/types";
import { useCameraTour } from "@/hooks/camera/useCameraTour";
import {
  RECOVER_DURATION,
  VIEWPOINT_FLY_DURATION,
  computeOrbitFrame,
  viewpointPose,
} from "@/hooks/camera/cinematic-sequences";

afterEach(() => vi.unstubAllGlobals());

function playback(reduced = false) {
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  const rig: CameraRig = {
    paramsRef: {
      current: { ...DEFAULT_PARAMS, paused: true, zoom: 29, autoSpin: 0.04 },
    },
    physicsRef: { current: createInitialCameraState() },
    cinematicRef: { current: createInitialCinematicState() },
    isDragging: { current: false },
    lastMousePos: { current: { x: 0, y: 0 } },
    lastSynced: { current: { theta: 0, phi: 0, time: 0 } },
    touchState: {
      current: {
        touches: [],
        initialDistance: 0,
        initialAngle: 0,
        initialCenter: { x: 0, y: 0 },
      },
    },
  };
  const setParams = vi.fn();
  const setCameraState = vi.fn();
  const { result } = renderHook(() =>
    useCameraTour(rig, { setParams, setCameraState }),
  );
  act(() => result.current.startAllViewpointsTour());
  const tick = (seconds: number) =>
    act(() => result.current.stepCinematic(seconds));
  return { result, rig, setParams, tick };
}

describe("cinematic playback", () => {
  it("holds mid-flight and mid-dwell, including when the disk was paused before entry", () => {
    const { result, rig, tick } = playback();
    tick(1);
    const held = { ...rig.physicsRef.current };
    act(() => result.current.toggleTourPause());
    tick(35);
    expect(rig.physicsRef.current).toEqual(held);
    act(() => result.current.toggleTourPause());
    tick(VIEWPOINT_FLY_DURATION - 1 + 3);
    expect(rig.physicsRef.current.viewZoom).toEqual(VIEWPOINTS[0]?.camera.zoom);
    act(() => result.current.toggleTourPause());
    tick(45);
    expect(result.current.tourIndex).toEqual(0);
    act(() => result.current.toggleTourPause());
    tick(TOUR_DWELL_SECONDS - 3);
    expect(result.current.tourIndex).toEqual(1);
  });
  it("plays through all scenes and restores the original pose without rewriting settings", () => {
    const { result, rig, tick, setParams } = playback();
    const original = { ...rig.physicsRef.current };
    VIEWPOINTS.forEach((scene, index) => {
      expect(result.current.tourIndex).toBe(index);
      tick(VIEWPOINT_FLY_DURATION);
      expect(rig.physicsRef.current.phi).toBeCloseTo(scene.camera.phi);
      expect(rig.physicsRef.current.viewZoom).toBeCloseTo(scene.camera.zoom);
      tick(TOUR_DWELL_SECONDS);
    });
    expect(result.current.isCinematic).toBe(false);
    tick(RECOVER_DURATION);
    expect(rig.physicsRef.current.theta).toBeCloseTo(original.theta);
    expect(rig.physicsRef.current.phi).toBeCloseTo(original.phi);
    expect(rig.physicsRef.current.viewZoom).toBeUndefined();
    expect(setParams).not.toHaveBeenCalled();
  });
  it("keeps pause when jumping and ignores nonexistent scenes", () => {
    const { result, rig, tick } = playback();
    act(() => result.current.prevViewpoint());
    expect(result.current.tourIndex).toBe(0);
    act(() => result.current.toggleTourPause());
    act(() => result.current.goToTourIndex(4));
    tick(30);
    expect(result.current.tourPaused).toBe(true);
    expect(result.current.tourIndex).toBe(4);
    expect(rig.physicsRef.current.phi).toBe(Math.PI / 2);
    expect(rig.physicsRef.current.sceneSeconds).toBe(VIEWPOINT_FLY_DURATION);
  });
  it("provides a manual, still tour with reduced motion", () => {
    const { result, rig, tick } = playback(true);
    expect(result.current.tourPaused).toBe(true);
    act(() => result.current.nextViewpoint());
    tick(100);
    expect(rig.physicsRef.current.phi).toBe(VIEWPOINTS[1]?.camera.phi);
    act(() => result.current.toggleTourPause());
    tick(TOUR_DWELL_SECONDS);
    expect(rig.physicsRef.current.viewZoom).toBe(VIEWPOINTS[2]?.camera.zoom);
    act(() => result.current.stopCinematic());
    expect(rig.physicsRef.current.viewZoom).toBeUndefined();
    expect(rig.cinematicRef.current.recovering).toBe(false);
  });
  it("preserves scene latitude and radius across refresh rates", () => {
    for (const scene of VIEWPOINTS) {
      const from = { theta: 0, phi: 1, zoom: 26 };
      const target = viewpointPose(from, scene, 12);
      expect(target.zoom).toBe(scene.camera.zoom);
      expect(target.phi).toBe(scene.camera.phi);
      for (const fps of [24, 60, 144]) {
        let elapsed = 0;
        for (let i = 0; i < fps * 12; i++) elapsed += 1 / fps;
        expect(viewpointPose(from, scene, elapsed).theta).toBeCloseTo(
          target.theta,
          9,
        );
      }
    }
  });
  it.each([-0.99, 0, 0.99])(
    "ends the dive outside the horizon for spin %s",
    (spin) => {
      const { result, rig, tick, setParams } = playback();
      rig.paramsRef.current.spin = spin;
      act(() => result.current.startCinematic("dive"));
      const limit = 1.01 * horizonRadius(1, spin);
      let radius = 2 * rig.paramsRef.current.zoom;
      for (let i = 0; i < 1500 && rig.cinematicRef.current.active; i++) {
        tick(0.05);
        radius = 2 * (rig.physicsRef.current.viewZoom ?? 0);
        expect(radius).toBeGreaterThan(limit);
      }
      expect(radius).toBeLessThan(limit + 1);
      expect(rig.cinematicRef.current.recovering).toBe(true);
      tick(RECOVER_DURATION);
      expect(rig.physicsRef.current.viewZoom).toBeUndefined();
      expect(setParams).not.toHaveBeenCalled();
    },
  );
  it("returns to the initial pose after restarting during the return flight", () => {
    const { result, rig, tick } = playback();
    const original = rig.physicsRef.current.phi;
    tick(4);
    act(() => result.current.stopCinematic());
    tick(1);
    act(() => result.current.startViewpoint("disk-edge-on"));
    tick(4);
    act(() => result.current.stopCinematic());
    tick(RECOVER_DURATION);
    expect(rig.physicsRef.current.phi).toBeCloseTo(original);
    expect(rig.physicsRef.current.viewZoom).toBeUndefined();
  });
  it("keeps the orbit continuous through its act boundaries", () => {
    for (const time of [15, 45, 75]) {
      const a = computeOrbitFrame(time - 1e-6),
        b = computeOrbitFrame(time);
      expect(a.targetDist).toBeCloseTo(b.targetDist, 5);
      expect(a.targetPhi).toBeCloseTo(b.targetPhi, 5);
      expect(a.orbitSpeed).toBeCloseTo(b.orbitSpeed, 5);
    }
  });
});
