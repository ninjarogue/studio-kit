#!/usr/bin/env node
/**
 * Compile Blood engine (`engine/src/*.blood`) into `public/studio_core.wasm`
 * (freestanding `wasm32-unknown-unknown --emit cdylib` with zero host imports).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_DIR = resolve(ROOT, 'engine');
const OUT_DIR = resolve(ROOT, 'public');
const OUT_WASM = resolve(OUT_DIR, 'studio_core.wasm');

const bloodBin =
  process.env.BLOOD_BIN ||
  (existsSync(`${process.env.HOME}/.blood/bin/blood`)
    ? `${process.env.HOME}/.blood/bin/blood`
    : 'blood');

mkdirSync(OUT_DIR, { recursive: true });

const t0 = performance.now();
execFileSync(
  bloodBin,
  ['build', 'studio.root', '-o', OUT_WASM, '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown'],
  { cwd: ENGINE_DIR, stdio: 'inherit' },
);
const elapsedMs = (performance.now() - t0).toFixed(0);

const bytes = readFileSync(OUT_WASM);
const rawBytes = statSync(OUT_WASM).size;
const gzBytes = gzipSync(bytes, { level: 9 }).length;

const mod = new WebAssembly.Module(bytes);
const imports = WebAssembly.Module.imports(mod);
if (imports.length > 0) {
  throw new Error(`Expected zero host imports in studio_core.wasm, found: ${JSON.stringify(imports)}`);
}

console.log(
  `ok: built public/studio_core.wasm in ${elapsedMs}ms (${rawBytes} bytes raw, ${gzBytes} bytes gzip, 0 host imports)`,
);
