"use client";

import React, { Suspense, useState, useCallback, useMemo } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { VolumetricGrid } from "./VolumetricGrid";
import { ErgosphereMesh } from "./ErgosphereMesh";
import { LightCones } from "./LightCones";
import { FrameDragField } from "./FrameDragField";
import {
  ergosphereRadius,
  horizonRadius,
  iscoRadius,
  photonSphere,
} from "@/physics/kerr";

type VisualizationMode =
  "volumetric" | "ergosphere" | "lightcones" | "framedrag";

interface SpacetimeCanvasProps {
  mass?: number;
  spin?: number;
  className?: string;
}

/**
 * Spacetime Curvature Visualization using React Three Fiber.
 *
 * Provides four visualization modes:
 * 1. Embedding Diagram -- Flamm's paraboloid showing spatial curvature
 * 2. Ergosphere -- 3D oblate ergosphere surface with event horizon
 * 3. Light Cones -- Tilting light cones showing causal structure
 * 4. Frame Dragging -- Vector field showing inertial frame dragging
 *
 * All visualizations respond to mass and spin parameters from the
 * main simulation via shared state.
 */
export function SpacetimeCanvas({
  mass = 1.0,
  spin = 0.0,
  className = "",
}: SpacetimeCanvasProps) {
  const [mode, setMode] = useState<VisualizationMode>("volumetric");
  const [wireframe, setWireframe] = useState(false);

  const modeLabels: Record<VisualizationMode, string> = {
    volumetric: "Volumetric Grid",
    ergosphere: "Ergosphere",
    lightcones: "Light Cones",
    framedrag: "Frame Dragging",
  };

  const cycleMode = useCallback(() => {
    const modes: VisualizationMode[] = [
      "volumetric",
      "ergosphere",
      "lightcones",
      "framedrag",
    ];
    setMode((prev) => {
      const idx = modes.indexOf(prev);
      return modes[(idx + 1) % modes.length] ?? prev;
    });
  }, []);

  return (
    <div
      className={`spacetime-viz ${className}`}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",

        background: "#0a0a12",

        overflow: "hidden",
      }}
    >
      <div className="spacetime-tools">
        <span>{modeLabels[mode]} · illustrative</span>
        <div>
          <button onClick={cycleMode}>Next mode</button>
          {(mode === "ergosphere" || mode === "lightcones") && (
            <button
              aria-pressed={wireframe}
              onClick={() => setWireframe((w) => !w)}
            >
              Wireframe
            </button>
          )}
        </div>
        <span>
          {mass.toFixed(1)} M☉ · a* {spin.toFixed(2)} · r₊{" "}
          {horizonRadius(1, spin).toFixed(2)} M
        </span>
      </div>

      <Canvas
        camera={{
          position: mode === "volumetric" ? [20, 15, 25] : [15, 8, 15],
          fov: 50,
          near: 0.1,
          far: 200,
        }}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={["#0a0a12"]} />
        <ambientLight intensity={0.4} />
        <directionalLight position={[10, 20, 10]} intensity={0.8} />
        <pointLight position={[0, -10, 0]} intensity={0.3} color="#4466ff" />

        <Suspense fallback={null}>
          {mode === "volumetric" && <VolumetricGrid mass={mass} spin={spin} />}

          <group scale={1 / mass}>
            {mode === "ergosphere" && (
              <ErgosphereMesh
                wireframe={wireframe}
                mass={mass}
                spin={spin}
                opacity={0.3}
              />
            )}

            {mode === "lightcones" && (
              <>
                <LightCones
                  coneScale={0.8 * mass}
                  wireframe={wireframe}
                  mass={mass}
                  spin={spin}
                />
                {/* Reference horizon sphere */}
                <mesh>
                  <sphereGeometry args={[horizonRadius(mass, spin), 24, 24]} />
                  <meshBasicMaterial color="#000000" />
                </mesh>
              </>
            )}

            {mode === "framedrag" && (
              <>
                <FrameDragField
                  arrowScale={3 * mass * mass}
                  mass={mass}
                  spin={spin}
                />
                <mesh>
                  <sphereGeometry args={[horizonRadius(mass, spin), 24, 24]} />
                  <meshBasicMaterial color="#111" />
                </mesh>
              </>
            )}
          </group>
          {/* Reference rings (skip in volumetric mode -- it has its own scaled system) */}
          {mode !== "volumetric" && <ReferenceRings mass={1} spin={spin} />}
        </Suspense>

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.05}
          minDistance={3}
          maxDistance={80}
        />

        {/* Ground grid via gridHelper primitive */}
        <GroundGrid />
      </Canvas>
    </div>
  );
}

/**
 * Simple ground grid using THREE.GridHelper via primitive.
 * Avoids issues with drei's <Grid> component args.
 */
function GroundGrid() {
  const grid = useMemo(() => {
    const g = new THREE.GridHelper(100, 50, "#2a2a4e", "#1a1a2e");
    g.position.y = -0.01;
    return g;
  }, []);
  return <primitive object={grid} />;
}

/**
 * Reference rings: ISCO, photon sphere, ergosphere equatorial.
 * These are drawn as thin circles in the equatorial plane.
 */
function ReferenceRings({ mass, spin }: { mass: number; spin: number }) {
  const isco = iscoRadius(mass, spin, spin >= 0);
  const rPh = photonSphere(mass, spin);
  // Ergosphere at equator (cosTheta = 0)
  const rErgo = ergosphereRadius(mass, spin, 0);

  return (
    <group>
      <RingLine radius={isco} color="#44ff44" label="ISCO" y={0.05} />
      <RingLine radius={rPh} color="#ffaa22" label="Photon Sphere" y={0.1} />
      {Math.abs(spin) > 0.01 && (
        <RingLine radius={rErgo} color="#4466dd" label="Ergosphere" y={0.15} />
      )}
    </group>
  );
}

/**
 * Single ring rendered using THREE.Line via <primitive>.
 * This avoids the JSX <line> element issue in R3F v9 where the
 * reconciler can't resolve the THREE.Line constructor from lowercase "line".
 */
function RingLine({
  radius,
  color,
  label,
  y = 0,
}: {
  radius: number;
  color: string;
  label: string;
  y?: number;
}) {
  const lineObj = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const theta = (i / 64) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(
          radius * Math.cos(theta),
          y,
          radius * Math.sin(theta),
        ),
      );
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const material = new THREE.LineBasicMaterial({ color });
    return new THREE.Line(geometry, material);
  }, [radius, y, color]);

  // Label rendered as a simple sprite
  const sprite = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = color;
      ctx.font = "bold 28px monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 4, 32);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(2.5, 0.625, 1);
    s.position.set(radius + 1.5, y + 0.5, 0);
    return s;
  }, [radius, y, color, label]);

  return (
    <group>
      <primitive object={lineObj} />
      <primitive object={sprite} />
    </group>
  );
}

export default SpacetimeCanvas;
