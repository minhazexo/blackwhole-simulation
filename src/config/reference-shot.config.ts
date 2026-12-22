import type { FeatureToggles } from "@/types/features";
import { SIMULATION_CONFIG } from "@/config/simulation.config";

// Framing and display exposure for a cool, visible-light disk. The camera
// looks slightly down onto the disk. Its distance is in Schwarzschild radii.
export const REFERENCE_SHOT = {
  camera: {
    distance: 26,
    verticalAngleDeg: 81,
    rollDeg: 12,
  },
  disk: {
    // Reference peak temperature at one solar mass. The radial shape comes
    // from the zero-torque flux integral in gravitas-core.
    temperatureK: 5000,
    density: 0.5,
    size: 26, // gravitational radii (M)
    scaleHeight: 0.02, // H/R
    gain: 2.35,
  },
  sky: {
    gain: 0.009,
    starDensity: 0.17,
  },
  lensingStrength: 1,
} as const;

export const REFERENCE_SHOT_FEATURES: FeatureToggles = {
  ...SIMULATION_CONFIG.presets["high-quality"],
  relativisticJets: false,
};
