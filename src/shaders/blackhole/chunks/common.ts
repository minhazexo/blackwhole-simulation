export const COMMON_CHUNK = `
  precision highp float;
  
  // Fragment output (WebGL2)
  out vec4 fragColor;
  
  // === UNIFORMS ===
  uniform vec2 u_resolution;
  uniform vec2 u_jitter;
  uniform float u_time;
  uniform float u_mass;
  uniform float u_spin;
  uniform int u_diskFlags;
  uniform float u_disk_density;
  uniform float u_disk_temp;
  uniform vec2 u_mouse;
  uniform float u_zoom;
  uniform float u_lensing_strength;
  uniform float u_star_density;
  uniform float u_disk_size;
  uniform float u_disk_scale_height;
  uniform int u_maxRaySteps;
  uniform sampler2D u_noiseTex;
  uniform sampler2D u_diskLUT;
  uniform float u_profileReady;
  uniform sampler2D u_milkywayTex; // Equirectangular Milky Way plate
  uniform float u_milkywayGain;    // Plate exposure (linear)
  uniform float u_roll;            // Camera roll about the view axis (radians)
  uniform float u_diskGain;        // Accretion-disk emission exposure
  uniform float u_debug; // Debug mode toggle

  uniform vec2 u_shadowCurve[64]; // Analytic Critical Curve (64 points)
  uniform float u_shadowCount;    // Actual number of valid points in the curve

  
  // === CONSTANTS ===
#define PI 3.14159265359
  // === HELPER FUNCTIONS ===
  mat2 rot(float a) {
    float s = sin(a), c = cos(a);
    return mat2(c, -s, s, c);
  }

  vec2 rollUV(vec2 uv, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    // Camera roll of +angle appears as a counter-clockwise turn of the
    // rendered scene, so the sampled ray coordinates turn the other way.
    return vec2(c * uv.x + s * uv.y, -s * uv.x + c * uv.y);
  }

  // ACES Tone Mapping (Narkowicz 2014)
  vec3 aces_tone_mapping(vec3 color) {
    float A = 2.51;
    float B = 0.03;
    float C = 2.43;
    float D = 0.59;
    float E = 0.14;
    return clamp((color * (A * color + B)) / (color * (C * color + D) + E), 0.0, 1.0);
  }


`;
