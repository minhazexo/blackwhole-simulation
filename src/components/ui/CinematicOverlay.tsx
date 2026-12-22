"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  Atom,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  LayoutGrid,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { TOUR_DWELL_SECONDS, VIEWPOINTS } from "@/config/viewpoints.config";
import {
  VIEWPOINT_FLY_DURATION,
  ORBIT_MAX_DURATION,
} from "@/hooks/camera/cinematic-sequences";
import type { CinematicMode } from "@/hooks/camera/types";
import { usePhysicsState } from "@/hooks/usePhysicsState";
import { C, G, SOLAR_MASS } from "@/physics/constants";
import type { SimulationParams } from "@/types/simulation";
import styles from "./CinematicOverlay.module.css";

interface CinematicOverlayProps {
  cinematicMode: CinematicMode;
  tourIndex: number;
  params: SimulationParams;
  originalSpin: number;
  onSpinChange: (spin: number) => void;
  zoom: number;
  phi: number;
  seconds: number;
  reducedMotion: boolean;
  tourPaused: boolean;
  onPrevViewpoint: () => void;
  onNextViewpoint: () => void;
  onSelectViewpoint: (index: number) => void;
  onToggleTourPause: () => void;
  onExitTour: () => void;
  audioPlaying: boolean;
  onAudioToggle: () => void;
}

const two = (n: number) => String(n).padStart(2, "0");
const signed = (spin: number) => (spin > 0 ? "+" : "") + spin.toFixed(2);
const clock = (seconds: number) =>
  two(Math.floor(seconds / 60)) + ":" + two(Math.floor(seconds % 60));

/** A meridional section. The marker follows the actual polar angle. */
function OrbitDiagram({ phi }: { phi: number }) {
  const x = 40 + 30 * Math.sin(phi),
    y = 40 - 30 * Math.cos(phi);
  return (
    <svg
      className={styles.diagram}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="40"
        cy="40"
        r="30"
        stroke="currentColor"
        strokeOpacity=".44"
        strokeDasharray="2 3"
      />
      <path d="M40 4V76M4 40H76" stroke="currentColor" strokeOpacity=".38" />
      <ellipse cx="40" cy="40" rx="26" ry="4.2" stroke="currentColor" />
      <path d={`M40 40 L${x} ${y}`} stroke="currentColor" />
      <circle cx="40" cy="40" r="8" fill="#080806" stroke="currentColor" />
      <circle cx={x} cy={y} r="6" fill="currentColor" opacity=".2" />
      <circle cx={x} cy={y} r="3" fill="currentColor" />
    </svg>
  );
}

type Panel = "Chapters" | "Physics";

