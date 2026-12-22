/**
 * Opening composition and shader wiring. The opt-in WebGL tests measure
 * pixel colors and compare the silhouette against analytic photon orbits.
 */
import { describe, it, expect } from "vitest";
import { DISK_CHUNK } from "@/shaders/blackhole/chunks/disk";
import { fragmentShaderSource } from "@/shaders/blackhole/fragment.glsl";
import {
  REFERENCE_SHOT,
  REFERENCE_SHOT_FEATURES,
} from "@/config/reference-shot.config";
import { DEFAULT_PARAMS, diskFlags } from "@/types/simulation";
import { PHYSICS_PARAM_SIZE, writePhysicsParams } from "@/types/webgpu";
import { iscoRadius } from "@/physics/kerr";

describe("accretion disk transfer", () => {
  it("uses the local radial temperature profile and the observed frequency", () => {
    expect(DISK_CHUNK).toContain("textureLod(u_diskLUT");
    expect(DISK_CHUNK).toContain("diskTemperature(r, isco) * g");
    expect(DISK_CHUNK).toContain("blackbody(observedK)");
    expect(DISK_CHUNK).not.toContain("globalTemperatureColor");
  });

  it("attenuates the background by foreground absorption", () => {
    expect(DISK_CHUNK).toContain("1.0 - exp(-tau * textureGain)");
    expect(fragmentShaderSource).toContain(
      "background * (1.0 - accumulatedAlpha)",
    );
  });

  it("enhances lensed disk images without drawing an extra ellipse", () => {
    expect(fragmentShaderSource).not.toContain("vec3(0.92, 0.24, 0.05)");
    expect(fragmentShaderSource).not.toContain("distToPhotonRing");
    expect(fragmentShaderSource).not.toContain("kerr_shadow_radius");
    expect(DISK_CHUNK).toContain("ENABLE_PHOTON_GLOW");
  });
});

describe("reference-shot disk composition", () => {
  it("uses a visible thermal scale for a warm opening shot", () => {
    expect(DEFAULT_PARAMS.diskTemp).toBe(REFERENCE_SHOT.disk.temperatureK);
    expect(DEFAULT_PARAMS.diskTemp).toBeGreaterThan(3000);
    expect(DEFAULT_PARAMS.diskTemp).toBeLessThan(6500);
    expect(REFERENCE_SHOT.disk.gain).toBeGreaterThan(0);
  });

  it("opens outside a thin, optically active disk", () => {
    const { spin, zoom, diskScaleHeight, diskDensity, diskSize } =
      DEFAULT_PARAMS;
    expect(diskSize).toBeGreaterThan(iscoRadius(1, spin, spin >= 0));
    expect(2 * zoom).toBeGreaterThan(diskSize);
    expect(diskScaleHeight).toBeGreaterThan(0);
    expect(diskScaleHeight).toBeLessThan(0.1);
    expect(diskDensity).toBeGreaterThan(0);
  });

  it("uses physical lensing and includes approaching-side Doppler beaming", () => {
    expect(DEFAULT_PARAMS.lensing).toBe(1);
    expect(REFERENCE_SHOT_FEATURES.gravitationalLensing).toBe(true);
    expect(REFERENCE_SHOT_FEATURES.dopplerBeaming).toBe(true);
    expect(REFERENCE_SHOT_FEATURES.relativisticJets).toBe(false);
  });

  it("derives the page defaults from the reference-shot composition", () => {
    expect(DEFAULT_PARAMS.diskSize).toBe(REFERENCE_SHOT.disk.size);
    expect(DEFAULT_PARAMS.diskScaleHeight).toBe(
      REFERENCE_SHOT.disk.scaleHeight,
    );
    expect(DEFAULT_PARAMS.verticalAngle).toBe(
      REFERENCE_SHOT.camera.verticalAngleDeg,
    );
    expect(DEFAULT_PARAMS.roll).toBe(REFERENCE_SHOT.camera.rollDeg);
  });
});

describe("disk timing controls", () => {
  it("defaults to delayed emission without a tracer", () => {
    expect(diskFlags(DEFAULT_PARAMS)).toBe(0);
    expect(diskFlags({})).toBe(0);
  });

  it.each([
    [true, true, 1],
    [false, false, 2],
    [true, false, 3],
    [false, true, 0],
  ] as const)(
    "packs hotSpot=%s and lightTravelTime=%s in the last WebGPU word",
    (hotSpot, lightTravelTime, bits) => {
      const words = new Uint32Array(PHYSICS_PARAM_SIZE / 4);
      writePhysicsParams(new Float32Array(words.buffer), {
        mass: 1,
        spin: 0.8,
        resolution: [800, 600],
        time: 12,
        dt: 0.01,
        frameIndex: 103,
        diskFlags: diskFlags({ hotSpot, lightTravelTime }),
      });
      expect(words[6]).toBe(103);
      expect(words[7]).toBe(bits);
    },
  );
});
