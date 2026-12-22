import { useMemo } from "react";
import type { SimulationParams } from "@/types/simulation";
import {
  horizonRadius,
  photonSphere,
  iscoRadius as diskRadius,
} from "@/physics/kerr";

export interface PhysicsState {
  normalizedSpin: number;
  eventHorizonRadius: number;
  photonSphereRadius: number;
  iscoRadius: number;
  observerRadius: number;
  timeDilation: number;
  redshift: number;
}

/**
 * Hook to centralize physics calculations based on simulation parameters.
 * Pure UI calculations stay current even before the worker is ready.
 *
 * @param params - Current simulation parameters
 * @returns PhysicsState containing calculated metric properties
 */
export function usePhysicsState(
  params: SimulationParams,
  inclination = ((params.verticalAngle ?? 90) * Math.PI) / 180,
  zoom = params.zoom,
): PhysicsState {
  return useMemo(() => {
    // The panels label distances in M, so use dimensionless radii r/M.
    const normalizedSpin = Math.max(-1, Math.min(1, params.spin));
    const a = Math.max(-0.9999, Math.min(0.9999, normalizedSpin));
    const eventHorizonRadius = horizonRadius(1, a);
    const photonSphereRadius = photonSphere(1, a);
    const iscoRadius = diskRadius(1, a, a >= 0);

    // Locally nonrotating observer, as in the WebGL camera. For a photon
    // with zero axial angular momentum the redshift to infinity is 1/α - 1.
    const r = Math.max(zoom * 2, eventHorizonRadius * 1.01);
    const sigma = r * r + (a * Math.cos(inclination)) ** 2;
    const delta = r * r - 2 * r + a * a;
    const area =
      (r * r + a * a) ** 2 - delta * (a * Math.sin(inclination)) ** 2;
    const timeDilation = Math.sqrt(area / (sigma * delta));
    const redshift = timeDilation - 1;

    return {
      normalizedSpin,
      eventHorizonRadius,
      photonSphereRadius,
      iscoRadius,
      observerRadius: r,
      timeDilation,
      redshift,
    };
  }, [params.spin, zoom, inclination]);
}
