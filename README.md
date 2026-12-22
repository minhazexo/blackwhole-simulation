# Interactive Black Hole Simulation

Explore a rotating black hole from a movable camera. Light follows Kerr null geodesics, so one disk can appear above, below and across the shadow. The temperature scale, gas texture and exposure are chosen for a visible-light illustration.

[Read the physics guide](./docs/PHYSICS.md) for the equations, experiments and model limitations.

## Guided tour

Select **Guided tour** to visit 12 viewpoints in 3 minutes and 36 seconds. Try **Bardeen’s Gaze** to see how the far side of the disk appears above and below the shadow.

- Jump to a view with **Chapters** or the timeline. Swipe left or right, press the arrow keys, or use `[` and `]` to step through the scenes.
- Press Space to pause the camera and Escape to close a panel or exit the tour. Tap the sky to hide or reveal the controls.
- Open **Physics** to hold the camera still and compare negative, zero and positive spin. Watch the inner edge of the disk move, then choose **Restore** to return to your original spin.
- With reduced motion enabled, the tour starts paused. You can step through still views or press play for an automatic slideshow.

Playback temporarily uses the optical view with lensing at 1, the accretion disk and Doppler beaming enabled. It restores your settings and camera on exit. **Settings → Modules** also offers individual views, **Orbit Tour** and **Infall Dive**.

## Watch light arrive at different times

Open **Settings → Physics → Accretion Dynamics**. Enable **Orbiting hot spot**, press **Pause**, then compare the scene with **Light travel time** on and off. Longer paths show the disk at earlier moments. Both settings are saved in the URL. Use `/#paused=true&hotSpot=true` to start with the tracer visible.

## How it works

- Next.js 16 and React 19 provide the controls, telemetry and guided tour.
- Rust compiled to WebAssembly computes the radial disk temperature profile and analytical shadow guide. The browser worker shares telemetry and transfers a new profile when spin changes.
- WebGL 2 traces rays backward in the camera frame using a fourth-order Runge–Kutta–Nyström integrator. It samples the gas at the emission time along each ray, combining thermal emission, gravitational and Doppler shifts, foreground absorption and a lensed sky.
- WebGPU is experimental. Use `?webgpu=true` to request it on a supported browser. It shares the orbit equations and disk profile with the default renderer and uses simpler sky, gas and post-processing effects.

See [the architecture guide](./docs/ARCHITECTURE.md) for the active code paths and buffer layouts.

## Installation & Deployment

### Prerequisites

- **Bun** (1.4.3+) and **Node.js** (20+)
- **Rust** (stable) with the wasm32-unknown-unknown target
- **wasm-pack**

### Local Setup

```bash
# 1. Install frontend dependencies
bun install

# 2. Compile WebAssembly and start the development server
bun run dev
```

---

## Documentation Index

1. [**ARCHITECTURE.md**](./docs/ARCHITECTURE.md) - System design, pipeline diagrams, and file structure.
2. [**PHYSICS.md**](./docs/PHYSICS.md) - Mathematical foundations (Kerr Metric, Redshift, Geodesics).
3. [**PERFORMANCE.md**](./docs/PERFORMANCE.md) - Optimization strategies (TAA, Uniform Batching, Adaptive LOD).

---

## License

MIT - Copyright (c) 2026 Minhazexo.
