/**
 * Cinematic Viewpoints
 *
 * Pre-defined camera positions with characteristic animations.
 * Each viewpoint places the observer at a specific (theta, phi, zoom)
 * in Boyer–Lindquist–style spherical coordinates and may apply a
 * subtle motion (slow orbit, drift, or still) while dwelling.
 *
 * Theta:   azimuthal angle (0 – 2π). π is the "front" (default).
 * Phi:     polar angle    (0 – π). π/2 is equatorial, 0 is north pole.
 * Zoom:    observer distance in Schwarzschild radii (0.5 – 500).
 *          The shader receives r = zoom * 2 * M, so `zoom` "Rs" equals
 *          2 M of Boyer–Lindquist radius. Metric radii (horizon, photon
 *          sphere, ISCO) are quoted below in units of M.
 *
 * Distances and static scene descriptions are independent of mass.
 * The physics panel derives the metric radii from the live signed spin.
 */

export interface ViewpointDef {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  /**
   * Short, concrete physics readouts shown under the description during the
   * tour (observer distance, inclination, lensing behaviour, ...). Static
   * strings describe the camera pose regardless of mass or spin.
   */
  facts: string[];
  /** Theme colour used for the UI badge (HSL hue) */
  hue: number;
  camera: {
    theta: number;
    phi: number;
    zoom: number;
  };
  animation: {
    type: "orbit" | "drift" | "still";
    /** Orbital angular speed (rad/s). Only meaningful for type "orbit". */
    speed?: number;
  };
  /**
   * How long (seconds) the viewpoint dwells before auto-returning.
   * 0 means "stay until the user interacts or picks another viewpoint."
   */
  duration: number;
}

