import { useState } from "react";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, it, expect } from "vitest";
import { useUrlState } from "@/hooks/useUrlState";
import { DEFAULT_PARAMS } from "@/types/simulation";
import { REFERENCE_SHOT_FEATURES } from "@/config/reference-shot.config";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", window.location.pathname);
});

function loadLink(hash = "") {
  window.history.replaceState(null, "", window.location.pathname + hash);
  const { result } = renderHook(() => {
    const [params, setParams] = useState<typeof DEFAULT_PARAMS>({
      ...DEFAULT_PARAMS,
      features: REFERENCE_SHOT_FEATURES,
    });
    const { getShareableUrl, hasPresetInHash } = useUrlState(params, setParams);
    return { params, hash: new URL(getShareableUrl()).hash, hasPresetInHash };
  });
  return result.current;
}

describe("URL state persistence", () => {
  it("keeps the default camera and the initial disk preset without jets", () => {
    const { params, hash, hasPresetInHash } = loadLink();
    expect(params.zoom).toBe(DEFAULT_PARAMS.zoom);
    expect(params.features?.relativisticJets).toBe(false);
    expect(hasPresetInHash).toBe(false);
    expect(hash).toBe("");
  });

  it("round-trips a paused simulation including the signed spin", () => {
    const { hash, params } = loadLink(
      "#mass=1.5&spin=-0.8&zoom=30&paused=true",
    );
    expect(params).toMatchObject({
      mass: 1.5,
      spin: -0.8,
      zoom: 30,
      paused: true,
    });
    expect(hash).toBe("#mass=1.5&spin=-0.8&zoom=30&paused=true");
  });

  it("shares a paused hot spot with instantaneous disk sampling", () => {
    const hash = "#paused=true&hotSpot=true&lightTravelTime=false";
    const result = loadLink(hash);
    expect(result.params).toMatchObject({
      paused: true,
      hotSpot: true,
      lightTravelTime: false,
    });
    expect(result.hash).toBe(hash);
  });

  it("uses physical travel times unless explicitly disabled", () => {
    expect(loadLink("#hotSpot=0&lightTravelTime=invalid").hash).toBe("");
    expect(loadLink("#lightTravelTime=true&hotSpot=false").hash).toBe("");
  });

  it("applies a recognized quality preset", () => {
    const { params, hasPresetInHash } = loadLink("#preset=balanced");
    expect(hasPresetInHash).toBe(true);
    expect(params.performancePreset).toBe("balanced");
  });

  it.each([
    "mass=abc&zoom=3foo",
    "mass=Infinity&zoom=NaN",
    "foo=bar&preset=invalid",
  ])("ignores invalid entries in %s", (query) => {
    const { hash, hasPresetInHash } = loadLink("#" + query);
    expect(hasPresetInHash).toBe(false);
    expect(hash).toBe("");
  });

  it("limits shared values to the ranges supported by the camera and metric", () => {
    const { params } = loadLink(
      "#mass=0&zoom=0&spin=-3&diskSize=0&autoSpin=20",
    );
    expect(params).toMatchObject({
      mass: 0.1,
      spin: -0.99,
      zoom: 0.5,
      diskSize: 4,
      autoSpin: 0.1,
    });
  });
  it("omits explicit default values from shared links", () => {
    expect(loadLink("#mass=1&zoom=30").hash).toBe("#zoom=30");
  });
});
