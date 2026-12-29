import type { MockupViewState, StudioMockup, StudioVariation } from '../src/collab/types';
import { STUDIO_META, type StudioConfig } from '../src/studioMeta';
import type { Env } from './CollabRoom';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: 'studio_get_state',
    description:
      'Read the live Studio session: current motion/behavior config, zoom level, specimen state, user-dropped Pins (including exact mockup coordinates if pinned on an NB3 visual concept), active A/B variations, uploaded/pushed visual mockups with URLs, and latest motion capture links.',
    inputSchema: {
      type: 'object',
      properties: {
        roomId: { type: 'string', description: 'Live room ID (defaults to "default").' },
      },
    },
  },
  {
    name: 'studio_propose_variations',
    description:
      'Push 1 to 4 live A/B motion/behavior variations straight to the user’s open browser tab so they can compare Option A / Option B in real time.',
    inputSchema: {
      type: 'object',
      required: ['variations'],
      properties: {
        roomId: { type: 'string' },
        variations: {
          type: 'array',
          minItems: 1,
          maxItems: 4,
          items: {
            type: 'object',
            required: ['id', 'label', 'note', 'configPatch'],
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              note: { type: 'string' },
              author: { type: 'string' },
              configPatch: { type: 'object' },
            },
          },
        },
      },
    },
  },
  {
    name: 'studio_clear_variations',
    description: 'Clear active A/B variations from the user’s live browser tab.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_push_mockup',
    description:
      'Push a visual UI concept mockup (e.g. from Nano Banana 3) straight onto the user’s live studio canvas so they can inspect it solo, compare it as a Ghost overlay over the live component, and drop Pins directly onto parts of the image.',
    inputSchema: {
      type: 'object',
      required: ['label'],
      properties: {
        roomId: { type: 'string' },
        id: { type: 'string', description: 'Short slug ID (e.g. "warm-atelier").' },
        label: { type: 'string', description: 'Short pill label (e.g. "Warm Atelier").' },
        note: { type: 'string', description: 'One-line design note shown on hover.' },
        author: { type: 'string', description: 'Defaults to "Nano Banana 3".' },
        imageBase64: {
          type: 'string',
          description: 'Base64-encoded image bytes (raw or data URI). Provide either imageBase64 or imageUrl.',
        },
        mimeType: {
          type: 'string',
          description: 'MIME type when passing raw imageBase64 (e.g. "image/webp", "image/jpeg", "image/png").',
        },
        imageUrl: {
          type: 'string',
          description: 'Public HTTPS image URL to fetch and store in the room.',
        },
        viewMode: {
          type: 'string',
          enum: ['solo', 'ghost', 'off'],
          description: 'How to display immediately on the canvas (defaults to "solo").',
        },
        activate: {
          type: 'boolean',
          description: 'Whether to immediately switch the canvas to this mockup (defaults to true).',
        },
      },
    },
  },
  {
    name: 'studio_clear_mockups',
    description: 'Remove all visual mockups from the room and return the canvas to the live component.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_highlight_part',
    description: 'Highlight a specific tagged UI part (`data-studio-part`) on the user’s screen.',
    inputSchema: {
      type: 'object',
      required: ['partId', 'label', 'note'],
      properties: {
        roomId: { type: 'string' },
        partId: { type: 'string' },
        label: { type: 'string' },
        note: { type: 'string' },
      },
    },
  },
  {
    name: 'studio_clear_highlight',
    description: 'Remove the active agent highlight from the user’s screen.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_request_capture',
    description:
      'Ask the user’s open browser tab to record a fresh 60fps WebM motion video (for Gemini/Antigravity) AND a 5-frame PNG Motion Filmstrip (for image-capable models). Wait ~1.5s then call studio_get_capture.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_get_capture',
    description:
      'Retrieve the latest captured motion artifacts: returns the 5-frame Motion Filmstrip PNG directly as an image content block plus direct URLs to the 60fps WebM motion video and PNG filmstrip.',
    inputSchema: {
      type: 'object',
      properties: {
        roomId: { type: 'string' },
        includeFilmstripImage: { type: 'boolean' },
      },
    },
  },
  {
    name: 'studio_pull_recipe',
    description:
      'Pull the finalized UI craft recipe from the live studio session so any coding agent can implement the exact tuned element in another project. Returns spring physics, CSS variables, surface tokens, ergonomic rules, reference mockup URLs, and open pins.',
    inputSchema: {
      type: 'object',
      properties: {
        roomId: { type: 'string' },
        targetFramework: {
          type: 'string',
          enum: ['all', 'react', 'css', 'motion', 'swiftui'],
        },
      },
    },
  },
];

