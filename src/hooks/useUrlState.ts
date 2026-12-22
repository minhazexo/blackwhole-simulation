import { useEffect, useCallback, useMemo } from "react";
import type { SimulationParams } from "@/types/simulation";
import { DEFAULT_PARAMS } from "@/types/simulation";
import { getPreset, matchesPreset } from "@/config/feature-flags";
import { SIMULATION_CONFIG } from "@/config/simulation.config";
import type { PresetName } from "@/types/features";

/**
 * URL hash-based state persistence for shareable simulation configurations.
 *
 * Encodes simulation parameters into the URL hash:
 *   #mass=0.5&spin=0.9&zoom=50&preset=ultra-quality
 *
 * On mount, reads the hash and applies any parameters found.
 * On param change, updates the hash (debounced to avoid browser history spam).
 *
 * Phase 7: URL state persistence for shareable links.
 */

// Parameters to persist in URL (subset of SimulationParams)
const URL_KEYS = [
  "mass",
  "spin",
  "zoom",
  "lensing",
  "diskTemp",
  "diskDensity",
  "diskSize",
  "diskScaleHeight",
  "starDensity",
  "roll",
  "autoSpin",
] as const;

type UrlKey = (typeof URL_KEYS)[number];

/**
 * Parse the current URL hash into partial simulation params.
 */
function parseHash(): Partial<SimulationParams> {
  if (typeof window === "undefined") return {};

  const hash = window.location.hash.slice(1); // Remove '#'
  if (!hash) return {};

  const parsed: Partial<SimulationParams> = {};
  const pairs = hash.split("&");

  for (const pair of pairs) {
    const [key, value] = pair.split("=");
    if (!key || !value) continue;

    if ((URL_KEYS as readonly string[]).includes(key)) {
      // Shared links must respect the same physical bounds as the sliders.
      const num = Number(value);
      if (Number.isFinite(num)) {
        const field = key as UrlKey;
        const { min, max } =
          field === "roll" ? { min: -360, max: 360 } : SIMULATION_CONFIG[field];
        parsed[field] = Math.max(min, Math.min(max, num));
      }
    }

    if (
      (key === "paused" || key === "hotSpot" || key === "lightTravelTime") &&
      (value === "true" || value === "false")
    ) {
      parsed[key] = value === "true";
    }

    if (key === "preset") {
      const presetNames: PresetName[] = [
        "maximum-performance",
        "balanced",
        "high-quality",
        "ultra-quality",
      ];
      if (presetNames.includes(value as PresetName)) {
        const preset = value as PresetName;
        const features = getPreset(preset);
        parsed.performancePreset = preset;
        parsed.features = features;
      }
    }
  }

  return parsed;
}

/**
 * Encode simulation params into a URL hash string.
 */
function encodeHash(params: SimulationParams): string {
  const parts: string[] = [];

  for (const key of URL_KEYS) {
    const val = params[key as UrlKey];
    const def = DEFAULT_PARAMS[key as UrlKey];
    // Only encode non-default values to keep URLs short
    if (val !== undefined && val !== def) {
      parts.push(`${key}=${val}`);
    }
  }

  if (params.paused) parts.push("paused=true");
  if (params.hotSpot) parts.push("hotSpot=true");
  if (params.lightTravelTime === false) parts.push("lightTravelTime=false");

  // The opening shot uses high quality without jets. Replaying the
  // entire preset for that shot would turn jets back on after a reload.
  const preset = params.features
    ? matchesPreset(params.features)
    : params.performancePreset;
  if (preset && preset !== "custom") parts.push(`preset=${preset}`);

  return parts.length > 0 ? `#${parts.join("&")}` : "";
}

export function useUrlState(
  params: SimulationParams,
  setParams: React.Dispatch<React.SetStateAction<SimulationParams>>,
) {
  // Parsed once (SSR-safe: parseHash returns {} without window). Records
  // whether the shared link explicitly chose a preset, so auto-calibration
  // doesn't clobber it seconds later ("presets changing by themselves").
  const initialHash = useMemo(() => parseHash(), []);
  const hasPresetInHash = initialHash.performancePreset !== undefined;

  // On mount: read hash and apply to params
  useEffect(() => {
    if (Object.keys(initialHash).length > 0) {
      const hashParams = initialHash;
      setParams((prev) => ({ ...prev, ...hashParams }));
    }
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced hash update (500ms to avoid history spam during slider drags)
  useEffect(() => {
    const timer = setTimeout(() => {
      const hash = encodeHash(params);
      if (hash) {
        // Use replaceState to avoid polluting browser history
        window.history.replaceState(null, "", hash);
      } else {
        // Clear hash without leaving '#'
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [params]);

  const getShareableUrl = useCallback(() => {
    const hash = encodeHash(params);
    return `${window.location.origin}${window.location.pathname}${hash}`;
  }, [params]);

  return { getShareableUrl, hasPresetInHash };
}
