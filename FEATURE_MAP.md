# FEATURE_MAP.md — Studio Kit

| Surface / Capability | Source Files | Verification |
| --- | --- | --- |
| Blood WASM Spring Core | `engine/src/spring.blood`, `engine/src/wasm_api.blood`, `public/studio_core.wasm` | `npm run test:blood && npm run verify:wasm` |
| Single WASM Bridge | `src/wasm/studioCore.ts` | `npm run check:arch` |
| Pluggable UI Specimen | `src/specimen/SampleSpecimen.tsx` | `npm run build` |
| Serene Canvas, Mousewheel Zoom & Floating Dock | `src/App.tsx`, `src/styles/studio.css` | `npm run build` |
| Plain-English Emil Kowalski Tune Panel & Curve | `src/components/TunePanel.tsx`, `src/components/SpringScope.tsx` | `npm run build` |
| Point-and-Pin & Agent Callouts | `src/components/PinLayer.tsx` | `npm run build` |
| 60fps WebM + 5-Frame PNG Motion Recorder | `src/collab/motionCapture.ts`, `src/collab/useCollabRoom.ts` | `npm run build` |
| Cloudflare Durable Object + `/mcp` (8 Tools) | `worker/CollabRoom.ts`, `worker/mcp.ts`, `worker/index.ts`, `mcp/stdio-bridge.mjs` | `npx tsc -p tsconfig.worker.json --noEmit` |
