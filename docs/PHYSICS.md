# How the simulation makes a black hole image

The dark patch is a **shadow**. Some directions on the camera's sky lead back to the horizon. Others reach distant stars, often after bending around the hole. Hot gas can lie in front of either kind of ray. That is why a bright stripe can cross the shadow and why the far side of one disk can appear both above and below it.

The default WebGL 2 renderer traces light through a stationary, uncharged Kerr spacetime. The gas follows a prescribed thin-disk model. The image is an educational visualization with an adjustable exposure and temperature scale.

## What to try

| Experiment                                                                           | What to look for                                              | Explanation                                                                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Set spin to zero, leave lensing at 1, turn off the disk and turn on the shadow guide | A circular outline                                            | All directions around a Schwarzschild hole are equivalent.                                               |
| Restore the disk and compare spins +0.8 and −0.8                                     | The gap changes and the shadow moves sideways                 | The disk keeps rotating in the same direction. The inner orbit changes from about 2.91 M to 8.43 M.      |
| Compare the equatorial and polar tour stops                                          | The bright and dim sides become more alike near the pole      | Less of the gas velocity points along the line of sight.                                                 |
| Toggle Doppler beaming                                                               | The moving gas loses much of its brightness asymmetry         | Disabling this term removes the dependence on the ray's axial angular momentum in the emitter frequency. |
| Double the mass at the same camera distance in Rs                                    | The shadow occupies the same angle and the gas becomes cooler | The camera and orbit radii scale with the mass. The temperature scale changes by a factor of about 0.84. |

## Coordinates, units and the observer

Use geometric units with G = c = 1. One M of length is GM/c², about 1.477 km per solar mass. One M of time is GM/c³, about 4.926 microseconds per solar mass. The mass slider is in solar masses. The camera distance is in Schwarzschild radii, so a distance of 26 Rs puts the observer at 52 M. Disk radii and the readouts marked M are in gravitational radii. Inclination θ is measured from the positive spin axis, with π/2 in the disk plane. Roll turns the whole camera.

In the following equations lengths are divided by M, so M = 1 and a is the signed dimensionless spin Jc/(GM²). The UI range is −0.99 to +0.99. The rendering equations below describe the physical lensing setting of 1. Turning the lensing strength down or up deliberately changes the light paths relative to the gas.

The Boyer–Lindquist metric functions used by the camera are

```text
Σ = r² + a² cos²θ
Δ = r² − 2r + a²
A = (r² + a²)² − a² Δ sin²θ
α = √(Σ Δ / A)                   lapse
ω = 2ar / A                      frame dragging
r+ = 1 + √(1 − a²)               outer event horizon
```

The camera is a locally nonrotating observer, also called a zero-angular-momentum observer (ZAMO). It rotates with the local frame at ω. The camera radius is clamped to at least 1.01 r+ to keep this frame timelike. The telemetry clock factor is dt/dτ = 1/α. The displayed redshift to infinity is 1/α − 1 for a photon with zero axial angular momentum. The disk has its own direction-dependent frequency shift.

## From a pixel to a null geodesic

[The fragment shader](../src/shaders/blackhole/fragment.glsl.ts) builds a normalized pinhole direction (x, y, z) with positive z pointing inward and a focal length of 1.5 times the shorter screen dimension. The observed photon energy is normalized to one. The conserved future-directed quantities are

```text
b = x √(A / Σ)
L = b sinθ                       axial angular momentum
E = α + ω L                      energy at infinity
pθ = y √Σ
Q = pθ² + cos²θ (b² − a² E²)     Carter constant
K = Q + (L − aE)²
```

Tracing backward in Mino time avoids a coordinate singularity at radial turning points. With u = 1/r and primes denoting derivatives along the backward Mino parameter, the separated radial potential gives

```text
(u′)² = E² + (a²E² − Q − L²) u² + 2 K u³ − a² Q u⁴
u″ = (a²E² − Q − L²) u + 3 K u² − 2 a² Q u³
```

The angular state is a unit direction n with nᵧ = cosθ. Separating the radial part of the azimuth change avoids division by sinθ near the poles. With eᵧ along the spin axis,

```text
n″ = −(Q + L² + 2a²E² nᵧ²) n + a²E² nᵧ eᵧ
radial azimuth rate = a u (2 E − a L u) / (1 − 2u + a² u²)
```

[The metric chunk](../src/shaders/blackhole/chunks/metric.ts) advances position and velocity with a fourth-order Runge–Kutta–Nyström step. The separate azimuth integral uses midpoint quadrature. A ray's step depends on its initial angular momentum and the quality setting. Near-extreme spin gets more integration time because some rays spend longer near unstable orbits.

Escaping rays interpolate to u = 0 and sample the sky in the outgoing direction. A captured ray contributes only emission encountered before capture. A ray that exhausts its finite budget gets no sky contribution. This can suppress very narrow, high-order images. Finite steps, texture filtering, screen resolution and floating-point precision limit the result.

## Light travel time