function corsHeaders(): HeadersInit {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, accept, mcp-session-id',
  };
}

function rpcResult(id: string | number | null | undefined, result: unknown): Response {
  return Response.json({ jsonrpc: '2.0', id: id ?? null, result }, { headers: corsHeaders() });
}

function rpcError(id: string | number | null | undefined, code: number, message: string): Response {
  return Response.json(
    { jsonrpc: '2.0', id: id ?? null, error: { code, message } },
    { status: 200, headers: corsHeaders() },
  );
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function decodeBase64ToBytes(raw: string, fallbackMime = 'image/png'): { mime: string; bytes: Uint8Array } {
  let mime = fallbackMime;
  let b64 = raw.trim();
  const dataUriMatch = /^data:([^;]+);base64,(.*)$/s.exec(b64);
  if (dataUriMatch) {
    mime = dataUriMatch[1];
    b64 = dataUriMatch[2];
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

function buildDesignRecipe(
  roomId: string,
  origin: string,
  config: StudioConfig,
  pins: Array<{
    id: string;
    partId: string;
    partLabel: string;
    sourceFile: string;
    mockupId?: string;
    mockupX?: number;
    mockupY?: number;
    note: string;
  }>,
  mockups: StudioMockup[],
  activeVariationLabel: string | null,
  targetFramework: string,
) {
  const response = clamp(config.response, 0.08, 1.2);
  const dampingRatio = clamp(config.dampingRatio, 0.25, 1.2);
  const exitResponse = roundTo(response * clamp(config.exitSpeedBoost, 0.4, 1.0), 3);

  const omega0 = (2 * Math.PI) / response;
  const stiffness = roundTo(omega0 * omega0, 1);
  const damping = roundTo(2 * dampingRatio * omega0, 2);

  const exitOmega0 = (2 * Math.PI) / exitResponse;
  const exitStiffness = roundTo(exitOmega0 * exitOmega0, 1);
  const exitDamping = roundTo(2 * dampingRatio * exitOmega0, 2);

  const bouncePercent = Math.round(clamp(((1 - dampingRatio) / 0.68) * 85, 0, 85));
  const appleBounce = roundTo(clamp(1 - dampingRatio, 0, 0.7), 2);
  const responseMs = Math.round(response * 1000);
  const exitResponseMs = Math.round(exitResponse * 1000);

  const surfaceTokens = config.reducedTransparency
    ? {
        surfaceBg: '#ffffff',
        backdropFilter: 'none',
        border: '1px solid rgba(28, 25, 23, 0.16)',
        shadow: '0 14px 34px rgba(28, 25, 23, 0.12), 0 3px 10px rgba(28, 25, 23, 0.06)',
      }
    : {
        surfaceBg: 'rgba(255, 255, 255, 0.56)',
        backdropFilter: 'blur(26px) saturate(200%)',
        border: '1px solid rgba(255, 255, 255, 0.72)',
        shadow:
          '0 22px 54px rgba(28, 25, 23, 0.13), 0 4px 14px rgba(28, 25, 23, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.92)',
      };

  const cssTokens = [
    ':root {',
    `  --studio-response-ms: ${responseMs}ms;`,
    `  --studio-exit-ms: ${exitResponseMs}ms;`,
    `  --studio-damping-ratio: ${roundTo(dampingRatio, 3)};`,
    `  --studio-start-scale: ${roundTo(config.startScale, 3)};`,
    '  --studio-travel-px: 16px;',
    `  --studio-enter-blur: ${roundTo(config.materialBlurPx, 1)}px;`,
    `  --studio-press-scale: ${roundTo(config.pressScale, 3)};`,
    `  --studio-item-stagger: ${Math.round(config.itemStaggerMs)}ms;`,
    `  --studio-surface-bg: ${surfaceTokens.surfaceBg};`,
    `  --studio-surface-backdrop: ${surfaceTokens.backdropFilter};`,
    `  --studio-surface-border: ${surfaceTokens.border};`,
    `  --studio-surface-shadow: ${surfaceTokens.shadow};`,
    '}',
  ].join('\n');

  const springOutputs: Record<string, unknown> = {
    appleSpring: {
      dampingRatio: roundTo(dampingRatio, 3),
      responseSeconds: roundTo(response, 3),
      responseMs,
      exitResponseSeconds: exitResponse,
      exitResponseMs,
      bouncePercent,
    },
    physics: {
      enter: { stiffness, damping, mass: 1 },
      exit: { stiffness: exitStiffness, damping: exitDamping, mass: 1 },
    },
  };

  if (targetFramework === 'all' || targetFramework === 'motion' || targetFramework === 'react') {
    springOutputs.motionDev = {
      enter: { type: 'spring', visualDuration: roundTo(response, 3), bounce: appleBounce },
      enterPhysics: { type: 'spring', stiffness, damping, mass: 1 },
      exit: { type: 'spring', visualDuration: exitResponse, bounce: 0 },
    };
  }
  if (targetFramework === 'all' || targetFramework === 'swiftui') {
    springOutputs.swiftUI = {
      enter: `.spring(duration: ${roundTo(response, 3)}, bounce: ${appleBounce})`,
      exit: `.spring(duration: ${exitResponse}, bounce: 0.0)`,
    };
  }
  if (targetFramework === 'all' || targetFramework === 'css') {
    springOutputs.cssFallback = {
      enterEasing: bouncePercent > 10 ? 'cubic-bezier(0.22, 1.28, 0.36, 1)' : 'cubic-bezier(0.23, 1, 0.32, 1)',
      exitEasing: 'cubic-bezier(0.32, 0, 0.67, 0)',
      enterDurationMs: responseMs,
      exitDurationMs: exitResponseMs,
    };
  }

  return {
    schemaVersion: '1.1',
    element: STUDIO_META.elementSlug,
    studio: STUDIO_META.id,
    roomId,
    targetFramework,
    activeVariation: activeVariationLabel,
    plainEnglishSummary: `${responseMs}ms open / ${exitResponseMs}ms close, ${bouncePercent}% bounce, start scale ${roundTo(config.startScale, 2)}, ${roundTo(config.materialBlurPx, 1)}px soft focus, ${config.reducedTransparency ? 'solid surface' : 'frosted glass'}.`,
    spring: springOutputs,
    motion: {
      startScale: roundTo(config.startScale, 3),
      travelPx: 16,
      enterBlurPx: roundTo(config.materialBlurPx, 1),
      pressScale: roundTo(config.pressScale, 3),
      itemStaggerMs: Math.round(config.itemStaggerMs),
      exitSpeedBoost: roundTo(config.exitSpeedBoost, 2),
      reducedMotion: config.reducedMotion,
    },
    surface: surfaceTokens,
    cssTokens,
    implementationRules: [
      `Never animate from scale(0); materialize from scale(${roundTo(config.startScale, 2)}) -> 1 with 16px directional travel.`,
      `Close faster than open (${exitResponseMs}ms exit vs ${responseMs}ms open).`,
      `Press-down tactile feedback on interactive buttons: scale(${roundTo(config.pressScale, 2)}).`,
      'Only animate compositor-friendly properties (transform, opacity, filter, clip-path); never use transition: all.',
      'Respect prefers-reduced-motion: collapse scale/translation/blur to a clean opacity fade.',
    ],
    mockups: mockups.map((m) => ({
      id: m.id,
      label: m.label,
      note: m.note,
      author: m.author,
      url: `${origin}/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(m.id)}`,
    })),
    pins: pins.map((p) => ({
      id: p.id,
      partId: p.partId,
      partLabel: p.partLabel,
      sourceFile: p.sourceFile,
      mockupId: p.mockupId,
      mockupX: p.mockupX,
      mockupY: p.mockupY,
      note: p.note,
    })),
  };
}

export async function handleMcpRequest(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (request.method === 'GET') {
    return Response.json(
      {
        name: `${STUDIO_META.id}-mcp`,
        version: '0.2.0',
        transport: 'streamable-http',
        endpoint: '/mcp',
        tools: MCP_TOOLS.map((t) => t.name),
      },
      { headers: corsHeaders() },
    );
  }

  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders() });
  }

  let body: JsonRpcRequest;
  try {
    body = (await request.json()) as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, 'Parse error: expected JSON-RPC 2.0 body');
  }

  const { id, method, params } = body;

  if (method === 'initialize') {
    return rpcResult(id, {
      protocolVersion: '2025-03-26',
      capabilities: { tools: {} },
      serverInfo: { name: `${STUDIO_META.id}-mcp`, version: '0.2.0' },
    });
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    return rpcResult(id, {});
  }

  if (method === 'tools/list') {
    return rpcResult(id, { tools: MCP_TOOLS });
  }

  if (method === 'tools/call') {
    const toolName = String(params?.name ?? '');
    const args = (params?.arguments ?? {}) as Record<string, unknown>;
    const roomId = typeof args.roomId === 'string' && args.roomId.trim() ? args.roomId.trim() : 'default';
    const origin = new URL(request.url).origin;
    const stub = env.COLLAB_ROOM.getByName(roomId);

    if (toolName === 'studio_get_state') {
      const state = await stub.getState(roomId);
      const captureUrls = state.lastCapture
        ? {
            filmstripUrl: `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/filmstrip.png`,
            videoUrl: state.lastCapture.hasVideo
              ? `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/motion.webm`
              : null,
          }
        : null;
      const mockupUrls = (state.mockups ?? []).map((m) => ({
        ...m,
        url: `${origin}/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(m.id)}`,
      }));
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ...state, mockups: mockupUrls, captureUrls }, null, 2),
          },
        ],
      });
    }

    if (toolName === 'studio_propose_variations') {
      const rawVars = Array.isArray(args.variations) ? args.variations : [];
      const sanitized: StudioVariation[] = rawVars.slice(0, 4).map((v, i) => {
        const obj = v as Record<string, unknown>;
        return {
          id: String(obj.id || `var_${i + 1}`),
          label: String(obj.label || `Option ${String.fromCharCode(65 + i)}`),
          note: String(obj.note || ''),
          author: String(obj.author || 'AI Agent'),
          configPatch: (obj.configPatch ?? {}) as Partial<StudioConfig>,
          createdAt: Date.now(),
        };
      });
      const next = await stub.proposeVariations(roomId, sanitized);
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: `Pushed ${sanitized.length} live variation(s) to room "${roomId}": ${sanitized.map((v) => v.label).join(', ')}.`,
          },
        ],
        structuredContent: { roomId, variations: next.variations },
      });
    }

    if (toolName === 'studio_clear_variations') {
      await stub.clearVariations(roomId);
      return rpcResult(id, {
        content: [{ type: 'text', text: `Cleared variations in room "${roomId}".` }],
      });
    }

    if (toolName === 'studio_push_mockup') {
      const label = String(args.label || 'Visual Concept');
      const mockupId = String(args.id || label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || `mk_${Date.now().toString(36)}`);
      const note = String(args.note || '');
      const author = String(args.author || 'Nano Banana 3');
      const rawMode = String(args.viewMode || 'solo');
      const viewMode: MockupViewState['mode'] =
        rawMode === 'ghost' || rawMode === 'off' ? rawMode : 'solo';
      const activate = args.activate !== false;

      let bytes: Uint8Array;
      let mime = typeof args.mimeType === 'string' && args.mimeType ? args.mimeType : 'image/png';

      if (typeof args.imageBase64 === 'string' && args.imageBase64.trim()) {
        const decoded = decodeBase64ToBytes(args.imageBase64, mime);
        bytes = decoded.bytes;
        mime = decoded.mime;
      } else if (typeof args.imageUrl === 'string' && /^https?:\/\//.test(args.imageUrl)) {
        const res = await fetch(args.imageUrl);
        if (!res.ok) {
          return rpcError(id, -32000, `Failed to fetch imageUrl: HTTP ${res.status}`);
        }
        mime = res.headers.get('content-type') || mime;
        bytes = new Uint8Array(await res.arrayBuffer());
      } else {
        return rpcError(id, -32602, 'Provide either imageBase64 or a valid imageUrl');
      }

      if (bytes.byteLength > 8 * 1024 * 1024) {
        return rpcError(id, -32602, 'Mockup image exceeds 8 MB limit');
      }

      const meta: StudioMockup = {
        id: mockupId,
        label,
        note,
        author,
        mime,
        bytes: bytes.byteLength,
        createdAt: Date.now(),
      };
      const next = await stub.upsertMockup(roomId, meta, bytes, viewMode, activate);
      const url = `${origin}/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(mockupId)}`;
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: `Pushed visual mockup "${label}" (${Math.round(bytes.byteLength / 1024)} KB) to room "${roomId}" in ${viewMode} mode: ${url}`,
          },
        ],
        structuredContent: { roomId, mockup: { ...meta, url }, mockupView: next.mockupView },
      });
    }

    if (toolName === 'studio_clear_mockups') {
      await stub.clearMockups(roomId);
      return rpcResult(id, {
        content: [{ type: 'text', text: `Cleared visual mockups in room "${roomId}".` }],
      });
    }

    if (toolName === 'studio_highlight_part') {
      const partId = String(args.partId || 'specimen-surface');
      const label = String(args.label || 'Agent note');
      const note = String(args.note || '');
      await stub.setCallout(roomId, { partId, label, note, createdAt: Date.now() });
      return rpcResult(id, {
        content: [{ type: 'text', text: `Highlighted "${partId}" on the user's live canvas.` }],
      });
    }

    if (toolName === 'studio_clear_highlight') {
      await stub.setCallout(roomId, null);
      return rpcResult(id, {
        content: [{ type: 'text', text: `Cleared callout in room "${roomId}".` }],
      });
    }

    if (toolName === 'studio_request_capture') {
      const { requestId } = await stub.requestCapture(roomId);
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: true,
                requestId,
                roomId,
                nextStep: 'Wait ~1.5s then call studio_get_capture.',
              },
              null,
              2,
            ),
          },
        ],
      });
    }

    if (toolName === 'studio_get_capture') {
      const includeImg = args.includeFilmstripImage !== false;
      const payload = await stub.getCapturePayload(roomId);
      if (!payload.meta) {
        return rpcResult(id, {
          content: [
            {
              type: 'text',
              text: `No motion capture in room "${roomId}" yet. Call studio_request_capture while the studio tab is open.`,
            },
          ],
        });
      }

      const content: Array<Record<string, unknown>> = [
        {
          type: 'text',
          text: JSON.stringify(
            {
              meta: payload.meta,
              filmstripUrl: `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/filmstrip.png`,
              videoUrl: payload.hasVideo
                ? `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/motion.webm`
                : null,
            },
            null,
            2,
          ),
        },
      ];

      if (includeImg && payload.filmstripBase64) {
        content.push({
          type: 'image',
          data: payload.filmstripBase64,
          mimeType: 'image/png',
        });
      }

      return rpcResult(id, { content });
    }

    if (toolName === 'studio_pull_recipe') {
      const allowedFrameworks = ['all', 'react', 'css', 'motion', 'swiftui'];
      const rawFramework = typeof args.targetFramework === 'string' ? args.targetFramework : 'all';
      const targetFramework = allowedFrameworks.includes(rawFramework) ? rawFramework : 'all';
      const state = await stub.getState(roomId);
      const activeVar = state.activeVariationId
        ? state.variations.find((v) => v.id === state.activeVariationId) ?? null
        : null;
      const effectiveConfig: StudioConfig = activeVar
        ? { ...state.config, ...activeVar.configPatch }
        : state.config;
      const recipe = buildDesignRecipe(
        roomId,
        origin,
        effectiveConfig,
        state.pins,
        state.mockups ?? [],
        activeVar ? activeVar.label : null,
        targetFramework,
      );
      return rpcResult(id, {
        content: [{ type: 'text', text: JSON.stringify(recipe, null, 2) }],
        structuredContent: recipe,
      });
    }

    return rpcError(id, -32601, `Unknown MCP tool: ${toolName}`);
  }

  return rpcError(id, -32601, `Unsupported MCP method: ${method}`);
}
