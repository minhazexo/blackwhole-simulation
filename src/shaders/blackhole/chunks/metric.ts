export const METRIC_CHUNK = `
    // =========================================================================
    // Kerr Metric Functions
    //
    // References:
    //   Bardeen (1973). "Timelike and null geodesics in the Kerr metric"
    //   Bardeen, Press & Teukolsky (1972). "Rotating Black Holes"
    //   Chandrasekhar (1983). "The Mathematical Theory of Black Holes"
    // =========================================================================

    // --- Horizon, ISCO, Photon Sphere ---

    float kerr_horizon(float M, float a) {
        return M + sqrt(max(0.0, M*M - a*a));
    }

    // Exact ISCO (Bardeen, Press, Teukolsky 1972)
    float kerr_isco(float M, float a) {
        float rs = a / M;
        float absS = abs(clamp(rs, -0.9999, 0.9999));

        float z1 = 1.0 + pow(1.0 - absS * absS, 1.0/3.0) * (pow(1.0 + absS, 1.0/3.0) + pow(1.0 - absS, 1.0/3.0));
        float z2 = sqrt(3.0 * absS * absS + z1 * z1);

        float signOfA = sign(a);
        if (signOfA == 0.0) signOfA = 1.0;

        return M * (3.0 + z2 - signOfA * sqrt(max(0.0, (3.0 - z1) * (3.0 + z1 + 2.0 * z2))));
    }


    // Backward null rays in Mino time, with all lengths in M.
    // The four integrated variables are (n.x, n.y, n.z, u), u = 1/r.
    // n is the direction on a unit sphere with the radial part of Kerr's
    // azimuthal drag factored out. This avoids a 1/sin(theta) singularity.
    // ql = Q + Lz^2, K = Q + (Lz - a E)^2.
    struct Orbit {
        float ql;
        float aE2;
        vec3 radial;
    };

    vec4 acceleration(vec4 x, Orbit orbit) {
        float u = x.w;
        float mu = x.y;
        // Half the derivative of the inverse-radius potential. Integrating
        // the second derivative takes rays smoothly through turning points.
        float radial = u * (orbit.radial.x + u * (orbit.radial.y + u * orbit.radial.z));
        vec3 angular = -(orbit.ql + 2.0 * orbit.aE2 * mu * mu) * x.xyz;
        angular.y += orbit.aE2 * mu;
        return vec4(angular, radial);
    }

    // Fourth-order Runge-Kutta-Nystrom for x'' = f(x).
    void advanceRay(inout vec4 x, inout vec4 v, float h, Orbit orbit) {
        float hh = h * h;
        vec4 a0 = acceleration(x, orbit);
        vec4 am = acceleration(x + 0.5*h*v + 0.125*hh*a0, orbit);
        vec4 a1 = acceleration(x + h*v + 0.5*hh*am, orbit);
        x += h*v + (hh/6.0)*(a0 + 2.0*am);
        v += (h/6.0)*(a0 + 4.0*am + a1);
    }

    // Hermite slope inside the step, with derivatives in Mino time.
    vec4 rayVelocity(vec4 x0, vec4 x1, vec4 v0, vec4 v1, float h, float t) {
        return mix(v0,v1,t) + 3.0*t*(1.0-t)*(2.0*(x1-x0)/h - v0-v1);
    }

    // Travel time for a backward ray. Subtract a common r0 + 2m log(r0)
    // from every ray so camera dollies don't fast-forward the entire disk.
    // The observer's energy at infinity can vanish in the ergosphere.
    float initialDelay(float r0, float radialSpeed, float E, float m) {
        if (E <= 0.05) return -r0 - 2.0*m*log(r0);
        return r0*(radialSpeed/E - 1.0);
    }

    // Integrate the steep far-field terms analytically. With u = 1/r,
    // d(-u'/u)/dlambda = E^2/u^2 - m*K*u + a^2*Q*u^2.
    // The second primitive, 2m log(u), absorbs the incoming 1/u term.
    float delayEndpoint(float r, float radialSpeed, float E, float m) {
        if (E <= 0.05) return 0.0;
        return -r*radialSpeed/E - 2.0*m*log(r);
    }

    // d(t_lookback)/dlambda minus the two endpoint derivatives. The
    // shared radial factor also drives the azimuthal frame dragging.
    float delayRate(float u, float mu, float radialSpeed, float E, float m,
                    float a2, float K, float Q, float radialFactor) {
        float rate = E*a2*mu*mu + 2.0*m*radialFactor;
        if (E <= 0.05) return rate + E*(1.0/u + 2.0*m)/u;
        return rate + u*(m*K - a2*Q*u)/E + 2.0*m*(E-radialSpeed)/u;
    }
`;
