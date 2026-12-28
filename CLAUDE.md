# CLAUDE.md

Read [`AGENTS.md`](./AGENTS.md), [`ELEMENT_SPEC.md`](./ELEMENT_SPEC.md), and [`FEATURE_MAP.md`](./FEATURE_MAP.md) before making edits.

Key rules:
- Run `npm run check` (or `npm run check:all` if `engine/` changed) before finishing.
- Never add third-party UI/animation libraries (Radix, Floating UI, Framer Motion, Tailwind).
- Keep all WebAssembly calls inside `src/wasm/studioCore.ts`.
- Tag every meaningful interactive sub-part with `data-studio-part`, `data-studio-file`, and `data-studio-label` so Point-and-Pin and MCP highlights work seamlessly.
