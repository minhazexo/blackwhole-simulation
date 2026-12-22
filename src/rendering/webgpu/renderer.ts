import { physicsBridge } from "@/engine/physics-bridge";
import { REFERENCE_SHOT } from "@/config/reference-shot.config";
import type { SimulationParams } from "@/types/simulation";
import {
  CameraUniforms,
  PhysicsParams,
  CAMERA_UNIFORM_SIZE,
  PHYSICS_PARAM_SIZE,
  DISK_PARAM_SIZE,
  writePhysicsParams,
  writeCameraUniforms,
} from "@/types/webgpu";
import wgslTypes from "@/shaders/types.wgsl";
import wgslCompute from "@/shaders/compute.wgsl";
import wgslATAA from "@/shaders/postprocess/ataa.wgsl";

// Vertex Shader for Blit (Full-screen quad)
const blitShader = `
struct VertexOutput {
  @builtin(position) Position : vec4<f32>,
  @location(0) uv : vec2<f32>,
}

@vertex
fn vs_main(@builtin(vertex_index) VertexIndex : u32) -> VertexOutput {
  var pos = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0, 1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
  );

  var output : VertexOutput;
  output.Position = vec4<f32>(pos[VertexIndex], 0.0, 1.0);
  // Map [-1, 1] to [0, 1]
  output.uv = pos[VertexIndex] * 0.5 + 0.5;
  // WebGPU texture coords: (0,0) top-left? No, usually matches UV conventions.
  // If we rendered to texture with compute (0,0) top-left?
  // Let's assume standard UV.
  output.uv.y = 1.0 - output.uv.y; 
  return output;
}

@group(0) @binding(0) var mySampler: sampler;
@group(0) @binding(1) var myTexture: texture_2d<f32>;

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
  let c = max(textureSample(myTexture, mySampler, uv).rgb, vec3<f32>(0.0));
  let mapped = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return vec4<f32>(pow(mapped, vec3<f32>(1.0/2.2)), 1.0);
}
`;

export class WebGPURenderer {
  private device: GPUDevice | null = null;
  private context: GPUCanvasContext | null = null;
  // Both storage shaders declare this core WebGPU format.
  private readonly hdrFormat: GPUTextureFormat = "rgba16float";

  // Compute Pipeline
  private computePipeline: GPUComputePipeline | null = null;
  private computeBindGroup: GPUBindGroup | null = null;

  // Render (Blit) Pipeline
  private renderPipeline: GPURenderPipeline | null = null;
  private renderBindGroups: GPUBindGroup[] = []; // Cached per-history-texture (ping-pong)

  // ATAA Resolve Pipeline
  private ataaPipeline: GPUComputePipeline | null = null;
  private ataaBindGroups: GPUBindGroup[] = []; // Ping-pong bind groups

  // Resources
  private cameraBuffer: GPUBuffer | null = null;
  private physicsBuffer: GPUBuffer | null = null;
  private diskBuffer: GPUBuffer | null = null;
  private diskData = new Float32Array(DISK_PARAM_SIZE / 4);
  private uploadedProfile: Float32Array | null | undefined;
  private computeTexture: GPUTexture | null = null;
  private historyTextures: GPUTexture[] = [];
  private currentHistoryIndex = 0;
  private frameCount = 0;
  private sampler: GPUSampler | null = null;

  private width: number = 0;
  private height: number = 0;

  public onDeviceLost?: (message: string) => void;

  public dispose() {
    this.onDeviceLost = undefined;
    this.device?.destroy();
    this.device = null;
  }

  async init(canvas: HTMLCanvasElement, steps = 128): Promise<boolean> {
    if (!navigator.gpu) {
      // eslint-disable-next-line no-console
      console.error("WebGPU not supported.");
      return false;
    }

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      // eslint-disable-next-line no-console
      console.error("No WebGPU adapter found.");
      return false;
    }

    this.device = await adapter.requestDevice();
    this.device.lost.then((info) => this.onDeviceLost?.(info.message));
    this.device.onuncapturederror = (event) => {
      this.onDeviceLost?.(event.error.message);
    };
    this.context = canvas.getContext("webgpu");

    if (!this.context || !this.device) {
      // eslint-disable-next-line no-console
      console.error("Failed to initialize WebGPU context.");
      return false;
    }

    const format = navigator.gpu.getPreferredCanvasFormat();
    this.context.configure({
      device: this.device,
      format: format,
      alphaMode: "premultiplied",
    });

    this.width = canvas.width;
    this.height = canvas.height;

