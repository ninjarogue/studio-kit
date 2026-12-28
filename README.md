# Studio Kit

Reusable starter template for building **Single-Element UI Craft Studios** — one focused, minimal app per UI primitive (like [Hinge Studio](https://github.com/ninjarogue/hinge-studio) for Pop-up Menus).

Built for live collaboration with **any AI coding agent** (Antigravity, OpenCode, Claude Code, ChatGPT/Codex).

## What's Inside
- **Blood WebAssembly Spring Core (`engine/`):** Apple-style `(damping_ratio, response)` 4-substep RK4 spring physics, progressive rubber-band resistance, and momentum projection compiled to `public/studio_core.wasm` (zero host imports).
- **Calm, Minimal Canvas (`src/`):** Full-bleed stage, 125% default zoom, smooth mousewheel/pinch zoom, bottom floating dock (`Fluid | Spring | Crisp | Bad UI | 1× | Pin | Tune`), and frosted-glass vs. solid surface toggle.
- **Emil Kowalski Tune Panel (`src/components/TunePanel.tsx`):** Plain-English sliders (`Bounce`, `Speed`, `Soft focus`, collapsible `Emil's craft details`) with recommended green sweet-spot bands and a live Blood-simulated motion curve.
- **Live AI Collaboration over MCP (`worker/`):** SQLite-backed Cloudflare Durable Object + Streamable HTTP `/mcp` endpoint with:
  - Point-and-Pin feedback (`Pin` mode)
  - Live A/B Variation Bar (`studio_propose_variations`)
  - Zero-permission 60fps WebM video + 5-frame PNG filmstrip recorder (`studio_request_capture` / `studio_get_capture`)
  - Direct design-recipe pull (`studio_pull_recipe`) so any agent can pull your tuned springs, CSS tokens, and interaction rules straight into your real app.

## Spin Up a New Studio in 3 Steps

1. **Rename the studio:** Update `STUDIO_META` in [`src/studioMeta.ts`](./src/studioMeta.ts) and the worker name in [`cloudflare.config.ts`](./cloudflare.config.ts).
2. **Build your one UI element:** Replace [`src/specimen/SampleSpecimen.tsx`](./src/specimen/SampleSpecimen.tsx) (and optionally `renderDefaultSpecimenFrame` in [`src/collab/motionCapture.ts`](./src/collab/motionCapture.ts)) with your Drawer, Navigation Bar, Button, Sheet, or Toast.
3. **Verify & ship:**
   ```bash
   npm install
   npm run check:all
   npm run deploy
   ```

## Connect Any Agent to Your Live Studio
Point your MCP client at `https://<your-studio>.workers.dev/mcp` (or use `STUDIO_MCP_URL=... node mcp/stdio-bridge.mjs` for stdio-only clients), then ask your agent to inspect pins, push Option A / Option B variations live, watch a recording, or call `studio_pull_recipe` when you're ready to ship into your main codebase.
