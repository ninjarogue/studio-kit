#!/usr/bin/env node
/**
 * Run all Blood unit & property tests inside `engine/`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_DIR = resolve(ROOT, 'engine');

const bloodBin =
  process.env.BLOOD_BIN ||
  (existsSync(`${process.env.HOME}/.blood/bin/blood`)
    ? `${process.env.HOME}/.blood/bin/blood`
    : 'blood');

execFileSync(bloodBin, ['test'], { cwd: ENGINE_DIR, stdio: 'inherit' });
