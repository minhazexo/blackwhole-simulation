import React, { memo } from "react";
import { BookOpen, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface SimulationInfoProps {
  isVisible: boolean;
  isExpanded: boolean;
  onToggleExpanded: (expanded: boolean) => void;
}

// Memoized: all props are stable primitives/callbacks; skips idle renders.
export const SimulationInfo = memo(function SimulationInfo({
  isVisible,
  isExpanded,
  onToggleExpanded,
}: SimulationInfoProps) {
  return (
    <AnimatePresence>
      {isVisible && (
        <>
          {isExpanded && (
            <div
              className="fixed inset-0 z-40 isolate"
              onClick={() => onToggleExpanded(false)}
            />
          )}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{
              opacity: 1,
              x: 0,
            }}
            exit={{ opacity: 0, x: -20 }}
            transition={{
              type: "spring",
              stiffness: 250,
              damping: 30,
            }}
            className={`fixed bottom-6 left-4 z-50 pointer-events-auto overflow-hidden shadow-2xl border border-white/10 guide-toggle ${
              isExpanded
                ? "frosted-glass-apple rounded-[1.5rem]"
                : "rounded-full bg-black/70"
            }`}
          >
            <div className={`relative overflow-hidden group`}>
              {/* Glossy Overlay Highlight */}
              <div className="absolute inset-0 liquid-glass-highlight pointer-events-none" />

              {/* Header / Summary Toggle */}
              <button
                onClick={() => onToggleExpanded(!isExpanded)}
                aria-expanded={isExpanded}
                aria-label={
                  isExpanded ? "Close physics guide" : "Open physics guide"
                }
                className="min-w-11 w-full px-3 sm:px-4 gap-2 flex items-center justify-center text-[13px] h-11 relative z-10"
              >
                {isExpanded ? (
                  <>
                    <span className="mr-auto pl-2">Physics guide</span>
                    <X size={18} />
                  </>
                ) : (
                  <>
                    <BookOpen size={18} />
                    <span className="hidden sm:block">Physics guide</span>
                  </>
                )}
              </button>

              {/* Expandable Content */}
              <motion.div
                initial={false}
                animate={{
                  height: isExpanded ? "auto" : 0,
                  opacity: isExpanded ? 1 : 0,
                }}
                transition={{
                  height: { type: "spring", stiffness: 200, damping: 25 },
                  opacity: { duration: 0.2 },
                }}
                aria-hidden={!isExpanded}
                inert={!isExpanded}
                className="overflow-hidden relative z-10"
              >
                <div className="px-6 pb-8 pt-2 space-y-6 h-auto max-h-[min(72dvh,calc(100dvh-120px))] overflow-y-auto custom-scrollbar">
                  {/* 1. Spacetime Topology */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
                      Kerr Spacetime Manifold
                    </h3>
                    <div className="space-y-3 px-4">
                      <p className="text-[12px] leading-relaxed text-white/90 font-light">
                        The WebGL camera traces light through the Kerr spacetime
                        of an uncharged rotating black hole. The spin is a* =
                        a/M. The disk orbits in a fixed direction, so a negative
                        spin makes the gas retrograde. One M of distance equals
                        GM/c², half a Schwarzschild radius.
                      </p>
                      <div className="p-3 bg-white/[0.05] rounded-lg border border-white/10 font-mono text-[9px] text-white/90 text-center">
                        Δ = r² - 2Mr + a² | Σ = r² + a²cos²θ
                      </div>
                      <div className="p-3 bg-white/[0.05] rounded-lg border border-white/10 font-mono text-[9px] text-white/90 text-center">
                        r₊ = M + √(M² - a²) (Event Horizon Boundary)
                      </div>
                    </div>
                  </section>

                  {/* 2. Relativistic Optics */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      Optical Phenomena
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 px-4">
                      <div className="space-y-3">
                        <h4 className="text-[9px] font-extralight text-white uppercase tracking-widest border-b border-white/10 pb-1 inline-block">
                          Gravitational Lensing
                        </h4>
                        <p className="text-[11px] leading-relaxed text-white/90 font-light">
                          Light geodesics are deflected by the potential well,
                          creating
                          <strong className="text-white">
                            {" "}
                            Einstein Rings
                          </strong>{" "}
                          and multiple-image copies of the background starfield.
                        </p>
                      </div>
                      <div className="space-y-3">
                        <h4 className="text-[9px] font-extralight text-white uppercase tracking-widest border-b border-white/10 pb-1 inline-block">
                          Photon Sphere
                        </h4>
                        <p className="text-[11px] leading-relaxed text-white/90 font-light">
                          A nonrotating hole has a photon sphere at 3 M. With
                          spin, equatorial photon orbits range from 1 M to 4 M
                          in the extreme limit. Light orbiting with the spin can
                          pass closer to the horizon.
                        </p>
                      </div>
                      <div className="space-y-3 sm:col-span-2">
                        <h4 className="text-[9px] font-extralight text-white uppercase tracking-widest border-b border-white/10 pb-1 inline-block">
                          Bardeen Critical Curve
                        </h4>
                        <p className="text-[11px] leading-relaxed text-white/90 font-light">
                          The optional guide marks the boundary between captured
                          and escaping rays. For a nonrotating hole the horizon
                          is at 2 M, yet the shadow has an impact radius of
                          about 5.20 M for a distant observer. Foreground gas
                          can shine across this boundary.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 3. Accretion & Radiative Transfer */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      Accretion Dynamics
                    </h3>
                    <div className="space-y-3 px-4">
                      <p className="text-[12px] leading-relaxed text-white/90 font-light">
                        The Novikov–Thorne disk loses heat toward its inner
                        edge, where the model assumes zero torque. Orbital
                        motion shifts the approaching side toward blue and the
                        receding side toward red. Gravity also shifts the light.
                        The combined frequency ratio g changes the observed
                        bolometric intensity.
                      </p>
                      <p className="text-[12px] leading-relaxed text-white/90 font-light">
                        Light that loops around the hole arrives later. Turn on
                        the orbiting hot spot in Physics, pause, and switch
                        light travel time off and on. Watch where the patch
                        appears along the disk and its lensed arcs.
                      </p>
                      <div className="p-4 bg-white/[0.05] rounded-2xl border border-white/10 font-mono text-[10px] text-white/90 text-center">
                        I<sub>obs</sub> = I<sub>emit</sub> · g⁴ (Relativistic
                        Beaming)
                      </div>
                      <p className="text-[11px] leading-relaxed text-white/70 font-light italic">
                        The disk color uses an approximate blackbody spectrum.
                        We choose a visible temperature scale so you can see the
                        shifts. A hot stellar-mass disk can peak in X-rays.
                      </p>
                    </div>
                  </section>

                  {/* 4. Advanced Ray-Marching Architecture */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      GPU Ray-Marching Architecture
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 px-4">
                      <div className="space-y-3">
                        <h4 className="text-[9px] font-extralight text-white uppercase tracking-widest border-b border-white/10 pb-1 inline-block">
                          Tracing light backward
                        </h4>
                        <p className="text-[11px] leading-relaxed text-white/90 font-light">
                          The shader follows each light path in inverse radius
                          and angle. It stops at the horizon, at infinity, when
                          the gas blocks the view, or when it reaches the
                          selected step budget.
                        </p>
                      </div>
                      <div className="space-y-3">
                        <h4 className="text-[9px] font-extralight text-white uppercase tracking-widest border-b border-white/10 pb-1 inline-block">
                          Subpixel sampling
                        </h4>
                        <p className="text-[11px] leading-relaxed text-white/90 font-light">
                          Fine rings can fall between pixels. On hardware WebGL
                          a steady camera samples slightly different positions
                          in successive frames to smooth these edges.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 4. Computational Physics */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      Computation & Integration
                    </h3>
                    <div className="grid grid-cols-2 gap-6 mt-4 px-4">
                      {[
                        {
                          l: "Rust Kernel (CPU)",
                          v: "Disk flux and shadow guide",
                        },
                        {
                          l: "GPU Shader",
                          v: "Fourth-order Runge–Kutta–Nyström",
                        },
                        {
                          l: "Memory Model",
                          v: "Shared telemetry and a disk profile",
                        },
                        {
                          l: "Anti-Aliasing",
                          v: "Temporal Reprojection (Variance Clipping)",
                        },
                        { l: "Tone Mapping", v: "ACES Filmic (Narkowicz)" },
                        { l: "Redshift", v: "Gravitational + Doppler Shift" },
                        {
                          l: "Spectral Output",
                          v: "Approximate blackbody RGB",
                        },
                        {
                          l: "Disk temperature",
                          v: "512 radial samples",
                        },
                      ].map((i, k) => (
                        <div key={k} className="space-y-1">
                          <span className="block text-[8px] text-white/70 uppercase font-black tracking-widest">
                            {i.l}
                          </span>
                          <span className="block text-[11px] text-white font-light">
                            {i.v}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 6. Adaptive Hardware Scaling */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      Adaptive Hardware Scaling
                    </h3>
                    <div className="space-y-4 px-4">
                      <div className="p-3 bg-white/[0.05] rounded-lg border border-white/10">
                        <p className="text-[11px] leading-relaxed text-white/90 font-light">
                          <strong className="text-white block mb-1">
                            Software WebGL
                          </strong>
                          On a CPU, fewer pixels and a shorter ray budget keep
                          the same light equations usable. Fine detail returns
                          when the camera stops moving.
                        </p>
                      </div>
                      <div className="p-3 bg-white/[0.05] rounded-lg border border-white/10">
                        <p className="text-[11px] leading-relaxed text-white/90 font-light">
                          <strong className="text-white block mb-1">
                            Dynamic Resolution Controller
                          </strong>
                          With Auto-Tune enabled, the renderer can reduce
                          resolution and ray steps when frames take too long.
                          The achievable speed depends on your device.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 7. Model limitations */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      How to read the image
                    </h3>
                    <div className="space-y-3 px-4">
                      <p className="text-[12px] leading-relaxed text-white/90 font-light">
                        A lensing strength of 1 uses the physical Kerr model.
                        Overlapping bands of gas orbit at different speeds. The
                        turbulence and hot spot are illustrative. The optional
                        jets, glow and bloom are visual effects. The redshift
                        heatmap shows a static gravitational potential estimate
                        along each path. The HUD gives the clock rate and
                        redshift to infinity for a locally nonrotating observer
                        and light with zero axial angular momentum.
                      </p>
                    </div>
                  </section>

                  {/* 8. Orbital Constants */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      Critical Limits
                    </h3>
                    <ul className="space-y-4 px-4">
                      <li className="flex justify-between items-center text-[10px] font-mono border-b border-white/[0.1] pb-1">
                        <span className="text-white/80">Ergosphere Max</span>
                        <span className="text-white font-bold">r = 2M</span>
                      </li>
                      <li className="flex justify-between items-center text-[10px] font-mono border-b border-white/[0.1] pb-1">
                        <span className="text-white/80">ISCO Radius (a=0)</span>
                        <span className="text-[10px] text-white font-bold">
                          r = 6M
                        </span>
                      </li>
                      <li className="flex justify-between items-center text-[10px] font-mono border-b border-white/[0.1] pb-1">
                        <span className="text-white/80">ISCO Radius (a=1)</span>
                        <span className="text-white font-bold">r = 1M</span>
                      </li>
                      <li className="flex justify-between items-center text-[10px] font-mono border-b border-white/[0.1] pb-1">
                        <span className="text-white/80">
                          Keplerian Ω<sub>K</sub>
                        </span>
                        <span className="text-white font-bold">
                          √M / (r<sup>3/2</sup> + a√M)
                        </span>
                      </li>
                    </ul>
                  </section>

                  {/* 9. Research References */}
                  <section>
                    <h3 className="text-[10px] font-extralight text-white uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                      Verification Sources
                    </h3>
                    <div className="space-y-2 px-4 opacity-70">
                      <p className="text-[9px] font-mono leading-tight">
                        [1] Kerr, R. P. (1963): Gravitational Field of a
                        Spinning Mass
                      </p>
                      <p className="text-[9px] font-mono leading-tight">
                        [2] Bardeen, J. M. (1973): Timelike and Null Geodesics
                        in Kerr Metric
                      </p>
                      <p className="text-[9px] font-mono leading-tight">
                        [3] Novikov, I. & Thorne, K. S. (1973): Relativistic
                        Accretion Disks
                      </p>
                      <p className="text-[9px] font-mono leading-tight">
                        [4] Page & Thorne (1974), Disk-Accretion onto a Black
                        Hole
                      </p>
                      <p className="text-[9px] font-mono leading-tight">
                        [5] Gralla, Holz & Wald (2019), Black Hole Shadows,
                        Photon Rings, and Lensing Rings
                      </p>
                    </div>
                  </section>

                  <div className="pt-4 opacity-10 text-center">
                    <div className="w-0.5 h-0.5 rounded-full bg-white mx-auto shadow-[0_0_5px_white]" />
                  </div>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
});
