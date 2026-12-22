import { afterEach, describe, expect, it, vi } from "vitest";
import { PhysicsBridge, OFFSETS } from "@/engine/physics-bridge";

class KernelWorker {
  static shared: SharedArrayBuffer;
  onmessage?: (event: { data: { type: string } }) => void;
  postMessage({
    type,
    data,
  }: {
    type: string;
    data: { sab: SharedArrayBuffer };
  }) {
    if (type !== "INIT") return;
    KernelWorker.shared = data.sab;
    queueMicrotask(() => this.onmessage?.({ data: { type: "READY" } }));
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("physics worker watchdog", () => {
  async function setup() {
    vi.stubGlobal("Worker", KernelWorker);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const clock = vi.spyOn(Date, "now").mockReturnValue(100);
    const bridge = new PhysicsBridge();
    await bridge.initialize();
    bridge.tick(0.016);
    clock.mockReturnValue(6200);
    return bridge;
  }
  it("accepts fresh telemetry after a long render even if message callbacks were blocked", async () => {
    const bridge = await setup();
    new Float32Array(KernelWorker.shared)[OFFSETS.PHYSICS] = 1.6;
    Atomics.store(new Int32Array(KernelWorker.shared), OFFSETS.TELEMETRY, 20);
    expect(bridge.tick(0.016)?.physics[0]).toBeCloseTo(1.6);
    expect(bridge.getStatus()).toBe("worker");
  });
  it("still reports a genuinely stalled worker", async () => {
    const bridge = await setup();
    bridge.tick(0.016);
    expect(bridge.getStatus()).toBe("degraded");
  });
  it("allows the worker to wake up on tab return", async () => {
    const bridge = await setup();
    const detach = bridge.attachVisibilityListener();
    document.dispatchEvent(new Event("visibilitychange"));
    bridge.tick(0.016);
    expect(bridge.getStatus()).toBe("worker");
    detach();
  });
});