export const CinematicOverlay = memo(function CinematicOverlay({
  cinematicMode,
  params,
  originalSpin,
  onSpinChange,
  zoom,
  phi,
  seconds,
  tourIndex,
  tourPaused,
  reducedMotion,
  onPrevViewpoint,
  onNextViewpoint,
  onSelectViewpoint,
  onToggleTourPause,
  onExitTour,
  audioPlaying,
  onAudioToggle,
}: CinematicOverlayProps) {
  const guided = cinematicMode === "viewpoints-tour";
  const scene =
    guided || cinematicMode === "viewpoint" ? VIEWPOINTS[tourIndex] : undefined;
  const dive = cinematicMode === "dive";
  const next = VIEWPOINTS[tourIndex + 1];
  const flight = reducedMotion ? 0 : VIEWPOINT_FLY_DURATION;
  const duration = flight + TOUR_DWELL_SECONDS;
  const {
    eventHorizonRadius,
    iscoRadius,
    photonSphereRadius,
    timeDilation,
    redshift,
    observerRadius,
  } = usePhysicsState(params, phi, zoom);
  const latitude = 90 - (phi * 180) / Math.PI;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [hidden, setHidden] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const resume = useRef(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const pauseButton = useRef<HTMLButtonElement>(null);
  const title = scene?.name ?? (dive ? "Infall dive" : "Orbital survey");
  const description =
    scene?.description ??
    (dive
      ? "The camera spirals inward and turns back just outside the horizon. Watch the time dilation rise as you approach."
      : "Follow the disk from above, skim the plane and pull back. Look for the far side bending over the shadow.");
  const labels = [
    ["Observer radius", observerRadius.toFixed(2) + " M"],
    ["Horizon", eventHorizonRadius.toFixed(2) + " M"],
    ["Disk ISCO", iscoRadius.toFixed(2) + " M"],
    ["Photon orbit", photonSphereRadius.toFixed(2) + " M"],
    ["Time dilation", timeDilation.toFixed(4) + "×"],
    ["Redshift to ∞", redshift.toFixed(4)],
  ];
  const openPanel = (value: Panel) => {
    resume.current = !tourPaused;
    if (resume.current) onToggleTourPause();
    setPanel(value);
    dialog.current?.showModal();
  };
  const closePanel = (index?: number) => {
    dialog.current?.close();
    setPanel(null);
    if (resume.current) onToggleTourPause();
    if (index !== undefined) onSelectViewpoint(index);
  };
  useEffect(() => {
    pauseButton.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section
      className={styles.stage}
      aria-label="Cinematic view"
      data-hidden={hidden}
    >
      <div
        className={styles.sky}
        onPointerDown={(e) => {
          swipe.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
        onPointerUp={(e) => {
          if (!swipe.current) return;
          const dx = e.clientX - swipe.current.x,
            dy = e.clientY - swipe.current.y;
          swipe.current = null;
          if (
            guided &&
            Math.abs(dx) > 55 &&
            Math.abs(dx) > Math.abs(dy) * 1.5
          ) {
            if (dx < 0) onNextViewpoint();
            else onPrevViewpoint();
          } else if (Math.hypot(dx, dy) < 10) setHidden((v) => !v);
        }}
      />
      <div className={styles.chrome} inert={hidden}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <svg
              width="38"
              height="38"
              viewBox="0 0 40 40"
              fill="none"
              aria-hidden="true"
            >
              <g
                transform="rotate(-24 20 20)"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <circle cx="20" cy="20" r="10" />
                <ellipse cx="20" cy="20" rx="19" ry="5" />
                <path d="M6 18Q20 7 34 18" strokeOpacity=".55" />
              </g>
            </svg>
            <div>
              <strong>{guided ? "Guided tour" : "Cinematic view"}</strong>
              <small>
                {guided
                  ? `Scene ${two(tourIndex + 1)} / ${two(VIEWPOINTS.length)}`
                  : "Black hole simulation"}
              </small>
            </div>
          </div>
          <nav className={styles.actions} aria-label="Tour options">
            {guided && (
              <button
                aria-label="Chapters"
                title="Choose a scene"
                onClick={() => openPanel("Chapters")}
              >
                <LayoutGrid />
                <span>Chapters</span>
              </button>
            )}
            <button
              aria-label="Physics"
              title="Explore physics"
              onClick={() => openPanel("Physics")}
            >
              <Atom />
              <span>Physics</span>
            </button>
            <button
              aria-label={audioPlaying ? "Mute music" : "Play music"}
              title={audioPlaying ? "Mute music" : "Play music"}
              onClick={onAudioToggle}
            >
              {audioPlaying ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              aria-label="Hide controls"
              title="Hide controls"
              className={styles.eye}
              onClick={() => setHidden(true)}
            >
              <EyeOff />
            </button>
            <button
              aria-label="Exit tour"
              title="Exit tour (Esc)"
              onClick={onExitTour}
            >
              <X />
              <span>Exit</span>
            </button>
          </nav>
        </header>
        <footer className={styles.footer}>
          <div className={styles.summary}>
            <div
              key={title}
              className={styles.caption}
              aria-live="polite"
              aria-atomic="true"
            >
              <div className={styles.topic}>
                {scene?.subtitle ?? "Camera study"}
              </div>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
            <div className={styles.instrument}>
              <OrbitDiagram phi={phi} />
              <dl>
                <div>
                  <dt>Radius</dt>
                  <dd>{observerRadius.toFixed(1)} M</dd>
                </div>
                <div>
                  <dt>Latitude</dt>
                  <dd>{latitude.toFixed(1)}°</dd>
                </div>
                <div>
                  <dt>Spin</dt>
                  <dd>{signed(params.spin)}</dd>
                </div>
              </dl>
            </div>
          </div>
          {guided && (
            <div className={styles.progress} aria-label="Scene timeline">
              {VIEWPOINTS.map((vp, i) => (
                <button
                  key={vp.id}
                  title={vp.name}
                  aria-label={`Scene ${i + 1} — ${vp.name}`}
                  aria-current={tourIndex === i ? "step" : undefined}
                  onClick={() => onSelectViewpoint(i)}
                >
                  <span>
                    <i
                      style={{
                        transform: `scaleX(${i < tourIndex ? 1 : i > tourIndex ? 0 : Math.min(seconds / duration, 1)})`,
                      }}
                    />
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className={styles.controls}>
            <div className={styles.time}>
              {guided && (
                <span>
                  {clock(tourIndex * duration + seconds)}{" "}
                  <b>/ {clock(VIEWPOINTS.length * duration)}</b>
                </span>
              )}
              <small>
                {tourPaused
                  ? "Paused"
                  : scene && seconds < flight
                    ? "In flight"
                    : guided
                      ? (next ? "Next in " : "Ends in ") +
                        Math.ceil(Math.max(0, duration - seconds)) +
                        "s"
                      : cinematicMode === "orbit"
                        ? clock(Math.max(0, ORBIT_MAX_DURATION - seconds)) +
                          " left"
                        : "Observing"}
              </small>
            </div>
            <div className={styles.transport}>
              {guided && (
                <button
                  disabled={!tourIndex}
                  onClick={onPrevViewpoint}
                  aria-label="Previous viewpoint"
                  title="Previous scene (←)"
                >
                  <ChevronLeft />
                </button>
              )}
              <button
                ref={pauseButton}
                className={styles.play}
                onClick={onToggleTourPause}
                aria-label={tourPaused ? "Resume tour" : "Pause tour"}
                title={tourPaused ? "Resume (Space)" : "Pause (Space)"}
              >
                {tourPaused ? (
                  <Play fill="currentColor" />
                ) : (
                  <Pause fill="currentColor" />
                )}
              </button>
              {guided && (
                <button
                  onClick={onNextViewpoint}
                  aria-label={next ? "Next viewpoint" : "Finish tour"}
                  title={next ? "Next scene (→)" : "Finish tour"}
                >
                  {next ? <ChevronRight /> : <Check />}
                </button>
              )}
            </div>
            {guided ? (
              <button className={styles.next} onClick={onNextViewpoint}>
                <small>{next ? "Up next" : "Final scene"}</small>
                <span>{next?.name ?? "Finish tour"}</span>
              </button>
            ) : (
              <button onClick={onExitTour}>End view</button>
            )}
          </div>
        </footer>
      </div>
      {hidden && (
        <button
          className={styles.reveal}
          onClick={() => setHidden(false)}
          aria-label="Show controls"
        >
          <Eye />
        </button>
      )}

      <dialog
        ref={dialog}
        className={styles.drawer}
        aria-label={panel ?? "Tour options"}
        onCancel={(e) => {
          e.preventDefault();
          closePanel();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) closePanel();
        }}
      >
        <div className={styles.sheet}>
          <div className={styles.sheetHeader}>
            <h3>{panel}</h3>
            <button onClick={() => closePanel()} aria-label="Close panel">
              <X />
            </button>
          </div>
          {panel === "Chapters" && (
            <div className={styles.list}>
              {VIEWPOINTS.map((v, i) => (
                <button
                  key={v.id}
                  onClick={() => closePanel(i)}
                  aria-current={i === tourIndex ? "step" : undefined}
                >
                  <small>{two(i + 1)}</small>
                  <OrbitDiagram phi={v.camera.phi} />
                  <span>
                    {v.name}
                    <small>{v.subtitle}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </div>
          )}
          {panel === "Physics" && (
            <div className={styles.notes}>
              <div className={styles.experiment}>
                <h4>
                  Compare spin <span>a* {signed(params.spin)}</span>
                </h4>
                <div>
                  {[-1, 0, 1].map((sign) => {
                    const value = sign * (Math.abs(originalSpin) || 0.8);
                    return (
                      <button
                        key={sign}
                        aria-pressed={params.spin === value}
                        onClick={() => onSpinChange(value)}
                      >
                        {sign === 0
                          ? "Zero"
                          : sign < 0
                            ? "Negative"
                            : "Positive"}
                      </button>
                    );
                  })}
                </div>
                <p>
                  Watch the inner disk edge move as the spin changes. The gas
                  keeps orbiting in the same direction.
                </p>
                <button
                  onClick={() => onSpinChange(originalSpin)}
                  disabled={originalSpin === params.spin}
                >
                  <RotateCcw />
                  Restore {signed(originalSpin)}
                </button>
              </div>
              <h4>{title}</h4>
              <p>{description}</p>
              <dl>
                {labels.map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p>
                For this black hole ({params.mass.toFixed(1)} M☉), one M is{" "}
                {((G * params.mass * SOLAR_MASS) / (C * C * 1000)).toFixed(2)}{" "}
                km. Radii are measured from the centre in these units.
              </p>
              <p>
                The ISCO is the innermost stable circular orbit. The photon
                orbit shown follows the disk direction in the equatorial plane.
                Redshift here is for light with zero axial angular momentum.
              </p>
              {scene && (
                <ul>
                  {scene.facts.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </dialog>
    </section>
  );
});
