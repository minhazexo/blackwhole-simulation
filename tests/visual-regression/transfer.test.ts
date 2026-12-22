import { chromium } from "@playwright/test";
import { expect, it } from "vitest";
import { METRIC_CHUNK } from "@/shaders/blackhole/chunks/metric";
import { BLACKBODY_CHUNK } from "@/shaders/blackhole/chunks/blackbody";
import { BACKGROUND_CHUNK } from "@/shaders/blackhole/chunks/background";
import { NOISE_CHUNK } from "@/shaders/blackhole/chunks/noise";
import { COMMON_CHUNK } from "@/shaders/blackhole/chunks/common";

// Run production GLSL with analytic paths, independent of disk noise,
// exposure, bloom and the tone-mapped image.
const probe = `#version 300 es
${COMMON_CHUNK}
${METRIC_CHUNK}
${NOISE_CHUNK}
${BACKGROUND_CHUNK}
${BLACKBODY_CHUNK}

float radialDelay() {
    float r0 = 1000.0, r = 6.0;
    float h = (1.0/r - 1.0/r0)/64.0;
    float lag = initialDelay(r0,1.0,1.0,1.0);
    for(int j=0; j<64; ++j) {
        float u = 1.0/r0 + (float(j)+0.5)*h;
        lag += h*delayRate(u,0.0,1.0,1.0,1.0,0.0,0.0,0.0,2.0/(1.0-2.0*u));
    }
    return lag + delayEndpoint(r,1.0,1.0,1.0);
}

float orbitPeriod(float a) {
    float r = 2.0*(1.0+cos((2.0/3.0)*acos(-a)));
    float u = 1.0/r;
    float b = a+r*sqrt(r);
    float factor = (2.0-a*b*u)/(1.0-2.0*u+a*a*u*u);
    float rate = delayRate(u,0.0,0.0,1.0,1.0,a*a,(b-a)*(b-a),0.0,factor);
    return 2.0*PI*rate/(b + a*u*factor);
}

void main() {
    // Flat ray with impact parameter 6 M and a turning point between
    // an observer at 1000 M and an outgoing crossing at 10 M.
    float flatLag = initialDelay(1000.0,sqrt(1.0-0.006*0.006),1.0,0.0)
               + delayEndpoint(10.0,-0.8,1.0,0.0);
    int i = int(gl_FragCoord.x);
    if (i==0) fragColor = vec4(radialDelay(),flatLag,skyGain(0.8),skyGain(1.0));
    else if(i==1) fragColor = vec4(orbitPeriod(-0.99),orbitPeriod(0.0),orbitPeriod(0.8),orbitPeriod(0.99));
    else {
        float t = i==2 ? 3000.0 : i==3 ? 5000.0 : i==4 ? 6500.0 : 10000.0;
        fragColor = vec4(blackbody(t),1.0);
    }
}
`;

it("matches flight times, orbital periods, sky shift and Planckian colors on WebGL", async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SHADER_CHECK_CHROMIUM,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  try {
    const page = await browser.newPage();
    const pixels = await page.evaluate((fragment) => {
      const gl = document.createElement("canvas").getContext("webgl2");
      if (!gl?.getExtension("EXT_color_buffer_float"))
        throw new Error("Float readback unavailable");
      const program = gl.createProgram();
      if (!program) throw new Error("Could not create test program");
      const vertex = `#version 300 es
        void main(){
          gl_Position=vec4(gl_VertexID==1?3.0:-1.0,gl_VertexID==2?3.0:-1.0,0.0,1.0);
        }`;
      for (const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const) {
        const shader = gl.createShader(type);
        if (!shader) throw new Error("Shader allocation failed");
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error(
            gl.getShaderInfoLog(shader) ?? "Shader compilation failed",
          );
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(program) ?? "Shader link failed");
      gl.useProgram(program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
      const target = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, target);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA32F, 6, 1);
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.RENDERBUFFER,
        target,
      );
      gl.viewport(0, 0, 6, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const data = new Float32Array(24);
      gl.readPixels(0, 0, 6, 1, gl.RGBA, gl.FLOAT, data);
      if (gl.getError() !== gl.NO_ERROR)
        throw new Error("Float readback failed");
      return Array.from(data);
    }, probe);
    // Add back the common camera offset for an absolute time comparison.
    expect(Number(pixels[0]) + 1000 + 2 * Math.log(1000)).toBeCloseTo(
      994 + 2 * Math.log(998 / 4),
      3,
    );
    expect(Number(pixels[1]) + 1000).toBeCloseTo(
      Math.sqrt(1000 ** 2 - 36) + 8,
      3,
    );
    expect(pixels[2]).toBeCloseTo((1 / 0.8) ** 4, 4);
    expect(pixels[3]).toBeCloseTo(1, 5);
    for (const [i, spin] of [-0.99, 0, 0.8, 0.99].entries()) {
      const r = 2 * (1 + Math.cos((2 / 3) * Math.acos(-spin)));
      expect(pixels[4 + i]).toBeCloseTo(2 * Math.PI * (spin + r ** 1.5), 2);
    }
    // CIE 1931 2-degree Planckian locus at 3000, 5000, 6500, 10000 K.
    const locus = [
      [0.4366, 0.4042],
      [0.3451, 0.3516],
      [0.3135, 0.3237],
      [0.2806, 0.2883],
    ] as const;
    for (const [i, [x, y]] of locus.entries()) {
      const j = 8 + 4 * i;
      const r = Number(pixels[j]),
        g = Number(pixels[j + 1]),
        b = Number(pixels[j + 2]);
      const X = 0.4124 * r + 0.3576 * g + 0.1805 * b;
      const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const Z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
      expect(Math.abs(X / (X + Y + Z) - x)).toBeLessThan(0.002);
      expect(Math.abs(Y / (X + Y + Z) - y)).toBeLessThan(0.002);
    }
  } finally {
    await browser.close();
  }
});
