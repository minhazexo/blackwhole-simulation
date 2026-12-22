"use client";

import React, { useMemo } from "react";
import * as THREE from "three";
import { horizonRadius, frameDraggingOmega } from "@/physics/kerr";

interface LightConesProps {
  mass: number;
  spin: number;
  nRadial?: number;
  nAngular?: number;
  coneScale?: number;
  wireframe?: boolean;
}

/** Illustrative light cone field. The opening shows the coordinate
 * speed of radial light in a locally nonrotating frame against BL time.
 * The sideways lean visualizes the signed azimuthal drift. */
export function LightCones({
  mass,
  spin,
  nRadial = 8,
  nAngular = 6,
  coneScale = 0.8,
  wireframe = false,
}: LightConesProps) {
  const cones = useMemo(() => {
    const M = mass;
    const a2 = (spin * M) ** 2;
    const rh = horizonRadius(M, spin);
    const positions: Array<{
      pos: THREE.Vector3;
      radialSpeed: number;
      dragAngle: number;
      r: number;
    }> = [];

    for (let i = 0; i < nRadial; i++) {
      const t = (i + 1) / (nRadial + 1);
      // Logarithmic spacing concentrating near horizon
      const r = rh * 1.05 + (15.0 * M - rh * 1.05) * t * t;

      for (let j = 0; j < nAngular; j++) {
        const phi = (j / nAngular) * Math.PI * 2;

        const x = r * Math.cos(phi);
        const z = r * Math.sin(phi);

        // For dφ/dt = ω and dθ = 0, the null condition gives
        // |dr/dt| = α / sqrt(g_rr) = Δ / sqrt(A), even inside the ergosphere.
        const delta = r * r - 2 * M * r + a2;
        const radialSpeed = delta / Math.sqrt((r * r + a2) ** 2 - a2 * delta);
        positions.push({
          pos: new THREE.Vector3(x, 0, z),
          radialSpeed,
          dragAngle: Math.atan(frameDraggingOmega(M, spin, r, 1) * r),
          r,
        });
      }
    }

    return positions;
  }, [mass, spin, nRadial, nAngular]);

  const rh = useMemo(() => horizonRadius(mass, spin), [mass, spin]);

  return (
    <group>
      {cones.map((c, idx) => {
        const scale = coneScale * Math.min(1, c.r / (5 * mass));

        const tangential = new THREE.Vector3(-c.pos.z, 0, c.pos.x).normalize();
        const axisVector = new THREE.Vector3(0, 1, 0)
          .addScaledVector(tangential, Math.tan(c.dragAngle))
          .normalize();
        const quaternion = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          axisVector,
        );

        // Color: blue in flat space, red near horizon
        const isNearHorizon = c.r < rh * 1.5;

        return (
          <group key={idx} position={c.pos.toArray()}>
            <mesh quaternion={quaternion}>
              <coneGeometry
                args={[scale * c.radialSpeed, scale, 16, 1, true]}
              />
              <meshStandardMaterial
                color={isNearHorizon ? "#ff4422" : "#44aaff"}
                transparent
                opacity={0.4}
                side={THREE.DoubleSide}
                wireframe={wireframe}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
