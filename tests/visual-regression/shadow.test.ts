import { REFERENCE_SHOT } from "@/config/reference-shot.config";
import { chromium } from "@playwright/test";
import { expect, it } from "vitest";
import { fragmentShaderSource } from "@/shaders/blackhole/fragment.glsl";
import { vertexShaderSource } from "@/shaders/blackhole/vertex.glsl";

const size = 1025;
const distance = 52;

// Equatorial Kerr photon orbits in M. Project the conserved impact
// parameter into the finite-distance camera's locally nonrotating frame.
function expectedEdge(a: number, side: number) {
  const r = 2 * (1 + Math.cos((2 / 3) * Math.acos(-side * a)));
  const impact = a + side * r ** 1.5;
  const d = distance;
  const delta = d * d - 2 * d + a * a;
  const area = (d * d + a * a) ** 2 - delta * a * a;
  const lapse = d * Math.sqrt(delta / area);
  const omega = (2 * a * d) / area;
  const sin = (impact * lapse * d) / (Math.sqrt(area) * (1 - omega * impact));
  return (size * 1.5 * sin) / Math.sqrt(1 - sin * sin);
}

it("resolves signed Kerr shadow edges, disk absorption and Doppler colors", async () => {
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
    const result = await page.evaluate(
      ({ vertex, fragment, size, distance, disk }) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const gl = canvas.getContext("webgl2", { antialias: false });
        if (!gl) throw new Error("WebGL2 unavailable");
        const program = gl.createProgram();
        if (!program) throw new Error("Could not allocate a WebGL program");
        for (const [type, src] of [
          [gl.VERTEX_SHADER, vertex],
          [gl.FRAGMENT_SHADER, fragment],
        ] as const) {
          const shader = gl.createShader(type);
          if (!shader) throw new Error("Could not allocate a shader");
          gl.shaderSource(shader, src);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(
              gl.getShaderInfoLog(shader) ?? "Shader compile error",
            );
          }
          gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program) ?? "Shader link error");
        }
        gl.useProgram(program);
        const attr = gl.getAttribLocation(program, "position");
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 3, -1, -1, 3]),
          gl.STATIC_DRAW,
        );
        gl.enableVertexAttribArray(attr);
        gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);

        // With only a uniform white sky, black pixels indicate capture.
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([255, 255, 255, 255]),
        );
        const loc = (name: string) => gl.getUniformLocation(program, name);
        gl.uniform2f(loc("u_resolution"), size, size);
        gl.uniform2f(loc("u_mouse"), 0.5, 0.5);
        gl.uniform1f(loc("u_zoom"), distance);
        gl.uniform1f(loc("u_lensing_strength"), 1);
        gl.uniform1f(loc("u_milkywayGain"), 1);
        const center = Math.floor(size / 2);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, center, size, 1);
        const row = new Uint8Array(size * 4);
        const edges = [];
        for (const steps of [64, 128]) {
          gl.uniform1i(loc("u_maxRaySteps"), steps);
          for (const a of [-0.99, -0.8, 0, 0.8, 0.99]) {
            gl.uniform1f(loc("u_spin"), a);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.readPixels(0, center, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
            if (gl.getError() !== gl.NO_ERROR)
              throw new Error("WebGL draw failed");
            const red = row.filter((_, i) => i % 4 === 0);
            const left = red.indexOf(0);
            const right = red.lastIndexOf(0);
            if (
              left < 1 ||
              right >= size - 1 ||
              red.slice(left, right + 1).some(Boolean)
            ) {
              throw new Error("Expected a single resolved silhouette");
            }
            edges.push({
              steps,
              a,
              left: left - center - 0.5,
              right: right - center + 0.5,
            });
          }
        }
        // Use a uniform noise field and a known temperature profile to
        // isolate transfer from procedural disk structure and sky exposure.
        gl.uniform1f(loc("u_milkywayGain"), 0);
        gl.uniform1f(loc("u_spin"), 0);
        gl.uniform2f(loc("u_mouse"), 0.5, 0.42);
        gl.uniform1f(loc("u_disk_density"), disk.density);
        gl.uniform1f(loc("u_disk_size"), disk.size);
        gl.uniform1f(loc("u_disk_scale_height"), disk.scaleHeight);
        gl.uniform1f(loc("u_diskGain"), disk.gain);
        gl.uniform1f(loc("u_profileReady"), 1);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([128, 128, 128, 255]),
        );
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.uniform1i(loc("u_diskLUT"), 1);
        function diskRow(temp: number, profile: number) {
          if (!gl) throw new Error("Lost context");
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.R16F,
            512,
            1,
            0,
            gl.RED,
            gl.FLOAT,
            new Float32Array(512).fill(profile),
          );
          gl.uniform1f(loc("u_disk_temp"), temp);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.readPixels(0, center, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
          if (gl.getError() !== gl.NO_ERROR)
            throw new Error("Disk draw failed");
          let left = 0,
            right = 0,
            blue = 0,
            red = 0;
          for (let x = 0; x < size; x++) {
            const r = row[4 * x] ?? 0;
            const g = row[4 * x + 1] ?? 0;
            const b = row[4 * x + 2] ?? 0;
            if (x < center) left += r + g + b;
            else if (x > center) right += r + g + b;
            red += r;
            blue += b;
          }
          return { left, right, blue, red };
        }
        const cool = diskRow(disk.temperatureK, 0.7);
        const hot = diskRow(12000, 0.7);
        const dark = diskRow(12000, 0);
        gl.uniform1f(loc("u_milkywayGain"), 1);
        const absorbed = diskRow(12000, 0);
        gl.uniform1f(loc("u_disk_density"), 0);
        const sky = diskRow(12000, 0);
        // A constant noise field isolates a single moving emitter. Only the
        // emission times vary between the delayed and simultaneous views.
        const n = 193;
        gl.viewport(0, 0, n, n);
        gl.scissor(0, 0, n, n);
        gl.uniform2f(loc("u_resolution"), n, n);
        gl.uniform1f(loc("u_milkywayGain"), 0);
        gl.uniform1f(loc("u_disk_density"), disk.density);
        gl.uniform1f(loc("u_spin"), 0.8);
        gl.uniform2f(loc("u_mouse"), 0.375, 0.45);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          512,
          1,
          gl.RED,
          gl.FLOAT,
          new Float32Array(512).fill(0.65),
        );
        const drawSpot = (flags: number) => {
          gl.uniform1i(loc("u_diskFlags"), flags);
          gl.uniform1f(loc("u_disk_temp"), disk.temperatureK);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          const frame = new Uint8Array(n * n * 4);
          gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, frame);
          if (gl.getError() !== gl.NO_ERROR)
            throw new Error("Hot spot draw failed");
          return frame;
        };
        const base = drawSpot(0);
        const delayed = drawSpot(1);
        const instant = drawSpot(3);
        const tracer = { brightened: 0, changed: 0 };
        for (let i = 0; i < base.length; i += 4) {
          const a = delayed[i] ?? 0;
          if (a > (base[i] ?? 0) + 20) tracer.brightened++;
          if (Math.abs(a - (instant[i] ?? 0)) > 20) tracer.changed++;
        }
        return { rows: edges, cool, hot, dark, absorbed, sky, tracer };
      },
      {
        vertex: vertexShaderSource,
        fragment: fragmentShaderSource.replace(
          "#version 300 es",
          "#version 300 es\n#define ENABLE_LENSING\n#define ENABLE_STARS\n#define ENABLE_DISK\n#define ENABLE_DOPPLER\n#define ENABLE_PHOTON_GLOW",
        ),
        size,
        distance,
        disk: REFERENCE_SHOT.disk,
      },
    );
    const { rows, cool, hot, dark, absorbed, sky, tracer } = result;
    expect(tracer.brightened).toBeGreaterThan(5);
    expect(tracer.changed).toBeGreaterThan(5);
    expect(dark.left + dark.right).toBe(0);
    expect(cool.left).toBeGreaterThan(0);
    expect(cool.right).toBeGreaterThan(cool.left * 1.3);
    expect(cool.red).toBeGreaterThan(cool.blue);
    expect(absorbed.red).toBeLessThan(sky.red);
    expect(hot.blue / hot.red).toBeGreaterThan(cool.blue / cool.red);
    for (const { a, steps, left, right } of rows) {
      for (const side of [-1, 1]) {
        const actual = side < 0 ? left : right;
        const error = Math.abs(actual - expectedEdge(a, side));
        expect
          .soft(error, `a*=${a}, steps=${steps}, side=${side}`)
          .toBeLessThan(1.0);
      }
    }
  } finally {
    await browser.close();
  }
});
