#!/usr/bin/env node
/**
 * Real runtime WebAssembly verification against `public/studio_core.wasm` (Dune Layer 3).
 * Executes spring physics, rubberband, and momentum projection in Node's WebAssembly engine with zero mocks.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WASM_PATH = resolve(ROOT, 'public', 'studio_core.wasm');

const bytes = readFileSync(WASM_PATH);
const mod = new WebAssembly.Module(bytes);

const imports = WebAssembly.Module.imports(mod);
assert.equal(imports.length, 0, `Expected freestanding WASM with 0 imports, got ${imports.length}`);

const inst = new WebAssembly.Instance(mod, {});
const ex = inst.exports;

if (typeof ex.__wasm_call_ctors === 'function') {
  ex.__wasm_call_ctors();
}

const REQUIRED = [
  'memory',
  'blood_alloc',
  'blood_free',
  'studio_abi_version',
  'studio_spring_step',
  'studio_rubberband',
  'studio_project_momentum',
  'studio_root',
];

for (const name of REQUIRED) {
  assert.ok(name in ex, `Missing required WASM export: ${name}`);
}

const ABI_MAGIC = 0x53544b31;
assert.equal(ex.studio_abi_version() >>> 0, ABI_MAGIC, 'ABI version magic mismatch');

const f64Ptr = ex.blood_alloc(4 * 8, 8) >>> 0;
assert.ok(f64Ptr > 0, 'blood_alloc returned null pointer');
const f64View = () => new Float64Array(ex.memory.buffer, f64Ptr, 4);

let pos = 0;
let vel = 0;
let settled = false;
const t0 = performance.now();
for (let i = 0; i < 180; i++) {
  const ok = ex.studio_spring_step(pos, vel, 1.0, 1.0, 0.24, 1 / 60, f64Ptr, 4);
  assert.equal(ok, 1);
  const out = f64View();
  pos = out[0];
  vel = out[1];
  settled = out[3] === 1;
  assert.ok(pos >= -0.001 && pos <= 1.001, `Critically damped spring overshot: ${pos}`);
}
const springUs = ((performance.now() - t0) * 1000) / 180;
assert.equal(settled, true, 'Spring failed to settle within 180 frames');
assert.equal(pos, 1.0, 'Settled spring did not land cleanly at target');

const rb = ex.studio_rubberband(40, 200, 0.55);
assert.ok(rb > 0 && rb < 40, `Expected progressive rubberband < 40, got ${rb}`);

const proj = ex.studio_project_momentum(800, 0.998);
assert.ok(proj > 200, `Expected positive momentum projection, got ${proj}`);

ex.blood_free(f64Ptr, 4 * 8);

const gzSize = gzipSync(bytes, { level: 9 }).length;
console.log(
  `ok: verified public/studio_core.wasm (${bytes.length}B raw / ${gzSize}B gzip, avg spring_step ${springUs.toFixed(2)}µs)`,
);
