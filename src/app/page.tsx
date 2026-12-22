"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronUp, Compass, Atom, X } from "lucide-react";
import { WebGLCanvas } from "@/components/canvas/WebGLCanvas";
import { WebGPUCanvas } from "@/components/canvas/WebGPUCanvas";
import ErrorBoundary from "@/components/debug/ErrorBoundary";
import { IdentityHUD } from "@/components/ui/IdentityHUD";
import { CompatibilityHUD } from "@/components/ui/CompatibilityHUD";
import { useHardwareSupport } from "@/hooks/useHardwareSupport";

// Dynamic Imports for Performance Optimization (SEO)
const ControlPanel = dynamic(
  () => import("@/components/ui/ControlPanel").then((mod) => mod.ControlPanel),
  { ssr: false },
);
const Telemetry = dynamic(
  () => import("@/components/ui/Telemetry").then((mod) => mod.Telemetry),
  { ssr: false },
);
const SimulationInfo = dynamic(
  () =>
    import("@/components/ui/SimulationInfo").then((mod) => mod.SimulationInfo),
  { ssr: true },
);
const BenchmarkResults = dynamic(
  () =>
    import("@/components/ui/BenchmarkResults").then(
      (mod) => mod.BenchmarkResults,
    ),
  { ssr: false },
);
const DebugOverlay = dynamic(
  () => import("@/components/ui/DebugOverlay").then((mod) => mod.DebugOverlay),
  { ssr: false },
);
const CinematicOverlay = dynamic(
  () =>
    import("@/components/ui/CinematicOverlay").then(
      (mod) => mod.CinematicOverlay,
    ),
  { ssr: false },
);
const SpacetimeCanvas = dynamic(
  () => import("@/components/spacetime").then((mod) => mod.SpacetimeCanvas),
  { ssr: false },
);
const HawkingSpectrumPanel = dynamic(
  () =>
    import("@/components/quantum/HawkingSpectrumPanel").then(
      (mod) => mod.HawkingSpectrumPanel,
    ),
  { ssr: false },
);
const BekensteinHawkingReadout = dynamic(
  () =>
    import("@/components/quantum/BekensteinHawkingReadout").then(
      (mod) => mod.BekensteinHawkingReadout,
    ),
  { ssr: false },
);

import { iscoRadius } from "@/physics/kerr";
import { useCamera } from "@/hooks/useCamera";
import { useBenchmark } from "@/hooks/useBenchmark";
import { useKeyboard } from "@/hooks/useKeyboard";
import { useUrlState } from "@/hooks/useUrlState";

import { useMobileOptimization } from "@/hooks/useMobileOptimization";
import { usePresets } from "@/hooks/usePresets";
import { type SimulationParams, DEFAULT_PARAMS } from "@/types/simulation";
import type { PerformanceMetrics } from "@/performance/monitor";
import type { DebugMetrics } from "@/components/ui/DebugOverlay";
import { DEFAULT_PRESET_MODE } from "@/config/simulation.config";
import { getPreset } from "@/config/feature-flags";
import type { RayTracingQuality } from "@/types/features";
import { settingsStorage } from "@/storage/settings";
import { REFERENCE_SHOT_FEATURES } from "@/config/reference-shot.config";
import { physicsBridge } from "@/engine/physics-bridge";
import { useAudio } from "@/hooks/useAudio";
import { SOLAR_MASS } from "@/physics/constants";
import { WasmLoadingOverlay } from "@/components/ui/WasmLoadingOverlay";
import { PhysicsGuide } from "@/seo/PhysicsGuide";