    // Initialize Buffers & Pipelines
    this.initBuffers();
    this.initTextures(this.width, this.height);
    this.sampler = this.device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
    });

    await this.initPipelines(format, steps);

    return true;
  }

  private initBuffers() {
    if (!this.device) return;

    // Camera Uniforms (Binding 0)
    this.cameraBuffer = this.device.createBuffer({
      size: CAMERA_UNIFORM_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    // Physics Params (Binding 1)
    this.physicsBuffer = this.device.createBuffer({
      size: PHYSICS_PARAM_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    // Binding 2 contains eight display controls and the 512-value
    // Page-Thorne profile. Rays live in the shader's invocation registers.
    this.diskBuffer = this.device.createBuffer({
      size: DISK_PARAM_SIZE + 512 * Float32Array.BYTES_PER_ELEMENT,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
  }

  private initTextures(width: number, height: number) {
    if (!this.device) return;

    // Destroy old textures if they exist
    [this.computeTexture, ...this.historyTextures].forEach((tex) => {
      if (tex) tex.destroy();
    });

    this.computeTexture = this.device.createTexture({
      size: [width, height, 1],
      format: "rgba16float",
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });

    this.historyTextures = [
      this.device.createTexture({
        size: [width, height, 1],
        format: this.hdrFormat,
        usage:
          GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      }),
      this.device.createTexture({
        size: [width, height, 1],
        format: this.hdrFormat,
        usage:
          GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      }),
    ];
  }

  private currentMaxSteps: number = 150;
  private swapChainFormat: GPUTextureFormat | null = null;

  async initPipelines(
    swapChainFormat: GPUTextureFormat,
    maxSteps: number = 150,
  ) {
    if (!this.device) return;
    this.swapChainFormat = swapChainFormat;
    this.currentMaxSteps = maxSteps;
    this.ataaBindGroups = [];
    this.computeBindGroup = null;

    // --- Compute Pipeline ---
    // Combine types and compute shader
    const computeSource = wgslTypes + "\n" + wgslCompute;

    const computeModule = this.device.createShaderModule({
      code: computeSource,
    });

    this.computePipeline = this.device.createComputePipeline({
      layout: "auto",
      compute: {
        module: computeModule,
        entryPoint: "main",
        constants: {
          MAX_STEPS: maxSteps,
        },
      },
    });

    // --- ATAA Resolve Pipeline ---
    const ataaSource = wgslTypes + "\n" + wgslATAA;
    const ataaModule = this.device.createShaderModule({
      code: ataaSource,
    });

    this.ataaPipeline = this.device.createComputePipeline({
      layout: "auto",
      compute: {
        module: ataaModule,
        entryPoint: "main",
      },
    });

    // --- Render (Blit) Pipeline ---
    // Only recreate if missing
    if (!this.renderPipeline) {
      const blitModule = this.device.createShaderModule({
        code: blitShader,
      });

      this.renderPipeline = this.device.createRenderPipeline({
        layout: "auto",
        vertex: {
          module: blitModule,
          entryPoint: "vs_main",
        },
        fragment: {
          module: blitModule,
          entryPoint: "fs_main",
          targets: [
            {
              format: swapChainFormat,
            },
          ],
        },
        primitive: {
          topology: "triangle-list",
        },
      });
    }
  }

  public async updateSettings(maxSteps: number) {
    if (this.currentMaxSteps !== maxSteps && this.swapChainFormat) {
      // Rebuild compute pipeline only
      await this.initPipelines(this.swapChainFormat, maxSteps);
      // Invalidate bind group to be safe (though layout likely same)
      this.computeBindGroup = null;
    }
  }

  public getFormat(): GPUTextureFormat {
    return this.swapChainFormat || navigator.gpu.getPreferredCanvasFormat();
  }

  public resize(width: number, height: number) {
    if (this.width !== width || this.height !== height) {
      this.width = width;
      this.height = height;
      this.initTextures(width, height);
      // Invalidate bind groups to force recreation
      this.computeBindGroup = null;
      this.renderBindGroups = [];
      this.ataaBindGroups = [];
      this.frameCount = 0;
    }
  }

  public render(
    camera: CameraUniforms,
    physics: PhysicsParams,
    params: SimulationParams,
  ) {
    const [width, height] = physics.resolution;
    if (width !== this.width || height !== this.height) {
      this.resize(width, height);
    }

    if (
      !this.device ||
      !this.computePipeline ||
      !this.renderPipeline ||
      !this.context ||
      !this.computeTexture ||
      !this.cameraBuffer ||
      !this.physicsBuffer ||
      !this.diskBuffer ||
      !this.sampler
    )
      return;

    // 1. Update Uniforms
    const cameraData = new Float32Array(CAMERA_UNIFORM_SIZE / 4);
    writeCameraUniforms(cameraData, camera);
    this.device.queue.writeBuffer(this.cameraBuffer, 0, cameraData);

    const physData = new Float32Array(8);
    const paramsWithFrame = { ...physics, frameIndex: this.frameCount };
    writePhysicsParams(physData, paramsWithFrame);
    this.device.queue.writeBuffer(this.physicsBuffer, 0, physData);

    // Matches Disk in compute.wgsl.ts. A negative first sample selects
    // the zero-torque fallback while the worker prepares a new profile.
    const profile = physicsBridge.getDiskLUT();
    if (profile !== this.uploadedProfile) {
      const data = profile ? new Float32Array(profile) : new Float32Array([-1]);
      this.device.queue.writeBuffer(this.diskBuffer, DISK_PARAM_SIZE, data);
      this.uploadedProfile = profile;
    }
    const disk = this.diskData;
    disk[0] = params.diskTemp * params.mass ** -0.25;
    disk[1] = params.features?.accretionDisk === false ? 0 : params.diskDensity;
    disk[2] = REFERENCE_SHOT.disk.gain;
    disk[3] = params.diskSize;
    disk[4] = params.diskScaleHeight;
    disk[5] =
      params.features?.gravitationalLensing === false ? 0 : params.lensing;
    disk[6] = params.features?.dopplerBeaming === false ? 0 : 1;
    disk[7] =
      params.features?.backgroundStars === false
        ? 0
        : (params.starDensity ?? 1);
    this.device.queue.writeBuffer(this.diskBuffer, 0, disk);

    // 2. Create/Update Bind Groups (if needed)
    if (!this.computeBindGroup) {
      this.computeBindGroup = this.device.createBindGroup({
        layout: this.computePipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.cameraBuffer } },
          { binding: 1, resource: { buffer: this.physicsBuffer } },
          { binding: 2, resource: { buffer: this.diskBuffer } },
          { binding: 3, resource: this.computeTexture.createView() },
        ],
      });
    }

    const histIdx = this.currentHistoryIndex;
    const nextHistIdx = 1 - histIdx;

    const [hist0, hist1] = this.historyTextures;
    if (
      this.ataaBindGroups.length === 0 &&
      this.ataaPipeline &&
      hist0 &&
      hist1
    ) {
      this.ataaBindGroups = [
        this.device.createBindGroup({
          layout: this.ataaPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: this.cameraBuffer } },
            { binding: 1, resource: { buffer: this.physicsBuffer } },
            { binding: 2, resource: this.computeTexture.createView() },
            { binding: 3, resource: hist0.createView() },
            { binding: 4, resource: hist1.createView() },
            { binding: 5, resource: this.sampler },
          ],
        }),
        this.device.createBindGroup({
          layout: this.ataaPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: this.cameraBuffer } },
            { binding: 1, resource: { buffer: this.physicsBuffer } },
            { binding: 2, resource: this.computeTexture.createView() },
            { binding: 3, resource: hist1.createView() },
            { binding: 4, resource: hist0.createView() },
            { binding: 5, resource: this.sampler },
          ],
        }),
      ];
    }

    const nextHistTex = this.historyTextures[nextHistIdx];
    if (!nextHistTex) return;

    // Cache render bind groups per history texture (ping-pong) so we don't
    // call createBindGroup every frame — that's an anti-pattern that stalls
    // the GPU submission pipeline. Only invalidated on resize.
    if (this.renderBindGroups.length === 0 && hist0 && hist1) {
      this.renderBindGroups = [
        this.device.createBindGroup({
          layout: this.renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: this.sampler },
            { binding: 1, resource: hist0.createView() },
          ],
        }),
        this.device.createBindGroup({
          layout: this.renderPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: this.sampler },
            { binding: 1, resource: hist1.createView() },
          ],
        }),
      ];
    }

    // 3. Dispatch Passes
    const commandEncoder = this.device.createCommandEncoder();

    // Pass 1: Main Raymarching
    const passEncoder = commandEncoder.beginComputePass();
    passEncoder.setPipeline(this.computePipeline);
    passEncoder.setBindGroup(0, this.computeBindGroup);
    passEncoder.dispatchWorkgroups(
      Math.ceil(this.width / 8),
      Math.ceil(this.height / 8),
    );
    passEncoder.end();

    // Pass 2: ATAA Resolve
    const ataaBind = this.ataaBindGroups[histIdx];
    if (this.ataaPipeline && ataaBind) {
      const ataaPass = commandEncoder.beginComputePass();
      ataaPass.setPipeline(this.ataaPipeline);
      ataaPass.setBindGroup(0, ataaBind);
      ataaPass.dispatchWorkgroups(
        Math.ceil(this.width / 8),
        Math.ceil(this.height / 8),
      );
      ataaPass.end();
    }

    // 4. Blit to Screen
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });

    renderPass.setPipeline(this.renderPipeline);
    renderPass.setBindGroup(
      0,
      this.renderBindGroups[nextHistIdx] ?? this.renderBindGroups[0]!,
    );
    renderPass.draw(6);
    renderPass.end();

    this.device.queue.submit([commandEncoder.finish()]);

    // Swap history
    this.currentHistoryIndex = nextHistIdx;
    this.frameCount++;
  }
}
