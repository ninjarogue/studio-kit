# AGENTS.md — Studio Kit

> **Universal Agent Contract** (compatible with Antigravity, Claude Code, ChatGPT/Codex, OpenCode, and any CLI or web coding agent).

## 1. Mission
**Studio Kit** is the reusable starter shell for building **single-element UI Craft Studios** — one standalone app & repo per UI primitive (e.g., Pop-up Menu, Drawer, Navigation Bar, Action Button, Dialog Sheet, Toast Stack).

Every studio built from this template splits cleanly into:
1. **`engine/` (Blood -> WebAssembly):** Apple-style `(damping_ratio, response)` 4-substep RK4 spring physics, progressive rubber-band resistance, and momentum projection compiled to `public/studio_core.wasm` (0 host imports).
2. **`src/` (Zero-Framework-UI React + TypeScript + CSS):** Serene full-bleed canvas, jitter-free mousewheel zoom, plain-English Emil Kowalski Tune panel, Point-and-Pin, live A/B Variations Bar, and a pluggable `src/specimen/` component.
3. **`worker/` (Cloudflare Worker + SQLite Durable Object + `/mcp`):** Real-time browser <-> AI agent collaboration over Streamable HTTP MCP (with `studio_pull_recipe`, 60fps WebM + 5-frame PNG filmstrip captures, Pins, and live A/B variations).

## 2. How to Spin Up a New Studio from This Template
1. Edit [`src/studioMeta.ts`](./src/studioMeta.ts) and [`cloudflare.config.ts`](./cloudflare.config.ts) with your new studio name and element slug.
2. Fill in [`ELEMENT_SPEC.md`](./ELEMENT_SPEC.md) with your element's ergonomic invariants and replace [`src/specimen/SampleSpecimen.tsx`](./src/specimen/SampleSpecimen.tsx) (adding `data-studio-part`, `data-studio-file`, `data-studio-label` tags on interactive parts).
3. Extend `engine/src/` in Blood if your element needs custom geometry or a verified FSM, then run `npm run check:all` and `npm run deploy`.

## 3. Commands

| Goal | Command |
| --- | --- |
| Run Blood unit & property tests | `npm run test:blood` |
| Compile Blood engine to `public/studio_core.wasm` | `npm run build:wasm` |
| Run architecture lint + real WASM runtime check + UI & Worker TypeScript | `npm run check` |
| Full end-to-end gate (Blood tests + WASM build + checks + Vite build) | `npm run check:all` |
| Local dev server (Worker + Vite) | `npm run dev` |
| Deploy live to Cloudflare Workers | `npm run deploy` |

## 4. Non-Negotiable Architecture Rules (Enforced by `npm run check:arch`)
1. **Single WASM Boundary:** Only `src/wasm/studioCore.ts` may touch `WebAssembly` APIs.
2. **Zero UI/Animation Libraries:** Never add Radix, Floating UI, Framer Motion, or Tailwind.
3. **No `transition: all` or `scale(0)`:** Only animate compositor-friendly properties (`transform`, `opacity`, `filter`, `clip-path`). Surfaces materialize from `scale(>=0.90)`.
4. **No `as any` / `as unknown as`:** Strict TypeScript across both `src/` and `worker/`.
5. **Minimal, Plain-English UX:** Keep primary controls friendly and clutter-free (no raw physics symbols like `ζ` or `FSM` on primary sliders).

## 5. Live MCP Tools (`/mcp`)
- `studio_get_state` — read live settings, zoom, specimen state, Pins, variations, and capture URLs.
- `studio_propose_variations` / `studio_clear_variations` — push 1–4 live A/B variations to the user's tab.
- `studio_push_mockup` / `studio_clear_mockups` — push Nano Banana 3 visual UI mockups onto the live canvas in `solo` or `ghost` overlay mode so the user can inspect and drop coordinate-tagged Pins directly on them.
- `studio_highlight_part` / `studio_clear_highlight` — highlight any tagged UI part with a callout note.
- `studio_request_capture` / `studio_get_capture` — record & retrieve a 60fps WebM clip + 5-frame PNG filmstrip.
- `studio_pull_recipe` — pull the finalized spring physics, CSS custom properties, surface tokens, ergonomic rules, and open pins straight into any target project.
