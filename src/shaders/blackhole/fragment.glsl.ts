import { COMMON_CHUNK } from "./chunks/common";
import { METRIC_CHUNK } from "./chunks/metric";
import { NOISE_CHUNK } from "./chunks/noise";
import { BLACKBODY_CHUNK } from "./chunks/blackbody";
import { BACKGROUND_CHUNK } from "./chunks/background";
import { DISK_CHUNK } from "./chunks/disk";

export const fragmentShaderSource = `#version 300 es
${COMMON_CHUNK}

${METRIC_CHUNK}

${NOISE_CHUNK}

${BLACKBODY_CHUNK}

${BACKGROUND_CHUNK}

${DISK_CHUNK}

// === MAIN SHADER ===
void main() {
    float minRes = min(u_resolution.x, u_resolution.y);
    vec2 uv = (gl_FragCoord.xy + u_jitter - 0.5 * u_resolution.xy) / minRes;

    if (u_debug > 0.5) {
        fragColor = vec4(uv.x + 0.5, uv.y + 0.5, 0.0, 1.0);
        return;
    }

    // Boyer-Lindquist observer at r = 2 * distance, in units of M.
    // A local orthonormal frame (ZAMO) defines the pinhole camera.
    uv = rollUV(uv, u_roll);
    vec3 screen = normalize(vec3(uv, 1.5));
    float theta = clamp(u_mouse.y * PI, 0.0001, PI - 0.0001);
    float st = sin(theta), ct = cos(theta);
    float spin = clamp(u_spin, -0.9999, 0.9999);
    float isco = kerr_isco(1.0, spin);
    float mass = 0.0;
#if defined(ENABLE_LENSING) && !defined(RAY_QUALITY_OFF)
    mass = clamp(u_lensing_strength, 0.0, 2.0);
#endif
    float a = mass * spin;
    float a2 = a*a;
    float rh = max(kerr_horizon(1.0, spin), kerr_horizon(mass, a));
    float r0 = max(u_zoom, 1.01*rh);
    float rr = r0*r0;
    float sigma = rr + a2*ct*ct;
    float delta = rr - 2.0*mass*r0 + a2;
    float area = (rr+a2)*(rr+a2) - a2*delta*st*st;
    float lapse = sqrt(sigma*delta / area);
    float omega = 2.0*mass*a*r0 / area;
    float axial = screen.x * sqrt(area/sigma);
    float L = axial*st;
    float energy = lapse + omega*L;
    float pTheta = screen.y*sqrt(sigma);
    float ae = a * energy;
    float Q = pTheta*pTheta + ct*ct*(axial*axial - ae*ae);
    float K = Q + (L-ae)*(L-ae);
    float ql = Q + L*L;
    Orbit orbit = Orbit(ql, ae*ae, vec3(ae*ae-ql, 3.0*mass*K, -2.0*a2*Q));
    vec4 x = vec4(0.0, ct, -st, 1.0/r0);
    vec4 v = vec4(axial, st*pTheta, ct*pTheta, screen.z*sqrt(sigma*delta)/rr);

    // Limit the angle traversed per step. The inverse-radius orbit needs
    // no fixed world-space cutoff even when the camera is at 1000 M.
    float speed = sqrt(axial*axial + pTheta*pTheta + 4.0);
    int budget = max(1, u_maxRaySteps);
#ifdef RAY_QUALITY_OFF
    // Straight-ray overview keeps disk geometry and feature toggles.
    budget = 16;
#endif
    // Near-extremal prograde rays linger near the unstable orbit.
    float span = 12.0 + 4.0 * smoothstep(0.88, 0.99, abs(spin));
    float stepAngle = clamp(span/float(budget), 0.055, 0.36);
    float h = stepAngle / speed;
    vec3 accumulatedColor = vec3(0.0);
    float accumulatedAlpha = 0.0;
    bool escaped = false;
    float drag = 0.0;
    float maxU = x.w;
#ifdef ENABLE_DISK
    float delay = initialDelay(r0, v.w, energy, mass);
#endif

    for (int i = 0; i < 256; i++) {
        if (i >= budget) break;
        vec4 prev = x;
        vec4 oldV = v;
        advanceRay(x, v, h, orbit);
        float fraction = 1.0;
        if (x.w <= 0.0) {
            // Interpolate to infinity (u=0), never sample the sky from a
            // ray that simply consumed its budget near a critical orbit.
            fraction = prev.w / max(1e-8, prev.w - x.w);
            escaped = true;
        } else if (x.w >= 1.0/rh) {
            fraction = (1.0/rh - prev.w) / max(1e-8, x.w - prev.w);
        }
        vec4 point = mix(prev, x, fraction);
        float duration = h*fraction;
        vec4 mid = 0.5*(prev + x) + 0.125*h*(oldV-v);
        // On the final step a ray can pass infinity before the midpoint.
        // Evaluate the rates inside the physical part of the segment.
        float midU = fraction < 1.0 ? 0.5*(prev.w+point.w) : mid.w;
        float radialFactor = (2.0*mass*energy - a*L*midU) /
                             max(0.0001, 1.0 - 2.0*mass*midU + a2*midU*midU);
        float twist = h*a*midU*radialFactor;
        maxU = max(maxU, point.w);
#ifdef ENABLE_DISK
        float midSpeed = rayVelocity(prev,x,oldV,v,h,0.5).w;
        float stepDelay = h*delayRate(midU,mid.y,midSpeed,energy,mass,a2,K,Q,radialFactor);
        sampleDisk(prev, x, oldV, v, drag, twist, h, isco, delay, stepDelay, mass,
                   energy, L, spin, float(i)*stepAngle, accumulatedColor, accumulatedAlpha);
        delay += stepDelay;
#endif
#ifdef ENABLE_JETS
        if (midU > 0.01) {
            vec3 jetP = normalize(prev.xyz + point.xyz)/midU;
            vec3 tangent = normalize(oldV.xyz - prev.xyz * (oldV.w / midU));
            sample_relativistic_jets(jetP, tangent, 1.0/midU, rh, duration/(midU*midU),
                                     accumulatedColor, accumulatedAlpha);
        }
#endif
        drag += twist*fraction;
        if (escaped || x.w >= 1.0/rh || accumulatedAlpha > 0.997) {
            x = point;
            break;
        }
    }

#ifdef ENABLE_REDSHIFT
    // Diagnostic of the deepest static equatorial potential along this ray.
    float val = sqrt(max(0.0, 1.0 - 2.0*maxU));
    vec3 heatmap = mix(vec3(0.0), vec3(1,0,0), smoothstep(0.0, 0.3, val));
    heatmap = mix(heatmap, vec3(1,1,0), smoothstep(0.3, 0.7, val));
    heatmap = mix(heatmap, vec3(0,0,1), smoothstep(0.7, 1.0, val));
    fragColor = vec4(heatmap, 1.0);
    return;
#endif

    vec3 finalColor = accumulatedColor;
#ifdef ENABLE_STARS
    vec3 sky = normalize(x.xyz);
    sky.xz *= rot(drag + (u_mouse.x - 0.5)*2.0*PI);
    vec3 background = starfield(sky) * skyGain(energy);
    if (escaped) finalColor += background * (1.0 - accumulatedAlpha);
#elif !defined(ENABLE_DISK)
    // A neutral backlight keeps the capture silhouette legible in the
    // maximum-performance preset, where every light source is disabled.
    if (escaped) finalColor += vec3(0.014, 0.018, 0.025);
#endif

#ifdef ENABLE_SHADOW_GUIDE
    // Project this ray's constants into the Bardeen impact plane in M.
    vec2 impact = u_mass * vec2(-axial, pTheta) / max(1e-6, energy);
    int count = int(u_shadowCount);
    float dist = 1e10;
    for (int j=0; j<64; ++j) {
        if (j>=count) break;
        vec2 start = u_shadowCurve[j];
        vec2 edge = u_shadowCurve[(j+1) % count] - start;
        vec2 offset = impact - start;
        float t = clamp(dot(offset,edge) / max(dot(edge,edge),1e-10), 0.0, 1.0);
        dist = min(dist,length(offset-t*edge));
    }
    float width = max(0.035, r0/minRes)*u_mass;
    finalColor = mix(finalColor, vec3(0.0,1.0,0.0), 1.0-smoothstep(0.3*width,width,dist));
#endif

    // Tone Mapping & Gamma
#ifndef ENABLE_LINEAR_OUTPUT
    finalColor = aces_tone_mapping(finalColor);
    finalColor = pow(max(finalColor, 0.0), vec3(0.4545));
#endif

    fragColor = vec4(finalColor, 1.0);
}
`;
