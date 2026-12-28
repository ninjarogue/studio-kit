/**
 * Canonical single boundary between React/TypeScript and `public/studio_core.wasm` (Blood).
 * Enforced by `scripts/check-architecture.mjs`: no other source file may touch WebAssembly APIs.
 */

const EXPECTED_ABI_MAGIC = 0x53544b31;

interface StudioWasmExports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors?: () => void;
  blood_alloc: (size: number, align: number) => number;
  blood_free: (ptr: number, size: number) => void;
  studio_abi_version: () => number;
  studio_spring_step: (
    pos: number,
    vel: number,
    target: number,
    dampingRatio: number,
    response: number,
    dt: number,
    outPtr: number,
    outLen: number,
  ) => number;
  studio_rubberband: (overshoot: number, dimension: number, constant: number) => number;
  studio_project_momentum: (velocity: number, decelRate: number) => number;
}

export interface SpringResult {
  pos: number;
  vel: number;
  energy: number;
  settled: boolean;
  wasmUs: number;
}

function isStudioExports(raw: WebAssembly.Exports): raw is WebAssembly.Exports & StudioWasmExports {
  return (
    raw.memory instanceof WebAssembly.Memory &&
    typeof raw.blood_alloc === 'function' &&
    typeof raw.blood_free === 'function' &&
    typeof raw.studio_abi_version === 'function' &&
    typeof raw.studio_spring_step === 'function' &&
    typeof raw.studio_rubberband === 'function' &&
    typeof raw.studio_project_momentum === 'function'
  );
}

export class StudioCore {
  private readonly ex: StudioWasmExports;
  private readonly f64Ptr: number;
  readonly wasmByteLength: number;

  private constructor(ex: StudioWasmExports, wasmByteLength: number) {
    this.ex = ex;
    this.wasmByteLength = wasmByteLength;
    this.f64Ptr = ex.blood_alloc(4 * 8, 8) >>> 0;
    if (this.f64Ptr === 0) {
      throw new Error('Failed to allocate Blood WASM scratch buffer');
    }
  }

  static async load(url = '/studio_core.wasm'): Promise<StudioCore> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
    }
    const bytes = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    if (!isStudioExports(instance.exports)) {
      throw new Error('studio_core.wasm is missing required studio_* exports');
    }
    if (typeof instance.exports.__wasm_call_ctors === 'function') {
      instance.exports.__wasm_call_ctors();
    }
    const magic = instance.exports.studio_abi_version() >>> 0;
    if (magic !== EXPECTED_ABI_MAGIC) {
      throw new Error(`studio_core.wasm ABI mismatch: expected 0x${EXPECTED_ABI_MAGIC.toString(16)}, got 0x${magic.toString(16)}`);
    }
    return new StudioCore(instance.exports, bytes.byteLength);
  }

  private f64View(): Float64Array {
    return new Float64Array(this.ex.memory.buffer, this.f64Ptr, 4);
  }

  stepSpring(
    pos: number,
    vel: number,
    target: number,
    dampingRatio: number,
    response: number,
    dt: number,
  ): SpringResult {
    const t0 = performance.now();
    const ok = this.ex.studio_spring_step(
      pos,
      vel,
      target,
      dampingRatio,
      response,
      dt,
      this.f64Ptr,
      4,
    );
    const wasmUs = (performance.now() - t0) * 1000;
    if (ok !== 1) {
      return { pos: target, vel: 0, energy: 0, settled: true, wasmUs };
    }
    const out = this.f64View();
    return {
      pos: out[0],
      vel: out[1],
      energy: out[2],
      settled: out[3] === 1,
      wasmUs,
    };
  }

  rubberband(overshoot: number, dimension: number, constant = 0.55): number {
    return this.ex.studio_rubberband(overshoot, dimension, constant);
  }

  projectMomentum(velocityPxPerSec: number, decelRate = 0.998): number {
    return this.ex.studio_project_momentum(velocityPxPerSec, decelRate);
  }

  dispose(): void {
    this.ex.blood_free(this.f64Ptr, 4 * 8);
  }
}
