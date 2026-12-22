export const DISK_CHUNK = `
  // The worker supplies the normalized fourth root of the Page-Thorne flux.
  // A zero-torque Newtonian profile covers startup and missing WASM.
  float diskTemperature(float r, float inner) {
      if (u_profileReady > 0.5) {
          float t = log(r / inner) / log(100.0 / inner);
          float x = (clamp(t, 0.0, 1.0) * 511.0 + 0.5) / 512.0;
          return textureLod(u_diskLUT, vec2(x, 0.5), 0.0).r;
      }
      float f = clamp(inner / r, 0.0, 1.0);
      return sqrt(sqrt(f*f*f * (1.0 - sqrt(f)) / 0.05665278));
  }

  // Overlapping annuli carry finite-width eddies. Each one orbits with
  // Omega at its own centre. Sampling a continuous Omega(r)*time phase
  // instead would wind a frozen pattern into subpixel rings indefinitely.
  float eddies(vec2 dir, float lr, float ring, float time, float inner, float spin, float width) {
      float centre = inner * exp(0.16*ring);
      float angle = time / (centre*sqrt(centre) + spin) - 2.4*lr;
      vec2 flow = rot(-angle) * dir;
      vec2 seed = vec2(29.0, 53.0) * ring;
      vec3 cloud = textureLod(u_noiseTex,
          (seed + flow*4.0 + vec2(5.0*lr, 37.0))/256.0, 0.0).rgb - 0.5;
      vec2 warp = flow + 0.12*cloud.xy;
      float lane = lr + 0.055*cloud.z;
      vec3 curl = textureLod(u_noiseTex,
          (seed + 10.0*warp + vec2(19.0*lane, 9.0))/256.0, 0.0).rgb - 0.5;
      lane += 0.023*curl.g;
      vec3 stream = textureLod(u_noiseTex,
          (seed + vec2(45.0*lane + 5.5*warp.x, 16.0*warp.y + 1.0*curl.r))/256.0, 0.0).rgb - 0.5;
      float field = 0.43*cloud.x + 0.36*curl.r;
      field += dot(stream.bg,vec2(0.40,0.20))*(1.0-smoothstep(0.008,0.034,width));
      // Attenuate unresolved eddies in strongly foreshortened images.
      field *= 1.0 - 0.7*smoothstep(0.014,0.075,width);
#if !defined(RAY_QUALITY_LOW) && !defined(RAY_QUALITY_OFF)
      vec2 fibre = textureLod(u_noiseTex,
          (seed + vec2(122.0*(lane + 0.014*stream.r) + 16.0*flow.x, 38.0*warp.y + 2.4*stream.g))/256.0, 0.0).rg - 0.5;
      field += dot(fibre,vec2(0.40,0.25))*(1.0-smoothstep(0.003,0.015,width));
#endif
      return field;
  }

  float filaments(vec2 dir, float r, float inner, float spin, float time, float width) {
      float lr = log(r/inner);
      float ring = floor(lr/0.16);
      float w = smoothstep(0.0, 1.0, fract(lr/0.16));
      float a = eddies(dir,lr,ring,time,inner,spin,width);
      float b = eddies(dir,lr,ring+1.0,time,inner,spin,width);
      // Keep fluctuation variance approximately constant across overlaps.
      float field = mix(a,b,w) * inversesqrt(1.0 - 2.0*w*(1.0-w));
      return clamp(exp2(4.35*field - 0.06), 0.18, 3.5);
  }

  // A localized excess in emitted flux. This uses the gas coordinates at
  // each ray crossing, so the same spot can produce several delayed images.
  float spotFlux(vec2 dir, float r, float inner, float outer, float spin, float time) {
      float orbitR = min(1.7*inner, 0.5*(inner+outer));
      float angle = 1.18 - time/(orbitR*sqrt(orbitR) + spin);
      vec2 offset = (r/orbitR)*dir - vec2(cos(angle),sin(angle));
      return 1.0 + 18.0*exp(-0.5*dot(offset,offset)/(0.15*0.15));
  }

  // Clip a step to the emitting layer in (cos theta, inverse radius).
  // Evaluate at the column midpoint so a single long step can cross an
  // arbitrarily thin disk without missing it or counting the full step.
  void sampleDisk(vec4 start, vec4 end, vec4 v0, vec4 v1, float drag, float twist, float h, float isco,
                  float delay, float stepDelay, float mass, float energy, float L, float spin, float order,
                  inout vec3 light, inout float opacity) {
      float height = u_disk_scale_height * inversesqrt(1.0 + u_disk_scale_height*u_disk_scale_height);
      float outer = u_disk_size;
      if (outer <= isco || u_disk_density <= 0.0 || u_disk_temp <= 0.0) return;
      vec2 lo = vec2(-height, 1.0/outer);
      vec2 hi = vec2(height, 1.0/isco);
      if (any(greaterThan(min(start.yw, end.yw), hi)) ||
          any(lessThan(max(start.yw, end.yw), lo))) return;

      vec2 d = end.yw - start.yw;
      vec2 inv = 1.0 / mix(d, vec2(1e-8), lessThan(abs(d), vec2(1e-8)));
      vec2 t0 = (lo - start.yw) * inv;
      vec2 t1 = (hi - start.yw) * inv;
      vec2 enter = min(t0,t1);
      vec2 leave = max(t0,t1);
      float first = max(max(enter.x, enter.y), 0.0);
      float last = min(min(leave.x, leave.y), 1.0);
      if (last <= first) return;
      // A thin photosphere dominates for ordinary incidences. Below a
      // grazing angle integrate the diffuse volume instead, including rays
      // that start inside the disk. Sample the surface at its actual crossing
      // so the pattern cannot jump when a crossing moves between steps.
      float face = d.x < 0.0 ? 1.0 : -1.0;
      float level = 0.65 * height * face;
      float root = (level - start.y) * inv.x;
      float surfaceWeight = smoothstep(1.0, 3.0, abs(d.x) / (h * height * max(isco, 1.0)));
      bool surface = root >= 0.0 && root < 1.0 && abs(d.x) > 1e-8;
      if (!surface && surfaceWeight >= 1.0) return;
      float t = surface ? root : 0.5*(first + last);
      // Cubic Hermite interpolation of angular position and inverse radius.
      vec4 left = h * v0 - (end - start);
      vec4 right = (end - start) - h * v1;
      if (surface) {
          t = clamp(t - t*(1.0-t)*mix(left.y,right.y,t)*inv.x, 0.0, 1.0);
      }
      vec4 samplePoint = mix(start,end,t) + t*(1.0-t)*mix(left,right,t);
      if (samplePoint.w <= lo.y || samplePoint.w >= hi.y) return;
      float r = 1.0 / samplePoint.w;
      float z = samplePoint.y / height;
      float fade = 1.0 - smoothstep(0.42*outer, outer, r);
      float omega = 1.0 / (r * sqrt(r) + spin);

      // Unit photon energy at the observer. E and L are the conserved
      // future-directed momenta. The gas circulates in the +phi direction
      // even for a retrograde hole. g = 1 / [u^t (E - Omega L)].
      float invUt = sqrt(max(0.0, 1.0 - 3.0/r + 2.0*spin/(r*sqrt(r)))) /
                    (1.0 + spin/(r*sqrt(r)));
      float g = invUt / max(0.001, energy);
#ifdef ENABLE_DOPPLER
      g = invUt / max(0.001, energy - omega*L);
#endif
      g = clamp(g, 0.02, 4.0);
      // Integrate d(tau) in the gas frame: dl = Sigma d(lambda_Mino)/g.
      // A compact parabolic vertical profile has unit column integral.
      float column = (last-first) * h * r / (height*g);
      float diffuse = 0.75*column * max(0.0,1.0-z*z);
      vec4 velocity = rayVelocity(start,end,v0,v1,h,t);
      float incidence = clamp(abs(velocity.y)*g/r, 0.0, 1.0);
      float photosphere = surface ? 1.0 / max(0.01, incidence) : 0.0;
      float tau = mix(diffuse, photosphere, surfaceWeight) * u_disk_density * fade;
      float phase = drag + twist*t + (u_mouse.x - 0.5)*2.0*PI;
      float lookback = delay + stepDelay*t + delayEndpoint(r,velocity.w,energy,mass);
      float emissionTime = 3.0*u_time - ((u_diskFlags & 2) == 0 ? lookback : 0.0);
      float footprint = u_zoom / (1.5*min(u_resolution.x,u_resolution.y)*r);
      // Foreshortening stretches a pixel across many radial filaments.
      footprint *= max(1.0, 0.58/max(incidence, 0.10)) + 5.0*smoothstep(2.2, 4.0, order);
      vec2 dir = rot(-phase)*normalize(samplePoint.xz);
      float textureGain = filaments(dir,r,isco,spin,emissionTime,footprint);
      float coverage = 1.0 - exp(-tau * textureGain);
      // Local dissipation fluctuates with the turbulent column. Temperature
      // responds as the fourth root of flux, before the frequency shift.
      float heating = textureGain;
      if ((u_diskFlags & 1) != 0) {
          heating *= spotFlux(dir,r,isco,outer,spin,emissionTime);
      }
      float temperature = diskTemperature(r, isco) * g * sqrt(sqrt(heating));
      float observedK = temperature * u_disk_temp;
      vec3 rgb = blackbody(observedK);
      // Bolometric I_obs = g^4 I_em. Exposure is bounded separately to
      // display both cool optical disks and the high-temperature controls.
      float exposure = clamp(u_disk_temp / 5500.0, 0.4, 1.4);
      float flux = temperature * temperature;
      // Approximate grey-atmosphere limb darkening. Integrated over the
      // outward hemisphere, 2 integral_0^1 mu*(0.5+0.75*mu) dmu = 1.
      float limb = mix(1.0, 0.5 + 0.75*incidence, surfaceWeight*coverage);
      float intensity = flux * flux * u_diskGain * exposure * limb;
      // Limit the peak incident on the sensor without clipping RGB channels.
      intensity /= 1.0 + 0.14*intensity;
#ifdef ENABLE_PHOTON_GLOW
      // Enhance only real higher-order disk images.
      intensity *= 1.0 + 0.5 * smoothstep(3.14, 5.0, order);
#endif
      float weight = (1.0 - opacity) * coverage;
      light += weight * intensity * rgb;
      opacity += weight;
  }

  void sample_relativistic_jets(
      vec3 p, vec3 v, float r, float rh, float dt,
      inout vec3 accumulatedColor, inout float accumulatedAlpha
  ) {
      // Jets align with spin axis (Y-axis)
      float jetVerticalPos = abs(p.y);
      if (jetVerticalPos > rh * 1.8 && jetVerticalPos < 100.0) {
          float jetRadialDist = length(p.xz);
          float jetWidth = 1.0 + jetVerticalPos * 0.15;

          if (jetRadialDist < jetWidth * 2.0) {
              float radialFalloff = exp(-(jetRadialDist * jetRadialDist) / (jetWidth * 0.5));
              float lengthFalloff = exp(-jetVerticalPos * 0.05);

              float flowCombined = p.y * 2.0 - u_time * 8.0;
              vec3 uvJet = vec3(p.x, flowCombined, p.z);
              float noiseVal = noise(uvJet * 0.5) * 0.6 + noise(uvJet * 1.5) * 0.4;

              float jetDensity = radialFalloff * lengthFalloff * max(0.0, noiseVal - 0.2);

              if (jetDensity > 0.001) {
                  float jetVel = 0.92 * sign(p.y);
                  vec3 jetVelVec = vec3(0.0, jetVel, 0.0);

                  float cosThetaJet = dot(normalize(jetVelVec), -v);
                  float betaJet = abs(jetVel);
                  float gammaJet = 1.0 / sqrt(1.0 - betaJet * betaJet);
                  float deltaJet = 1.0 / (gammaJet * (1.0 - betaJet * cosThetaJet));
                  float beamingJet = pow(deltaJet, 3.5);

                  vec3 baseJetColor = vec3(0.4, 0.7, 1.0);
                  vec3 jetEmission = baseJetColor * jetDensity * 0.05 * beamingJet * dt;

                  accumulatedColor += jetEmission * (1.0 - accumulatedAlpha);
                  accumulatedAlpha += (1.0 - accumulatedAlpha) * (1.0 - exp(-jetDensity * 0.05 * dt));
              }
          }
      }
  }
`;