Open **Settings → Physics** and turn on **Orbiting hot spot**. Pause and compare the two **Light travel time** settings. A photon that circles the hole takes longer to arrive. At a single observation time, the direct and lensed images can therefore show the gas at different orbital phases. Turning the delay off samples every disk crossing at the same time while retaining the curved light paths.

The shaders integrate the Boyer–Lindquist coordinate lookback time T along each backward ray. In the equations below m is the lensing strength (1 for a physical Kerr ray), a is the spin multiplied by m, and u = 1/r. The rate follows from the separated Kerr time equation.

```text
D = 1 − 2mu + a²u²
dT/dλ = E/u² + Ea²cos²θ + 2mE/u + 2m(2mE − aLu)/D
F = −u′/(Eu) + 2m log(u)
d(T − F)/dλ = Ea²cos²θ + 2m(2mE − aLu)/D
             + u(mK − a²Qu)/E + 2m(E − u′)/u
```

At large distances, a small step in u can cover hundreds of M. The renderer evaluates F at the endpoints and uses midpoint quadrature for the remainder. It uses the direct rate for E ≤ 0.05 to avoid division by small or vanishing energy. Each disk hit uses the corresponding fraction of the step. A common offset r₀ + 2m log(r₀) is removed for all rays from the same camera, preserving relative delays while changing the time origin as the camera moves. These times describe images for a sequence of local observers. They do not model a moving spacecraft's worldline or its aberration.

## Horizon, photon orbits and shadow

For a nonrotating hole, the horizon is at 2 M, unstable photon orbits are at 3 M, and the innermost stable circular orbit (ISCO) of massive particles is at 6 M. The critical impact parameter seen from far away is 3√3 M, about 5.196 M. Increasing spin separates the two equatorial photon orbits.

```text
r_ph(s) = 2 [1 + cos((2/3) arccos(−s a))]       s = ±1
(L/E)_critical = a + s r_ph(s)^(3/2)
```

[The Rust shadow calculation](../physics-engine/gravitas-core/src/physics/shadow.rs) constructs the Bardeen curve using ξ = L/E and η = Q/E² along spherical photon orbits. Its impact coordinates are −ξ/sinθ and ±√(η + a² cos²θ − ξ² cot²θ). On the axis the circular limit comes from solving ξ = 0. WebGL projects each ray into that impact plane to draw the optional green guide. The guide is most useful outside the photon region at physical lensing strength. It does not create the shadow.

## The disk and its temperature

The gas has positive azimuthal angular velocity Ω = 1/(r^(3/2) + a). For negative spin the disk is retrograde. It stops at the corresponding ISCO and has zero torque there. [The Rust disk model](../physics-engine/gravitas-core/src/physics/disk.rs) evaluates the Page–Thorne radial flux for orbital specific energy ε and angular momentum ℓ,

```text
F(r) = − Ṁ Ω′(r) / [4π r (ε − Ωℓ)²] × ∫[ISCO,r] (ε − Ωℓ) ℓ′ dr
```

Here primes mean radial derivatives. The 1/r factor is needed to recover the distant-disk behavior F ∝ r⁻³. The code uses relative flux units with the common 4π normalization omitted. The worker integrates successive radial intervals with Simpson's rule and sends 512 normalized samples of F^(1/4), uniformly spaced in log radius from the ISCO to 100 M. The renderer interpolates between the samples. Until they arrive it uses a zero-torque Newtonian profile proportional to [r⁻³ (1 − √(r_ISCO/r))]^(1/4).

The temperature control chooses the peak at one solar mass. The additional M^(−1/4) factor models relative temperature scaling at fixed Eddington ratio. Normalizing the profile removes the absolute luminosity and spin-dependent peak amplitude. The opening temperature of 5,000 K is chosen for a warm visible-light image. A luminous stellar-mass accretion disk can radiate mainly in X-rays. The colors are illustrative and cannot be used to estimate mass or accretion rate.

## Frequency shift and absorption

A circular emitter's time component and the frequency ratio for the unit-energy camera ray are

```text
uᵗ = (1 + a/r^(3/2)) / √(1 − 3/r + 2a/r^(3/2))
g = ν_observer / ν_emitter = 1 / [uᵗ (E − Ω L)]
T_observed = g T_emitted
```

Conservation of Iν/ν³ gives a factor of g³ in specific intensity at the corresponding frequency and g⁴ in **bolometric** intensity after integrating over frequency. The approaching side can therefore look much brighter. [The disk shader](../src/shaders/blackhole/chunks/disk.ts) evaluates the approximate blackbody color at the shifted temperature. Chromaticity uses a rational approximation to the Planckian locus in CIE 1960 u,v, converted to linear sRGB. Display colors are bounded to 1,000–40,000 K. Intensity uses the fourth power of the shifted relative temperature, with separate exposure and highlight compression. For the distant sky, the energy convention gives g = 1/E. The sky gains a factor of g⁴ with g capped at 4. It has no atmospheric twinkle. This applies a brightness change to an RGB sky without reconstructing individual stellar spectra.

