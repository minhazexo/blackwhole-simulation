/**
 * PhysicsGuide — Server-rendered SEO content block.
 *
 * This section is visually hidden (sr-only) but provides rich structured
 * content for search engine crawlers and AI agents. It is kept as a
 * separate component so the main page.tsx stays focused on interactive
 * logic.
 */
export function PhysicsGuide() {
  return (
    <section className="sr-only" aria-hidden="false" id="physics-guide">
      <h1>
        Black Hole | Black Hole Simulation | Interactive Real-time Physics
        Engine
      </h1>
      <p>
        The opening view shows the dark shadow of a rotating black hole. A band
        of hot gas crosses the foreground. Light from the far side bends around
        the hole and forms arcs above and below the shadow. The approaching side
        looks brighter because the gas moves toward the observer.
      </p>

      <h2>What is a Black Hole?</h2>
      <p>
        Inside the event horizon, even light cannot escape to a distant
        observer. The shadow in a backlit image appears larger than the horizon
        because gravity also captures light passing nearby.
      </p>

      <h2>History of Black Hole Observation and Theory</h2>
      <p>
        The concept of a &quot;dark star&quot; was first proposed in the 18th
        century by John Michell and Pierre-Simon Laplace. In 1915, Albert
        Einstein published his theory of <strong>General Relativity</strong>,
        and shortly after,
        <strong>Karl Schwarzschild</strong> found the first exact solution to
        the Einstein field equations, describing a non-rotating{" "}
        <strong>black hole</strong>. It wasn&apos;t until 1963 that{" "}
        <strong>Roy Kerr</strong>
        found the solution for rotating black holes, which is what this{" "}
        <strong>black hole simulator</strong>
        mathematically implements.
      </p>

      <h2>The Kerr Metric</h2>
      <p>
        In units where G and c equal one, the Kerr line element in
        Boyer–Lindquist coordinates is{" "}
        <i>
          ds² = -(1 - 2Mr/Σ)dt² - (4Mar sin²θ/Σ)dtdφ + (Σ/Δ)dr² + Σdθ² + (r² +
          a² + 2Ma²r sin²θ/Σ)sin²θdφ²
        </i>
        . Here M represents the mass, a is angular momentum per unit mass, Σ =
        r² + a²cos²θ, and Δ = r² − 2Mr + a². The spin slider adjusts the
        dimensionless ratio a/M.
      </p>

      <h2 id="features">Scientific Visualizations and Features</h2>
      <ul>
        <li>
          Under Settings, open Physics and enable Orbiting hot spot. This adds a
          bright patch of gas outside the innermost stable circular orbit.
        </li>
        <li>
          Pause and switch Light travel time off and on. Light can reach the
          camera along several paths. Longer paths show the hot spot at an
          earlier point in its orbit. With delays off, all paths show the same
          moment.
        </li>
        <li>
          At the initial camera angle, the hot spot appears near the left edge
          of the shadow with delays on. Turning delays off at the starting time
          brightens the arcs above and below the shadow.
        </li>
      </ul>

      <h2>Black Hole Technical Glossary</h2>
      <article>
        <h3>Innermost Stable Circular Orbit (ISCO)</h3>
        <p>
          The smallest radius where matter can stably orbit a{" "}
          <strong>black hole</strong> before falling in.
        </p>

        <h3>Lense-Thirring Effect (Frame Dragging)</h3>
        <p>
          How a rotating <strong>black hole</strong> twists the very fabric of
          spacetime around it.
        </p>

        <h3>Schwarzschild Radius</h3>
        <p>
          The radius of the <strong>Event Horizon</strong> for a non-rotating{" "}
          <strong>black hole</strong>.
        </p>

        <h3>Hawking Radiation</h3>
        <p>
          A theoretical thermal radiation emitted by{" "}
          <strong>black holes</strong> due to quantum effects near the horizon.
        </p>
      </article>

      <h2>Schwarzschild and Kerr Black Holes</h2>
      <table>
        <caption>Physical Differences in Black Hole Models</caption>
        <thead>
          <tr>
            <th>Property</th>
            <th>Schwarzschild (a=0)</th>
            <th>Kerr (a ≠ 0)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Rotation</td>
            <td>Static / Non-rotating</td>
            <td>Rotating / Spin Parameter a</td>
          </tr>
          <tr>
            <td>Event Horizon</td>
            <td>Radius 2M</td>
            <td>Outer radius M + √(M² − a²)</td>
          </tr>
          <tr>
            <td>Ergosphere</td>
            <td>None</td>
            <td>Between the horizon and the outer static limit</td>
          </tr>
          <tr>
            <td>Photon Sphere</td>
            <td>Static at r=3M</td>
            <td>Asymmetric (Prograde/Retrograde)</td>
          </tr>
        </tbody>
      </table>

      <h2>Real-World Black Hole Case Studies</h2>
      <article>
        <h3>M87* (Messier 87)</h3>
        <p>
          In 2019 the Event Horizon Telescope collaboration published an image
          of M87* made with radio telescopes. The bright ring provides a useful
          comparison for the effect of gravitational lensing. This simulation
          uses illustrative thermal colors and a thin disk. Reproducing the
          radio data requires a model of the magnetized plasma and the telescope
          response.
        </p>
        <h3>Sagittarius A*</h3>
        <p>
          The black hole at the center of the Milky Way has less mass than M87*.
          At equal spin and orbital radius measured in gravitational radii, the
          orbital period scales in proportion to mass. The animation uses a
          slowed clock so you can follow the moving gas.
        </p>
      </article>

      <h2>How to Cite this Black Hole Simulation</h2>
      <div className="citations">
        <p>
          Students and researchers can use the following formats to cite this{" "}
          <strong>black hole simulation</strong> in their work:
        </p>
        <pre>
          {`\nBibTeX:\n@misc{blackhole_sim_2026,\n  author = {Singh, M. P.},\n  title = {Interactive Kerr Metric Black Hole Simulation Engine},\n  year = {2026},\n  publisher = {Vercel/OpenScience},\n  journal = {Real-time Relativistic Optics},\n  url = {https://blackhole-simulation.vercel.app}\n}\n              `}
        </pre>
        <p>
          APA: Singh, M. P. (2026). <i>Interactive Black Hole Simulation</i>.
          Retrieved from https://blackhole-simulation.vercel.app
        </p>
      </div>

      <h2>Technical Specifications: Physical Constants &amp; Tensors</h2>
      <table className="spec-sheet">
        <caption>High-Precision Physics Constants Used in Simulation</caption>
        <thead>
          <tr>
            <th>Constant / Parameter</th>
            <th>Mathematical Symbol</th>
            <th>Applied Value / Accuracy</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Schwarzschild Radius</td>
            <td>rₛ = 2GM/c²</td>
            <td>Calculated per M_sol</td>
          </tr>
          <tr>
            <td>Kerr Spin Parameter</td>
            <td>a* = cJ/(GM²)</td>
            <td>−0.99 ≤ a* ≤ 0.99</td>
          </tr>
          <tr>
            <td>Boyer-Lindquist Δ</td>
            <td>Δ = r² - 2Mr + a²</td>
            <td>Full Kerr Identity</td>
          </tr>
          <tr>
            <td>Lapse Function</td>
            <td>α = √((ΣΔ)/(A))</td>
            <td>Numerical Convergence</td>
          </tr>
          <tr>
            <td>Metric Determinant</td>
            <td>√-g = Σ sin θ</td>
            <td>Invariant Volume</td>
          </tr>
        </tbody>
      </table>

      <h2>Open Science Citation Hub: Black Hole Research</h2>
      <article>
        <p>
          This <strong>black hole simulation</strong> is built upon the open
          science movement. We recommend the following high-authority resources
          for students and researchers:
        </p>
        <ul>
          <li>
            <strong>NASA Astrophysics Data System (ADS)</strong>: For
            peer-reviewed papers on the <strong>Kerr Metric</strong>.
          </li>
          <li>
            <strong>Harvard-Smithsonian Center for Astrophysics</strong>: Home
            of the <strong>Event Horizon Telescope (EHT)</strong>.
          </li>
          <li>
            <strong>
              LIGO (Laser Interferometer Gravitational-Wave Observatory)
            </strong>
            : Studying the collision of <strong>binary black holes</strong>.
          </li>
          <li>
            <strong>arXiv.org (Cornell University)</strong>: For pre-print
            research in <strong>Numerical Relativity</strong> and{" "}
            <strong>General Relativity</strong>.
          </li>
        </ul>
      </article>

      <h2>Interactive Black Hole Curriculum: Educational Wiki</h2>
      <div className="curriculum">
        <section>
          <h3>Module 1: The Anatomy of a Black Hole</h3>
          <p>
            Learn about the Schwarzschild radius, the difference between stellar
            and supermassive black holes, and the invisible boundary of the{" "}
            <strong>event horizon</strong>.
          </p>
        </section>
        <section>
          <h3>Module 2: Relativistic Light Transport</h3>
          <p>
            Understanding how light orbits a <strong>black hole</strong> in the{" "}
            <strong>photon sphere</strong> and how gravitational lensing creates
            the characteristic &quot;ring&quot; appearance.
          </p>
        </section>
        <section>
          <h3>Module 3: Rotational Spacetime (Kerr)</h3>
          <p>
            An in-depth look at frame-dragging, the ergosphere, and how the spin
            parameter &apos;a&apos; affects the shape and stability of the{" "}
            <strong>black hole shadow</strong>.
          </p>
        </section>
        <section>
          <h3>Module 4: Accretion Physics</h3>
          <p>
            Study the thermodynamics of the <strong>accretion disk</strong>, the
            ISCO radius, and the Novikov-Thorne model for relativistic plasma
            flows.
          </p>
        </section>
      </div>

      <h2>Computational Physics Reference</h2>
      <p>
        The Rust physics kernel supplies a radial temperature profile. The
        renderer follows light paths backward from the camera. Each disk
        crossing contributes light according to the local temperature, the
        frequency shift, the emission angle and the opacity of gas along the
        path. The gas texture approximates turbulence. The simulation does not
        evolve the fluid or magnetic field.
      </p>

      <h2 id="references">Scientific References and Bibliographic Study</h2>
      <p>
        This <strong>black hole simulation</strong> is based on decades of
        theoretical research:
      </p>
      <ul>
        <li>
          <strong>Luminet (1979)</strong>: Provided the first computer-generated
          image of a <strong>black hole</strong>.
        </li>
        <li>
          <strong>Bardeen (1973)</strong>: Defined the photon capture orbits and
          the Kerr shadow geometry.
        </li>
        <li>
          <strong>Novikov-Thorne (1973)</strong>: Established the standard model
          for <strong>black hole accretion disks</strong>.
        </li>
        <li>
          <strong>Müller (2012)</strong>: Techniques for integrating geodesics
          in General Relativistic environments.
        </li>
      </ul>

      <h2>Virtual Physics Library: Black Hole Phenomena</h2>
      <article>
        <h3>Gravitational Time Dilation</h3>
        <p>
          A distant observer receives light from a stationary source deep in a
          gravitational field at a lower frequency. For the orbiting gas, motion
          also changes the observed frequency.
        </p>

        <h3>The No-Hair Theorem</h3>
        <p>
          In General Relativity, a stationary <strong>black hole</strong> is
          completely characterized by only three independent physical
          properties: mass (M), charge (Q), and angular momentum (J). Our{" "}
          <strong>simulator of black hole</strong> focuses on mass and angular
          momentum (the <strong>Kerr Metric</strong>), as astrophysical black
          holes are generally believed to be uncharged.
        </p>

        <h3>Spaghettification (Tidal Forces)</h3>
        <p>
          Differences in gravity across an object can stretch it along one
          direction and compress it across another. The streaks in the simulated
          disk depict adjacent regions orbiting at different speeds.
        </p>
      </article>

      <h2>Numerical accuracy</h2>
      <p>
        The renderer advances each light ray with a fourth-order
        Runge–Kutta–Nyström method. It estimates the travel time and angular
        deflection over each step. Very narrow images near the shadow can
        disappear when the ray runs out of steps or the image falls below the
        size of a pixel.
      </p>

      <h2>Educational Resource: Black Hole Discovery Timeline</h2>
      <ul>
        <li>
          <strong>1783</strong>: John Michell proposes &quot;Dark Stars&quot;
          with escape velocities exceeding the speed of light.
        </li>
        <li>
          <strong>1915</strong>: Einstein publishes the{" "}
          <strong>General Theory of Relativity</strong>.
        </li>
        <li>
          <strong>1967</strong>: John Wheeler coins the term &quot;Black
          Hole.&quot;
        </li>
        <li>
          <strong>1974</strong>: Stephen Hawking predicts{" "}
          <strong>Hawking Radiation</strong>.
        </li>
        <li>
          <strong>2022</strong>: The Event Horizon Telescope reveals the first
          image of <strong>Sagittarius A*</strong> at the Milky Way&apos;s
          center.
        </li>
      </ul>

      <h2>Advanced Search Topic Clusters</h2>
      <p>
        <strong>black hole</strong>, <strong>black hole simulation</strong>,{" "}
        <strong>simulation of black hole</strong>,
        <strong>black hole simulator</strong>, <strong>event horizon</strong>,{" "}
        <strong>general relativity</strong>,<strong>kerr metric</strong>,{" "}
        <strong>spacetime manifold</strong>, <strong>accretion disk</strong>,
        <strong>gravitational lensing</strong>, <strong>photon ring</strong>,{" "}
        <strong>schwarzschild radius</strong>,
        <strong>astrophysics visualization</strong>,{" "}
        <strong>relativistic optics</strong>,{" "}
        <strong>numerical relativity</strong>,<strong>m87 simulation</strong>,{" "}
        <strong>sgr a* visualization</strong>,{" "}
        <strong>physics simulator</strong>.
      </p>

      <h2>Frequently Asked Questions about Black Holes</h2>
      <div>
        <h3>Can light escape a black hole?</h3>
        <p>
          No, once light crosses the event horizon of a{" "}
          <strong>black hole</strong>, it cannot escape.
        </p>
        <h3>What happens if you fall into a black hole?</h3>
        <p>
          According to theory, you would experience
          &quot;spaghettification&quot; due to extreme tidal forces near the{" "}
          <strong>black hole</strong>.
        </p>
        <h3>Is our Sun a black hole?</h3>
        <p>
          No, the Sun does not have enough mass to become a{" "}
          <strong>black hole</strong> at the end of its life.
        </p>
      </div>
    </section>
  );
}
