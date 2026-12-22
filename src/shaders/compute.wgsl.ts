const computeShader = `
// The same separated Kerr equations as blackhole/chunks/metric.ts.
// The experimental compute path uses a simpler procedural sky and disk.
struct Disk {
    temperature: f32, density: f32, gain: f32, outer: f32,
    height: f32, lensing: f32, doppler: f32, stars: f32,
    profile: array<f32, 512>,
}
@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(0) @binding(1) var<uniform> physics: PhysicsParams;
@group(0) @binding(2) var<storage, read> disk: Disk;
@group(0) @binding(3) var output: texture_storage_2d<rgba16float, write>;

override MAX_STEPS: i32 = 128;
const PI = 3.14159265;

fn isco(s: f32) -> f32 {
    let e = 1.0 / 3.0;
    let z1 = 1.0 + pow(1.0-s*s, e)*(pow(1.0+s,e)+pow(1.0-s,e));
    let z2 = sqrt(3.0*s*s + z1*z1);
    return 3.0 + z2 - sign(s)*sqrt(max(0.0, (3.0-z1)*(3.0+z1+2.0*z2)));
}

fn temperature(r: f32, inner: f32) -> f32 {
    if (disk.profile[0] < 0.0) {
        let f = inner/r;
        return sqrt(sqrt(f*f*f*(1.0-sqrt(f))/0.05665278));
    }
    let t = clamp(log(r/inner)/log(100.0/inner), 0.0, 1.0)*511.0;
    let i = min(510u, u32(t));
    return mix(disk.profile[i], disk.profile[i+1], t-f32(i));
}

// Same Planckian chromaticities as the WebGL shader, in linear sRGB.
fn blackbody(k: f32) -> vec3f {
    let t = clamp(k,1000.0,40000.0)*0.001;
    let u = (0.860117757 + t*(0.154118254 + 0.128641212*t)) /
            (1.0 + t*(0.842420235 + 0.708145163*t));
    let v = (0.317398726 + t*(0.0422806245 + 0.0420481691*t)) /
            (1.0 + t*(-0.0289741816 + 0.161456053*t));
    let x = 1.5*u/v;
    let z = (2.0 - 0.5*u)/v - 5.0;
    let rgb = vec3f(3.2406*x - 1.5372 - 0.4986*z,
                   -0.9689*x + 1.8758 + 0.0415*z,
                    0.0557*x - 0.2040 + 1.0570*z);
    return max(rgb,vec3f(0))/max(max(rgb.r,rgb.g),rgb.b);
}

// Remove the far-field radial primitives before quadrature, as in metric.ts.
fn initialDelay(r0:f32, speed:f32, E:f32, m:f32) -> f32 {
    if (E<=0.05) { return -r0-2.0*m*log(r0); }
    return r0*(speed/E-1.0);
}
fn delayEndpoint(r:f32, speed:f32, E:f32, m:f32) -> f32 {
    if (E<=0.05) { return 0.0; }
    return -r*speed/E-2.0*m*log(r);
}
fn delayRate(u:f32, mu:f32, speed:f32, E:f32, m:f32, a2:f32,
             K:f32, Q:f32, radialFactor:f32) -> f32 {
    let rate = E*a2*mu*mu + 2.0*m*radialFactor;
    if (E<=0.05) { return rate + E*(1.0/u + 2.0*m)/u; }
    return rate + u*(m*K-a2*Q*u)/E + 2.0*m*(E-speed)/u;
}

struct Orbit { ql: f32, ae2: f32, radial: vec3f }

fn acceleration(p: vec4f, orbit: Orbit) -> vec4f {
    let u = p.w;
    let c = orbit.radial;
    let radial = u * (c.x + u*(c.y + u*c.z));
    let angular = -(orbit.ql + 2.0*orbit.ae2*p.y*p.y)*p.xyz;
    return vec4f(angular + vec3f(0.0, orbit.ae2*p.y, 0.0), radial);
}

fn hash(p: vec3f) -> f32 {
    var h = fract(p * vec3f(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yxz + 33.33);
    return fract((h.x + h.y) * h.z);
}

fn streak(p: vec3f) -> f32 {
    let i = floor(p);
    let t = smoothstep(vec3f(0), vec3f(1), fract(p));
    let dx = vec3f(1,0,0);
    let dy = vec3f(0,1,0);
    let dz = vec3f(0,0,1);
    return mix(mix(mix(hash(i), hash(i+dx), t.x),
                   mix(hash(i+dy), hash(i+dy+dx), t.x),t.y),
               mix(mix(hash(i+dz), hash(i+dz+dx), t.x),
                   mix(hash(i+dz+dy), hash(i+dz+dy+dx), t.x),t.y),t.z);
}

// Overlap locally orbiting bands to bound shear at long elapsed times.
fn eddies(ring:f32, lr:f32, phase:f32, time:f32, inner:f32, spin:f32) -> f32 {
    let centre = inner*exp(0.16*ring);
    let angle = phase + time/(centre*sqrt(centre)+spin) - 2.4*lr;
    let flow = vec2f(cos(angle),sin(angle));
    let seed = ring*vec3f(29,53,17);
    let broad = streak(seed+vec3f(12.0*lr,flow*4.0))-0.5;
    let fine = streak(seed+vec3f(45.0*(lr+0.045*broad),flow*14.0))-0.5;
    return 0.64*broad+0.46*fine;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (any(id.xy >= vec2u(physics.resolution))) { return; }
    let jitter = vec2f(f32(physics.frame_index % 2u), f32(physics.frame_index/2u % 2u))*0.5 - 0.25;
    let ndc = (vec2f(id.xy)+0.5+jitter)*2.0/physics.resolution - 1.0;
    let view = camera.inv_proj * vec4f(ndc.x, -ndc.y, 1.0, 1.0);
    let dir = normalize((camera.inv_view * vec4f(view.xyz,0.0)).xyz);
    let eye = normalize(camera.position);
    let st = max(1e-6,length(eye.xz));
    let right = vec3f(eye.z,0.0,-eye.x)/st;
    let screen = vec3f(dot(dir,right),dot(dir,cross(eye,right)),-dot(dir,eye));
    let spin = physics.spin;
    let inner = isco(spin);
    let m = clamp(disk.lensing,0.0,2.0);
    let a = spin*m;
    let a2 = a*a;
    let rh = max(m,1.0)*(1.0+sqrt(max(0.0,1.0-spin*spin)));
    let r0 = max(length(camera.position),1.01*rh);
    let rr = r0*r0;
    let sigma = rr+a2*eye.y*eye.y;
    let delta = rr-2.0*m*r0+a2;
    let area = (rr+a2)*(rr+a2) - a2*delta*st*st;
    let axial = screen.x*sqrt(area/sigma);
    let L = axial*st;
    let E = sqrt(sigma*delta/area) + 2.0*m*a*r0*L/area;
    let ae = a*E;
    let pt = screen.y*sqrt(sigma);
    let Q = pt*pt + eye.y*eye.y*(axial*axial-ae*ae);
    let K = Q + (L-ae)*(L-ae);
    let ql = Q+L*L;
    let orbit = Orbit(ql,ae*ae,vec3f(ae*ae-ql,3.0*m*K,-2.0*a2*Q));
    var x = vec4f(0.0,eye.y,-st,1.0/r0);
    var v = vec4f(axial, st*pt, eye.y*pt,screen.z*sqrt(sigma*delta)/rr);
    let steps = max(16,MAX_STEPS);
    let span = 12.0 + 4.0*smoothstep(0.88,0.99,abs(spin));
    let h = clamp(span/f32(steps),0.055,0.36)/sqrt(axial*axial+pt*pt+4.0);
    let yaw = atan2(eye.x,eye.z);
    var drag = 0.0;
    var delay = initialDelay(r0,v.w,E,m);
    var light = vec3f(0.0);
    var transmission = 1.0;

    for (var i=0; i<steps; i++) {
        let prev = x;
        let startV = v;
        let a0 = acceleration(x,orbit);
        let am = acceleration(x + 0.5*h*v + 0.125*h*h*a0,orbit);
        let a1 = acceleration(x + h*v + 0.5*h*h*am,orbit);
        x += h*v + h*h*(a0 + 2.0*am)/6.0;
        v += h*(a0 + 4.0*am + a1)/6.0;
        let mid = 0.5*(prev+x) + 0.125*h*(startV-v);
        let clippedU = clamp(x.w,0.0,1.0/rh);
        let u = select(mid.w,0.5*(prev.w+clippedU),clippedU!=x.w);
        let factor = (2.0*m*E-a*L*u)/max(0.0001,1.0-2.0*m*u+a2*u*u);
        let twist = h*a*u*factor;
        let bend = 2.0*(x-prev)/h - startV - v;
        let midSpeed = 0.5*(startV.w+v.w) + 0.75*bend.w;
        let stepDelay = h*delayRate(u,mid.y,midSpeed,E,m,a2,K,Q,factor);

        // Integrate through the clipped thickness of the emitting layer.
        let height = max(0.0001,disk.height*inverseSqrt(1.0+disk.height*disk.height));
        if (disk.density>0.0 && disk.outer>inner && min(prev.y,x.y)<=height && max(prev.y,x.y)>=-height) {
            let diff = x.yw-prev.yw;
            let inv = 1.0/select(diff,vec2f(1e-8),abs(diff)<vec2f(1e-8));
            let t0 = (vec2f(-height,1.0/disk.outer)-prev.yw)*inv;
            let t1 = (vec2f(height,1.0/inner)-prev.yw)*inv;
            let lo = min(t0,t1);
            let hi = max(t0,t1);
            let first = max(0.0,max(lo.x,lo.y));
            let last = min(1.0,min(hi.x,hi.y));
            if (last>first) {
                let t = (first+last)*0.5;
                let hit = mix(prev,x,t) + t*(1.0-t)*mix(h*startV-(x-prev),x-prev-h*v,t);
                let r = 1.0/max(hit.w,0.00001);
                if (r>inner && r<disk.outer) {
                    let r32 = r*sqrt(r);
                    let omega = 1.0/(r32+spin);
                    let invUt = sqrt(max(0.0,1.0-3.0/r+2.0*spin/r32))/(1.0+spin/r32);
                    let g = clamp(invUt/max(0.001,E-disk.doppler*omega*L),0.02,4.0);
                    let velocity = mix(startV,v,t) + 3.0*t*(1.0-t)*bend;
                    let phase = atan2(hit.z,hit.x) + yaw + drag + t*twist;
                    let lookback = delay + t*stepDelay + delayEndpoint(r,velocity.w,E,m);
                    let emission = 3.0*physics.time - select(lookback,0.0,(physics.disk_flags & 2u)!=0u);
                    let lr = log(r/inner);
                    let ring = floor(lr/0.16);
                    let w = smoothstep(0.0,1.0,fract(lr/0.16));
                    let a0field = eddies(ring,lr,phase,emission,inner,spin);
                    let a1field = eddies(ring+1.0,lr,phase,emission,inner,spin);
                    let field = mix(a0field,a1field,w)*inverseSqrt(1.0-2.0*w*(1.0-w));
                    let grain = clamp(exp2(4.35*field-0.06),0.18,3.5);
                    let tau = disk.density*(last-first)*h*r/(2.0*height*g)*grain;
                    let coverage = 1.0 - exp(-tau*(1.0-smoothstep(disk.outer*0.42,disk.outer,r)));
                    var heating = grain;
                    if ((physics.disk_flags & 1u)!=0u) {
                        let orbitR = min(1.7*inner,0.5*(inner+disk.outer));
                        let angle = 1.18-emission/(orbitR*sqrt(orbitR)+spin);
                        let offset = (r/orbitR)*vec2f(cos(phase),sin(phase))-vec2f(cos(angle),sin(angle));
                        heating *= 1.0+18.0*exp(-0.5*dot(offset,offset)/(0.15*0.15));
                    }
                    let temp = temperature(r,inner)*g*sqrt(sqrt(heating));
                    let exposure = clamp(disk.temperature/5500.0,0.4,1.4);
                    let incidence = clamp(abs(velocity.y)*g/r,0.0,1.0);
                    let surface = smoothstep(1.0,3.0,abs(diff.x)/(h*height*inner));
                    let limb = mix(1.0,0.5+0.75*incidence,surface*coverage);
                    let flux = temp*temp*temp*temp*disk.gain*limb*exposure;
                    light += transmission*coverage*(flux/(1.0+0.14*flux))*blackbody(temp*disk.temperature);
                    transmission *= 1.0-coverage;
                }
            }
        }
        delay += stepDelay;
        if (x.w<=0.0) {
            let fraction = prev.w/(prev.w-x.w);
            drag += twist*fraction;
            let n = normalize(mix(prev.xyz,x.xyz,fraction));
            let az = atan2(n.z,n.x)+yaw+drag;
            let sky = vec3f(length(n.xz)*vec2f(cos(az),sin(az)),n.y);
            let star = hash(floor(sky*310.0));
            if (star > 1.0 - disk.stars*0.012) {
                let skyShift = 1.0/max(0.25,E);
                light += vec3f(0.07,0.08,0.10)*transmission*pow(skyShift,4.0);
            }
            break;
        }
        drag += twist;
        if (x.w>=1.0/rh || transmission<0.003) { break; }
    }
    textureStore(output, vec2i(id.xy), vec4f(light,1.0));
}
`;
export default computeShader;