const App = () => {
  const { isMobile } = useMobileOptimization();
  const { applyPreset } = usePresets();
  const hardwareSupport = useHardwareSupport();

  const [params, setParams] = useState<SimulationParams>(() => {
    // Deterministic opening state: High Quality preset (High ray tracing)
    // and Auto-Tune off. Nothing recalibrates this after mount, so the first
    // paint and the scene a minute later use the same quality rung.
    // Reference-shot composition: High Quality feature set without jets, so
    // the opening frame matches the reference shot. Camera framing, roll, and
    // disk appearance come from DEFAULT_PARAMS (reference-shot.config.ts).
    return {
      ...DEFAULT_PARAMS,
      features: { ...REFERENCE_SHOT_FEATURES },
      performancePreset: DEFAULT_PRESET_MODE,
      // Auto-Tune starts OFF: the opening view keeps the High Quality preset
      // and its High ray-tracing rung instead of being stepped down by the
      // startup calibration/governor. Users can opt in from Performance.
    };
  });

  // Phase 7: URL hash state.
  useUrlState(params, setParams);

  const [showUI, setShowUI] = useState(true);
  const [metrics, setMetrics] = useState<PerformanceMetrics | undefined>(
    undefined,
  );
  const [isCompact, setIsCompact] = useState(true);
  const [isInfoExpanded, setIsInfoExpanded] = useState(false);

  // WASM compilation loading state. Starts true, flips to false when
  // physicsBridge.isReady() confirms the worker + WASM are operational.
  const [physicsReady, setPhysicsReady] = useState(false);
  // Visible (dismissible) degraded-mode error. Set on init failure or when
  // the bridge reports a stalled/degraded worker; cleared on dismiss.
  const [physicsError, setPhysicsError] = useState<string | null>(null);

  // Phase 5: Extracted benchmark logic into dedicated hook
  const {
    benchmarkReport,
    showBenchmarkResults,
    setShowBenchmarkResults,
    isBenchmarkRunning,
    benchmarkPreset,
    benchmarkProgress,
    startBenchmark,
    cancelBenchmark,
    applyRecommendedPreset,
  } = useBenchmark(params, setParams, metrics, applyPreset);

  // Stable metrics handler: skip React re-render when the incoming
  // metrics are visually identical (same rounded FPS / quality /
  // resolution). The renderer pushes at 2Hz; without this guard every
  // push reconciles the entire App tree even when nothing changed.
  const handleMetricsUpdate = useCallback((next: PerformanceMetrics) => {
    setMetrics((prev) => {
      if (
        prev &&
        prev.currentFPS === next.currentFPS &&
        prev.rollingAverageFPS === next.rollingAverageFPS &&
        prev.quality === next.quality &&
        Math.abs(prev.renderResolution - next.renderResolution) < 0.001
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  // Runtime quality-governor signal from the renderer (fires ≤0.4Hz).
  // Changes ONLY the ray-tracing rung and deliberately preserves the
  // performancePreset label: flipping the preset badge on every auto-tune
  // reads as "presets changing by themselves". The Quality buttons +
  // Telemetry still show the true active rung.
  const handleQualityGovernor = useCallback((q: RayTracingQuality) => {
    setParams((prev) => {
      if (prev.features?.rayTracingQuality === q) return prev;
      const base =
        prev.features ?? getPreset(prev.performancePreset ?? "balanced");
      return { ...prev, features: { ...base, rayTracingQuality: q } };
    });
  }, []);

  // Reduced-blur mode with hysteresis: backdrop-blur re-rasterizes the
  // fullscreen canvas backdrop every frame, which alone can cost 10-20fps
  // on integrated/mobile GPUs. Enter below 40fps rolling average, exit
  // above 48fps (hysteresis prevents flapping at the boundary). Mobile is
  // always degraded: blur(20-50px) glass over a ray-marched canvas is the
  // single biggest mobile GPU cost outside the shader itself.
  // Initialized false to match SSR (isMobile reads navigator/window, which
  // don't exist server-side). The effect below converges to the true value
  // immediately after hydration — one frame of full blur at most.
  const [perfDegraded, setPerfDegraded] = useState(false);
  useEffect(() => {
    const avg = metrics?.rollingAverageFPS ?? 0;
    setPerfDegraded((prev) => {
      if (isMobile) return true;
      if (!prev && avg > 0 && avg < 40) return true;
      if (prev && avg > 48) return false;
      return prev;
    });
  }, [metrics?.rollingAverageFPS, isMobile]);

  useEffect(() => {
    if (params.features) {
      settingsStorage.saveFeatures(params.features);
    }
    settingsStorage.savePreset(params.performancePreset ?? "ultra-quality");
  }, [params.features, params.performancePreset]);

  const {
    mouse,
    cameraState,
    goToTourIndex,
    reducedMotion,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    nudgeCamera,
    startCinematic,
    startViewpoint,
    startAllViewpointsTour,
    stopCinematic,
    resetCamera,
    isCinematic,
    cinematicMode,
    currentViewpointId,

    tourIndex,
    tourTotal,
    nextViewpoint,
    prevViewpoint,
    toggleTourPause,
    tourPaused,
  } = useCamera(params, setParams);

  // Phase 9.5: Debug Overlay
  const [showDebug, setShowDebug] = useState(false);
  const toggleDebug = useCallback(() => setShowDebug((prev) => !prev), []);

  const [showQuantum, setShowQuantum] = useState(false);
  const [comparisonSpin, setComparisonSpin] = useState<number | null>(null);
  const quantumMassKg = params.mass * SOLAR_MASS;
  // Playback may temporarily need the optical renderer, even if the user
  // entered from the embedding view or disabled the disk in a preset.
  const viewParams = useMemo<SimulationParams>(() => {
    if (!isCinematic) return params;
    const features = params.features ?? REFERENCE_SHOT_FEATURES;
    const spin = comparisonSpin ?? params.spin;
    return {
      ...params,
      spin,
      diskDensity:
        params.diskDensity > 0
          ? params.diskDensity
          : DEFAULT_PARAMS.diskDensity,
      diskSize:
        params.diskSize > iscoRadius(1, spin, spin >= 0)
          ? params.diskSize
          : DEFAULT_PARAMS.diskSize,
      lensing: 1,
      features: {
        ...features,
        spacetimeVisualization: false,
        gravitationalLensing: true,
        rayTracingQuality:
          features.rayTracingQuality === "off"
            ? "medium"
            : features.rayTracingQuality,
        accretionDisk: true,
        dopplerBeaming: true,
      },
    };
  }, [isCinematic, params, comparisonSpin]);
  function preparePlayback() {
    setComparisonSpin(null);
    setIsCompact(true);
    setShowQuantum(false);
  }
  function playGuidedTour() {
    preparePlayback();
    startAllViewpointsTour();
  }
  const hudVisible = showUI && !isCinematic && !isInfoExpanded && isCompact;

  // Phase 7: Keyboard shortcuts for accessibility
  useKeyboard({
    setParams,
    applyPreset,
    setShowUI,
    nudgeCamera,
    toggleDebug,
    stopCinematic,
    isTourActive: cinematicMode === "viewpoints-tour",
    isCinematic,
    onTourNext: nextViewpoint,
    onTourPrev: prevViewpoint,
    onToggleTourPause: toggleTourPause,
  });

  // Phase 6: WebGPU Support Hook
  const [useWebGPU, setUseWebGPU] = useState(false);
  const [forceShowCompat, setForceShowCompat] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const requested = urlParams.get("webgpu") === "true";

      if (urlParams.get("debug_hud") === "true") {
        setForceShowCompat(true);
      }

      // The experimental compute path has a separate feature set. Keep
      // the complete WebGL scene on CPU adapters unless explicitly requested.
      setUseWebGPU(
        hardwareSupport.webgpu && (requested || !hardwareSupport.webgl),
      );
    }
  }, [hardwareSupport.webgpu, hardwareSupport.webgl]);

  useEffect(() => {
    physicsBridge.updateParameters(viewParams.mass, viewParams.spin);
  }, [viewParams.mass, viewParams.spin]);

  // SELF-HEALING: If hardware IS supported, force-hide the HUD and clean URL
  useEffect(() => {
    if (
      hardwareSupport.webgl &&
      !hardwareSupport.isSoftwareWebGL &&
      forceShowCompat
    ) {
      setForceShowCompat(false);
      const url = new URL(window.location.href);
      url.searchParams.delete("debug_hud");
      window.history.replaceState({}, "", url.toString());
    }
  }, [hardwareSupport.webgl, hardwareSupport.isSoftwareWebGL, forceShowCompat]);

  useEffect(() => {
    let cancelled = false;
    // Trigger Physics Bridge Initialization
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    physicsBridge.ensureInitialized().catch((err: any) => {
      if (cancelled) return;
      // eslint-disable-next-line no-console
      console.error("Critical Physics Initialization Failure:", err);
      // Dismiss loading overlay on failure so the user sees the canvas
      // (which falls back to Schwarzschild approximations), but surface a
      // dismissible degraded-mode banner with the failure reason.
      setPhysicsError(String(err?.message || err));
      setPhysicsReady(true);
    });

    // Subscribe to bridge status: a stalled worker flips to "degraded".
    // Keep the canvas visible (physicsReady stays true) and show the banner.
    const unsubscribeStatus = physicsBridge.onStatusChange((status: string) => {
      if (cancelled) return;
      if (status === "degraded") {
        const detail = physicsBridge.getLastWorkerError();
        setPhysicsError(
          detail
            ? `Physics worker stalled — ${detail}`
            : "Physics worker stalled — telemetry frozen; retry to restart",
        );
      }
    });

    // Safety timeout: dismiss loading overlay after 15s even if WASM
    // fails silently, so the user can interact with the canvas in
    // fallback mode rather than being trapped at a spinner.
    const safetyTimeout = setTimeout(() => {
      if (!cancelled) setPhysicsReady(true);
    }, 15000);

    // Poll physicsBridge.isReady() so the loading overlay can disappear
    // once the worker acknowledges WASM initialization.
    const pollInterval = setInterval(() => {
      if (cancelled) return;
      if (physicsBridge.isReady()) {
        setPhysicsReady(true);
        clearInterval(pollInterval);
        clearTimeout(safetyTimeout);
      }
    }, 200);

    // Wire visibility listener and capture its teardown function so it
    // is cleaned up on unmount (fixes issue 2.4: event listener leak).
    const detachVisibility = physicsBridge.attachVisibilityListener();

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
      clearTimeout(safetyTimeout);
      detachVisibility();
      unsubscribeStatus();
    };
  }, []);

  // ── Background Audio ──
  const {
    isPlaying: audioPlaying,
    volume: audioVolume,
    toggle: onAudioToggle,
    setVolume: onAudioVolumeChange,
    handleInteraction: handleAudioInteraction,
  } = useAudio();

  // Stable callbacks for memoized overlays (inline closures would defeat
  // their memo on every App render).
  const handleWasmDismiss = useCallback(async () => {
    // Retry: restart the worker, then clear the banner on success.
    // On failure keep the banner (status already flips to "failed").
    try {
      await physicsBridge.restartWorker();
      setPhysicsError(null);
    } catch {
      // Keep banner visible; bridge status is already "failed".
    }
  }, []);
  const handleBenchmarkClose = useCallback(
    () => setShowBenchmarkResults(false),
    [setShowBenchmarkResults],
  );
  // Stable DebugOverlay metrics object (was rebuilt inline every render,
  // defeating memoization downstream).
  const debugMetrics = useMemo<DebugMetrics>(
    () =>
      metrics
        ? {
            ...metrics,
            totalFrameTimeMs: metrics.frameTimeMs,
          }
        : {
            totalFrameTimeMs: 0,
            frameTimeMs: 0,
            currentFPS: 0,
            rollingAverageFPS: 0,
            quality: "medium",
            renderResolution: 1,
          },
    [metrics],
  );

  return (
    <div
      className="simulation-root relative w-full h-dvh bg-black overflow-hidden select-none font-sans text-white"
      data-perf-degraded={perfDegraded ? "true" : "false"}
      onClick={handleAudioInteraction}
      onTouchStart={handleAudioInteraction}
    >
      {/* WASM compilation loading overlay. Hides once the physics bridge
          acknowledges the worker + Rust kernel are operational. Shows a
          dismissible degraded-mode banner when physicsError is set. */}
      <WasmLoadingOverlay
        visible={!physicsReady || physicsError !== null}
        error={physicsError}
        onDismiss={handleWasmDismiss}
      />

      {(forceShowCompat ||
        (hardwareSupport.isReady &&
          !hardwareSupport.webgl &&
          !hardwareSupport.webgpu)) && <CompatibilityHUD />}

      <ErrorBoundary>
        {/* Wait for hardware detection before mounting any canvas: otherwise
            WebGL mounts immediately and is torn down seconds later when
            detection resolves (WebGPU switch, software fallback) — a full
            recompile + black flash right at startup. The WASM loading
            overlay already covers the screen meanwhile, so this is free. */}
        {!hardwareSupport.isReady ? (
          <div className="absolute inset-0 z-0 bg-black" />
        ) : viewParams.features?.spacetimeVisualization ? (
          <SpacetimeCanvas
            mass={params.mass}
            spin={params.spin}
            className="absolute inset-0 z-0"
          />
        ) : useWebGPU ? (
          <WebGPUCanvas
            onUnavailable={
              hardwareSupport.webgl ? () => setUseWebGPU(false) : undefined
            }
            params={viewParams}
            mouse={mouse}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleWheel}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMetricsUpdate={handleMetricsUpdate}
          />
        ) : (
          <WebGLCanvas
            params={viewParams}
            mouse={mouse}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleWheel}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMetricsUpdate={handleMetricsUpdate}
            onQualityChange={handleQualityGovernor}
          />
        )}

        {/* SEO: Hidden physics guide for crawlers */}
        <PhysicsGuide />

        <AnimatePresence>
          {hudVisible && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="simulation-header"
            >
              {/* SLEEK IDENTITY HUD */}
              <IdentityHUD />

              <Telemetry
                params={params}
                inclination={mouse.y * Math.PI}
                zoom={cameraState.viewZoom}
                metrics={metrics}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {isCinematic && (
          <CinematicOverlay
            params={viewParams}
            originalSpin={params.spin}
            onSpinChange={setComparisonSpin}
            zoom={cameraState.viewZoom ?? params.zoom}
            phi={cameraState.phi}
            seconds={cameraState.sceneSeconds ?? 0}
            cinematicMode={cinematicMode}
            tourIndex={tourIndex}
            tourPaused={tourPaused}
            reducedMotion={reducedMotion}
            onSelectViewpoint={goToTourIndex}
            onPrevViewpoint={prevViewpoint}
            onNextViewpoint={nextViewpoint}
            onToggleTourPause={toggleTourPause}
            onExitTour={stopCinematic}
            audioPlaying={audioPlaying}
            onAudioToggle={onAudioToggle}
          />
        )}

        {hudVisible && showQuantum && (
          <div className="quantum-panel">
            <div className="flex justify-between items-center pl-3 text-sm">
              Quantum effects · {params.mass.toFixed(1)} M☉
              <button
                type="button"
                onClick={() => setShowQuantum(false)}
                className="w-11 h-11 grid place-items-center"
                aria-label="Close quantum effects panel"
              >
                <X size={18} />
              </button>
            </div>
            <BekensteinHawkingReadout
              massKg={quantumMassKg}
              spinStar={params.spin}
            />
            <HawkingSpectrumPanel
              massKg={quantumMassKg}
              spinStar={params.spin}
            />
          </div>
        )}

        {hudVisible && !showQuantum && (
          <button
            type="button"
            onClick={() => setShowQuantum(true)}
            className="quantum-toggle"
            aria-label="Open quantum effects visualization panel (illustrative)"
          >
            <Atom size={16} /> <span>Quantum effects</span>
          </button>
        )}

        <ControlPanel
          params={params}
          onParamsChange={setParams}
          showUI={showUI && !isInfoExpanded && !isCinematic && !showQuantum}
          onToggleUI={setShowUI}
          isCompact={isCompact}
          onCompactChange={setIsCompact}
          onStartBenchmark={startBenchmark}
          onCancelBenchmark={cancelBenchmark}
          isBenchmarkRunning={isBenchmarkRunning}
          onStartCinematic={(mode) => {
            preparePlayback();
            startCinematic(mode);
          }}
          onStartViewpoint={(id) => {
            preparePlayback();
            startViewpoint(id);
          }}
          onStartAllViewpointsTour={playGuidedTour}
          onResetCamera={resetCamera}
          isCinematic={isCinematic}
          cinematicMode={cinematicMode}
          currentViewpointId={currentViewpointId}
          tourIndex={tourIndex}
          tourTotal={tourTotal}
          audioPlaying={audioPlaying}
          audioVolume={audioVolume}
          onAudioToggle={onAudioToggle}
          onAudioVolumeChange={onAudioVolumeChange}
        />

        <SimulationInfo
          isVisible={showUI && isCompact && !isCinematic && !showQuantum}
          isExpanded={isInfoExpanded}
          onToggleExpanded={setIsInfoExpanded}
        />

        {physicsReady && hudVisible && !showQuantum && !isBenchmarkRunning && (
          <div id="cinematic" className="tour-launch">
            <button
              type="button"
              onClick={playGuidedTour}
              aria-label="Start guided tour of black hole viewpoints"
            >
              <Compass size={20} /> Guided tour
            </button>
          </div>
        )}

        {!showUI && !isCinematic && (
          <div className="absolute bottom-8 right-8 z-30 animate-fade-in">
            <button
              onClick={() => setShowUI(true)}
              className="bg-black/40 backdrop-blur-md border border-white/10 rounded-full p-3 hover:bg-white/10 transition-all active:scale-95 shadow-lg group"
            >
              <ChevronUp className="w-5 h-5 text-white/80 group-hover:text-white transition-colors" />
            </button>
          </div>
        )}

        <AnimatePresence>
          {isBenchmarkRunning && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
              >
                <div className="relative group overflow-hidden rounded-full liquid-glass border border-white/10 shadow-2xl p-2.5 px-6 flex items-center gap-4">
                  {/* Liquid Glass Infrastructure */}
                  <div className="absolute inset-0 liquid-glass-highlight z-1 pointer-events-none" />
                  <div className="absolute inset-x-0 top-0 liquid-glass-top-line z-30" />

                  <div className="relative z-40 flex items-center gap-4">
                    <div className="w-2.5 h-2.5 rounded-full border border-white/20 border-t-white animate-spin shrink-0" />
                    <span className="text-white text-[9.5px] font-black uppercase tracking-[0.2em] leading-none">
                      Optimizing{" "}
                      {benchmarkPreset?.replace("-", " ") ||
                        "Global Parameters"}
                    </span>
                    <span className="text-white/40 text-[8px] font-mono font-black">
                      {Math.round(benchmarkProgress * 100)}%
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {showBenchmarkResults && benchmarkReport && (
          <BenchmarkResults
            report={benchmarkReport}
            onClose={handleBenchmarkClose}
            onApplyRecommended={applyRecommendedPreset}
          />
        )}

        {/* Debug Overlay */}
        <DebugOverlay
          enabled={showDebug && !isCinematic}
          onToggle={setShowDebug}
          metrics={debugMetrics}
          backend={
            useWebGPU
              ? "WebGPU"
              : hardwareSupport.isSoftwareWebGL
                ? "WebGL (CPU)"
                : "WebGL"
          }
        />
      </ErrorBoundary>
    </div>
  );
};

export default App;