export const VIEWPOINTS: ViewpointDef[] = [
  {
    id: "grand-survey",
    name: "The Grand Survey",
    subtitle: "The accretion disk",
    description:
      "Follow the spiral of hot gas toward the dark centre. The brightest part of the disk lies just outside its inner edge.",
    facts: [
      "The observer is 72 M from the centre",
      "The outer disk cools with increasing radius",
      "Doppler beaming brightens the approaching side",
    ],
    hue: 210,
    camera: { theta: Math.PI, phi: 0.85, zoom: 36 },
    animation: { type: "orbit", speed: 0.08 },
    duration: 0,
  },
  {
    id: "polar-majesty",
    name: "Polar Majesty",
    subtitle: "Doppler beaming",
    description:
      "From the pole, gas moves across your view. The bright and dim sides of the disk begin to look alike.",
    facts: [
      "The camera is about 9° off the axis",
      "Orbital motion produces less Doppler contrast",
      "A view exactly along the axis gives a circular shadow",
    ],
    hue: 280,
    camera: { theta: Math.PI, phi: 0.15, zoom: 34 },
    animation: { type: "orbit", speed: 0.06 },
    duration: 0,
  },
  {
    id: "bardeen-gaze",
    name: "Bardeen's Gaze",
    subtitle: "Gravitational lensing",
    description:
      "Look above the shadow. Gravity bends light from the far side of the disk into an arch. A second image curves underneath.",
    facts: [
      "The observer is 50 M from the centre",
      "The far side appears above the shadow",
      "A second image arcs underneath",
    ],
    hue: 30,
    camera: { theta: Math.PI, phi: 1.43, zoom: 25 },
    animation: { type: "orbit", speed: 0.12 },
    duration: 0,
  },
  {
    id: "disk-edge-on",
    name: "Disk Edge-On",
    subtitle: "Light and absorption",
    description:
      "Look along the disk just above its surface. Even a thin layer can hide what lies behind it when light travels far enough through the gas.",
    facts: [
      "The observer is at 64 M",
      "The camera is 1.2° above the plane",
      "Longer paths through gas absorb more light",
    ],
    hue: 60,
    camera: { theta: Math.PI / 2, phi: 1.55, zoom: 32 },
    animation: { type: "orbit", speed: 0.1 },
    duration: 0,
  },
  {
    id: "equatorial-ring",
    name: "Equatorial Ring",
    subtitle: "The equatorial plane",
    description:
      "The thin line across the shadow is nearby gas. The arcs above and below it are images of the more distant disk.",
    facts: [
      "The camera is in the equatorial plane",
      "The foreground disk can obscure the shadow",
      "Spin shifts the shadow sideways",
    ],
    hue: 170,
    camera: { theta: Math.PI, phi: Math.PI / 2, zoom: 26 },
    animation: { type: "orbit", speed: 0.15 },
    duration: 0,
  },
  {
    id: "below-the-abyss",
    name: "Below the Abyss",
    subtitle: "The southern sky",
    description:
      "Watch the main arc change sides as you cross the disk. The gas keeps spinning in the same direction.",
    facts: [
      "The observer is at 60 M",
      "The camera looks up from below the plane",
      "The gas keeps its direction of rotation",
    ],
    hue: 240,
    camera: { theta: Math.PI, phi: 2.45, zoom: 30 },
    animation: { type: "drift", speed: 0.05 },
    duration: 0,
  },
  {
    id: "retrograde-ascent",
    name: "Retrograde Ascent",
    subtitle: "The inner edge",
    description:
      "Compare the inner gap with spin on either side of zero. With negative spin, the gas orbits against the hole and its last stable orbit moves outward.",
    facts: [
      "The gas has a fixed rotation direction",
      "Negative spin makes the disk retrograde",
      "Retrograde disks have a larger inner gap",
    ],
    hue: 330,
    camera: { theta: Math.PI + 1.0, phi: 1.8, zoom: 22 },
    animation: { type: "orbit", speed: 0.09 },
    duration: 0,
  },
  {
    id: "frame-drag-reveal",
    name: "Frame Drag Reveal",
    subtitle: "Frame dragging",
    description:
      "A rotating black hole twists the paths of passing light. Reverse the spin in Physics and watch the shadow shift sideways.",
    facts: [
      "The camera is about 14° above the plane",
      "The approaching side is shifted toward blue",
      "Frame dragging changes sign with spin",
    ],
    hue: 120,
    camera: { theta: Math.PI + 0.5, phi: 1.32, zoom: 19 },
    animation: { type: "orbit", speed: 0.13 },
    duration: 0,
  },
  {
    id: "kerr-vortex",
    name: "Kerr Vortex",
    subtitle: "The shadow",
    description:
      "The dark outline marks light paths that end at the hole. The event horizon is smaller than the shadow you see.",
    facts: [
      "The observer is at 30 M",
      "Light can orbit closer in the direction of spin",
      "The shadow is circular at zero spin",
    ],
    hue: 20,
    camera: { theta: Math.PI + 0.8, phi: 1.2, zoom: 15 },
    animation: { type: "drift", speed: 0.06 },
    duration: 0,
  },
  {
    id: "photon-ring",
    name: "Photon Ring Close-Up",
    subtitle: "Light in orbit",
    description:
      "Trace the fine arcs against the shadow. Light that loops farther around the hole reaches us in progressively thinner bands.",
    facts: [
      "The observer is at 24 M",
      "Extra turns create increasingly narrow images",
      "The smallest arcs can be thinner than a pixel",
    ],
    hue: 350,
    camera: { theta: Math.PI + 0.3, phi: 1.2, zoom: 12 },
    animation: { type: "drift", speed: 0.04 },
    duration: 0,
  },
  {
    id: "the-whisper",
    name: "The Whisper",
    subtitle: "Inside the disk",
    description:
      "At 18 M, the disk stretches past the edges of the frame. A thin band of gas shines between you and the shadow.",
    facts: [
      "The camera looks inward along the disk plane",
      "Foreground gas can absorb light",
      "The shadow is the apparent capture region",
    ],
    hue: 0,
    camera: { theta: Math.PI, phi: Math.PI / 2, zoom: 9 },
    animation: { type: "drift", speed: 0.02 },
    duration: 0,
  },
  {
    id: "cosmic-panorama",
    name: "The Cosmic Panorama",
    subtitle: "The retreat",
    description:
      "As we pull back, the shadow dwindles against the stars. Light still takes the same winding paths near the hole.",
    facts: [
      "The observer is at 190 M",
      "The camera sees a wider physical region",
      "Gravity still bends light near the centre",
    ],
    hue: 190,
    camera: { theta: Math.PI, phi: 1.2, zoom: 95 },
    animation: { type: "still" },
    duration: 0,
  },
];

/**
 * Seconds each scene dwells during the auto-tour (after the fly-in).
 */
export const TOUR_DWELL_SECONDS = 14;

/** Look up a viewpoint by its id. Returns undefined if not found. */
export function getViewpoint(id: string): ViewpointDef | undefined {
  return VIEWPOINTS.find((v) => v.id === id);
}

/** Return the default viewpoint (first in the list). */
export function getDefaultViewpoint(): ViewpointDef {
  const first = VIEWPOINTS[0];
  if (!first) throw new Error("A tour requires a default viewpoint");
  return first;
}
