#!/usr/bin/env node
/**
 * Layer-2 deterministic architecture & design-engineering lint checker (Dune Trust Pyramid).
 * Rejects boundary violations and motion anti-patterns with actionable diagnostics.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = resolve(ROOT, 'src');

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

const files = walk(SRC_DIR);
const errors = [];

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const content = readFileSync(file, 'utf8');
  const lines = content.split('\n');

  lines.forEach((line, idx) => {
    const ln = idx + 1;

    // 1. Single WASM boundary: only src/wasm/studioCore.ts may reference WebAssembly APIs directly
    if (rel !== 'src/wasm/studioCore.ts' && /\bWebAssembly\./.test(line)) {
      errors.push(`${rel}:${ln}: Direct WebAssembly API usage forbidden outside src/wasm/studioCore.ts`);
    }

    // 2. Strict TypeScript discipline: no `as any` or `as unknown as`
    if (rel.endsWith('.ts') || rel.endsWith('.tsx')) {
      if (/\bas\s+any\b/.test(line) || /\bas\s+unknown\s+as\b/.test(line)) {
        errors.push(`${rel}:${ln}: Unsafe type cast (\`as any\` / \`as unknown as\`) is disallowed`);
      }
    }

    // 3. Design engineering CSS rules: never `transition: all`
    if (rel.endsWith('.css')) {
      if (/transition\s*:\s*all\b/.test(line)) {
        errors.push(`${rel}:${ln}: \`transition: all\` is forbidden; specify exact compositor properties`);
      }
    }
  });
}

// 4. Verify zero third-party UI/animation libraries crept into package.json
const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const forbiddenDeps = [
  'framer-motion',
  'motion',
  '@floating-ui/dom',
  '@floating-ui/react',
  '@radix-ui/react-dropdown-menu',
  '@radix-ui/react-popover',
  '@base-ui-components/react',
  'tailwindcss',
];
for (const dep of forbiddenDeps) {
  if (pkg.dependencies?.[dep] || pkg.devDependencies?.[dep]) {
    errors.push(`package.json: Third-party UI/motion library "${dep}" is disallowed in Studio Kit`);
  }
}

if (errors.length > 0) {
  console.error('Architecture check failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`ok: architecture check passed (${files.length} source files verified)`);