The disk has half-thickness H/R. WebGL clips ray segments to the radial and angular extent, interpolates a thin emitting surface for ordinary incidence and integrates a diffuse column at grazing incidence. A layer of optical depth τ covers 1 − exp(−τ) of the light still reaching the observer. This accumulates multiple images front to back. For optically thick surfaces a grey-atmosphere approximation weights the light by 0.5 + 0.75μ, with μ the cosine of the emission angle in the gas frame. The hemispheric flux integral 2∫₀¹ μ(0.5 + 0.75μ) dμ equals one. The shader blends this toward isotropic emission for low opacity and diffuse paths.

The procedural turbulence blends overlapping annuli spaced by 0.16 in log radius. Each pattern rotates at Ω for its own centre. This limits shear within each patch and keeps old simulations from winding into pixel-scale stripes. Heating fluctuations scale temperature as the fourth root of the relative flux. The optional hot spot adds a Gaussian excess in local flux at the smaller of 1.7 times the ISCO radius and the midpoint of the emitting interval. Its radius sets its angular velocity. Its width and contrast are illustrative. Both the disk and spot use a slowed clock targeting 1.8 M of coordinate time per second of playback, with frame intervals capped to avoid jumps.

## Tour and spacetime diagrams

The guided camera moves between prescribed viewpoints. Its latitude is 90° − θ, and its distance readout is the Boyer–Lindquist coordinate radius in M. Opening the physics panel freezes the camera so the effect of changing spin can be seen at the same viewpoint. The orbital survey and inward spiral are directed camera paths. The spiral turns back outside the horizon. Neither path models a freely falling observer.

For a locally nonrotating observer, positive and negative spins give opposite frame dragging. In units with M = 1, the diagrams use ω = 2ar/A. For equatorial light moving radially in this observer’s frame, dφ/dt = ω and |dr/dt| = Δ/√A. The cone opening illustrates this coordinate speed. A local observer still measures light moving at c. The tilt and grid distortion are visual aids.

The **Quantum effects** panel uses the mass slider in solar masses. Its horizon and Hawking estimates are illustrative. They do not feed radiation or evaporation back into the simulated spacetime.

## Scope and validation

The renderer assumes a stationary metric, prescribed gas orbits and a simple absorption model. There is no evolving fluid or magnetic field, self-gravity, returning radiation, polarization transport or frequency-resolved scattering. The delay calculation applies to disk emission, with finite-step errors largest on strongly bent rays. The redshift heatmap uses the deepest static equatorial potential along a ray. Jets, ring enhancement, temporal filtering, bloom and tone mapping are display effects. The separate spacetime grid is a teaching aid. The experimental WebGPU backend shares the orbit equations and temperature data, with simpler disk crossings, sky and post-processing.

- Rust unit tests check signed ISCO, the far-field flux law, the radial table against direct quadrature, and polar and equatorial shadow limits. Run `cargo test --release -p gravitas-core --lib` from `physics-engine/`.
- `bun run physics:regress` runs the repository's conservation, photon-ring, ISCO, Schwarzschild, near-extreme spin and normalization suites. These exercise Rust routines separately from the GPU.
- `bun run build:wasm` followed by `bun run test` compares the [TypeScript calculations](../src/physics/kerr.ts) with [compiled Rust/WASM](../src/__tests__/physics/wasm-integration.test.ts) for signed frame dragging, horizon radius, equatorial photon orbit and ISCO at spins −0.99, −0.8, 0, +0.8 and +0.99 and masses 0.1, 1 and 10 M☉.
- [The transfer test](../tests/visual-regression/transfer.test.ts) checks the GPU formulas against a flat turning ray, radial Schwarzschild travel from 1,000 M to 6 M, equatorial circular photon periods at four spins, sky gain and four Planckian chromaticities.
- `bun run shader:check` includes [a real WebGL pixel test](../tests/visual-regression/shadow.test.ts). It isolates the silhouette against a uniform sky and checks both equatorial edges at five spins and two integration budgets on a 1,025-pixel row. It also tests absorption, color, approaching-side brightness and the change in a hot spot image when light travel time is toggled. These checks do not bound errors at arbitrary camera positions. PNG comparisons require separate golden images.

## Further reading

- [Bardeen, Press & Teukolsky (1972), Rotating Black Holes](https://doi.org/10.1086/151796) derives the equatorial circular orbits and stability limits.
- [Page & Thorne (1974), Disk-Accretion onto a Black Hole](https://doi.org/10.1086/152990) develops the relativistic thin-disk flux.
- [Mino (2003), Perturbative Approach to an Orbital Evolution Around a Supermassive Black Hole](https://doi.org/10.1103/PhysRevD.67.084027) discusses the time parameter that separates Kerr motion.
- [Gralla, Holz & Wald (2019), Black Hole Shadows, Photon Rings, and Lensing Rings](https://arxiv.org/abs/1906.00873) explains the difference between a capture boundary and features of the emitting gas.
