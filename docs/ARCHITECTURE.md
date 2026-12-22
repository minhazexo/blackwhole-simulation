# Simulation architecture

The React page owns controls and renderer selection. The Rust worker computes the disk profile and geometric readouts. GPU shaders compute the image. See [the physics guide](./PHYSICS.md) for the equations, assumptions and validation commands.

## From controls to pixels

```mermaid
flowchart LR
    Page["React page and controls"] -->|mass, spin| Bridge["PhysicsBridge"]
    Bridge -->|INIT, UPDATE_PARAMS| Worker["Physics worker"]
    Worker --> WASM["gravitas-wasm and gravitas-core"]
    WASM --> Worker
    Worker -->|shared telemetry| Bridge
    Worker -->|transferred DISK_PROFILE| Bridge
    Page -->|simulation parameters| Renderer["WebGL 2 or experimental WebGPU"]
    Camera["useCamera and liveCamera"] -->|angles| Renderer
    Bridge -->|radial samples| Renderer
    Bridge -->|optional shadow guide| Renderer
    Renderer --> Rays["Kerr rays and disk transfer"]
    Rays --> HDR["HDR scene"]
    HDR --> Resolve["Temporal filtering and tone mapping"]
    Resolve --> Canvas["Canvas"]
```

- [The page](../src/app/page.tsx) owns the simulation state. [Simulation config](../src/config/simulation.config.ts) defines parameter ranges, spin and feature presets. [The opening shot](../src/config/reference-shot.config.ts) supplies the camera, disk, sky and exposure defaults. Presets can override individual rendering features.
- [useCamera](../src/hooks/useCamera.ts) publishes the current angles on [liveCamera](../src/engine/camera-live.ts) every animation frame. The renderer can follow those angles independently of the React update cadence. The separate [physics hook](../src/hooks/usePhysicsState.ts) computes dimensionless HUD radii and the camera clock factor without changing the worker state.
- [PhysicsBridge](../src/engine/physics-bridge.ts) initializes [the worker](../src/workers/physics.worker.ts), reports readiness and tracks its heartbeat. The worker imports the wasm-pack build of [gravitas-wasm](../physics-engine/gravitas-wasm/src/lib.rs). Without shared memory, the bridge can load the same module on the main thread.
- [gravitas-core](../physics-engine/gravitas-core/src) implements the metric, geodesic library, disk and critical curve in Rust. The Rust reference geodesic integrators are tested independently. They do not run once per screen pixel.

## Moving data across the worker boundary

The [shared schema](../src/engine/sab-schema.ts) uses indices of 32-bit elements. Byte offsets are four times the indices. The worker copies camera and physics data from WebAssembly memory into shared memory. It increments the sequence counter before and after the copy. Readers accept a snapshot only when the counter is even and unchanged across the copy.

| Block     | Start index | Contents                                      |
| --------- | ----------: | --------------------------------------------- |
| CONTROL   |           0 | Operator inputs and time step                 |
| CAMERA    |          64 | Camera position, velocity and orientation     |
| PHYSICS   |         128 | Metric radii, mass, spin and the shadow guide |
| TELEMETRY |         256 | Sequence counter and reserved telemetry slots |
| LUTS      |        2048 | Reserved region                               |

The PHYSICS block holds 128 floats. Its slot 15 holds the guide point count. Slots 16–127 hold up to 56 pairs. Sampling both branches within this limit keeps the curve closed. WebGL uses the current polar angle to request the guide.

The disk profile travels separately from the shared block. On initialization and spin changes the worker transfers a fresh `Float32Array` in a `DISK_PROFILE` message with its spin. The bridge discards stale replies. Logarithmic sampling from the signed ISCO to 100 M and normalization to the peak make the 512-element profile independent of mass. The main-thread fallback calls the same WebAssembly export. Both renderers have an analytic startup profile.

## Rendering

[WebGLRenderer](../src/rendering/webgl/renderer.ts) uses [ShaderManager](../src/shaders/manager.ts) to compile feature variants of [the fragment shader](../src/shaders/blackhole/fragment.glsl.ts). The noise field, single-channel R16F disk profile and Milky Way panorama use texture units 2, 4 and 6. The fragment shader traces one backward ray per sample and accumulates disk emission before adding the transmitted sky. The shadow guide is a separate diagnostic.

The two backends share [diskFlags](../src/types/simulation.ts). Bit 0 enables the orbiting tracer. Bit 1 overrides light travel time for the simultaneous-emission comparison. Zero selects delayed emission and an unmarked disk. WebGL uses the integer uniform `u_diskFlags`. WebGPU uses `disk_flags` at byte 28 of its 32-byte physics uniform, the previously unused last word. The Rust/WASM shared memory layout is unchanged.

The high-quality preset allows 128 steps. Software WebGL caps the budget at 64 and limits the scene to about 480,000 pixels at rest or 120,000 during camera movement. It disables subpixel jitter at low software frame rates. A separate optional Auto-Tune controller adjusts quality and render scale. The HDR scene goes through temporal filtering, optional bloom and a tone-mapped display pass.

The experimental [WebGPU renderer](../src/rendering/webgpu/renderer.ts) uses [a WGSL compute shader](../src/shaders/compute.wgsl.ts). Group 0 has the camera uniform, physics uniform, disk storage buffer and rgba16float output at bindings 0–3. The disk buffer begins with eight floats in order of temperature, optical density, gain, outer radius, aspect ratio, lensing strength, Doppler switch and star density. The 512 profile samples start at byte 32. A negative first sample selects the analytic fallback. A compute pass filters the image before a fullscreen tone-map pass. If device initialization or presentation fails, the page falls back to WebGL when available.

The spacetime visualization is a separate view. It displays illustrative geometry and does not supply the light paths used in the main image.
