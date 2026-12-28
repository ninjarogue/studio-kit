import { DurableObject } from 'cloudflare:workers';
import type {
  AgentCallout,
  CollabRoomState,
  MotionCaptureMeta,
  StudioPin,
  StudioVariation,
} from '../src/collab/types';
import { DEFAULT_STUDIO_CONFIG } from '../src/studioMeta';

export interface Env {
  ASSETS: Fetcher;
  COLLAB_ROOM: DurableObjectNamespace<CollabRoom>;
}

const ENCODER = new TextEncoder();

function createEmptyRoomState(roomId: string): CollabRoomState {
  return {
    roomId,
    updatedAt: Date.now(),
    config: { ...DEFAULT_STUDIO_CONFIG },
    zoom: 1.25,
    specimenState: 'OPEN',
    pins: [],
    variations: [],
    activeVariationId: null,
    acceptedVariationId: null,
    callout: null,
    captureRequestId: null,
    lastCapture: null,
  };
}

/**
 * SQLite-backed Durable Object coordinating one live studio design session
 * between the browser tab (SSE + REST) and any MCP agent.
 */
export class CollabRoom extends DurableObject<Env> {
  private subscribers = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private cachedState: CollabRoomState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS kv (
          key TEXT PRIMARY KEY,
          val TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS blobs (
          key TEXT PRIMARY KEY,
          mime TEXT NOT NULL,
          data BLOB NOT NULL
        );
      `);
    });
  }

  private readState(roomId = 'default'): CollabRoomState {
    if (this.cachedState) return this.cachedState;
    const rows = this.ctx.storage.sql
      .exec<{ val: string }>('SELECT val FROM kv WHERE key = ?', 'state')
      .toArray();
    if (rows.length > 0) {
      const parsed = JSON.parse(rows[0].val) as CollabRoomState;
      this.cachedState = parsed;
      return parsed;
    }
    const fresh = createEmptyRoomState(roomId);
    this.saveState(fresh);
    return fresh;
  }

  private saveState(next: CollabRoomState): void {
    next.updatedAt = Date.now();
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO kv (key, val) VALUES (?, ?)',
      'state',
      JSON.stringify(next),
    );
    this.cachedState = next;
  }

  private broadcast(state: CollabRoomState): void {
    if (this.subscribers.size === 0) return;
    const payload = ENCODER.encode(`data: ${JSON.stringify(state)}\n\n`);
    for (const writer of this.subscribers) {
      void writer.write(payload).catch(() => {
        this.subscribers.delete(writer);
      });
    }
  }

  private saveBlob(key: string, mime: string, bytes: Uint8Array): void {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO blobs (key, mime, data) VALUES (?, ?, ?)',
      key,
      mime,
      bytes,
    );
  }

  private readBlob(key: string): { mime: string; data: Uint8Array } | null {
    const rows = this.ctx.storage.sql
      .exec<{ mime: string; data: ArrayBuffer }>('SELECT mime, data FROM blobs WHERE key = ?', key)
      .toArray();
    if (rows.length === 0) return null;
    return { mime: rows[0].mime, data: new Uint8Array(rows[0].data) };
  }

  async getState(roomId: string): Promise<CollabRoomState> {
    return this.readState(roomId);
  }

  async proposeVariations(roomId: string, variations: StudioVariation[]): Promise<CollabRoomState> {
    const cur = this.readState(roomId);
    const next: CollabRoomState = {
      ...cur,
      variations: variations.slice(0, 4),
      activeVariationId: null,
      acceptedVariationId: null,
    };
    this.saveState(next);
    this.broadcast(next);
    return next;
  }

  async clearVariations(roomId: string): Promise<CollabRoomState> {
    const cur = this.readState(roomId);
    const next: CollabRoomState = {
      ...cur,
      variations: [],
      activeVariationId: null,
    };
    this.saveState(next);
    this.broadcast(next);
    return next;
  }

  async setCallout(roomId: string, callout: AgentCallout | null): Promise<CollabRoomState> {
    const cur = this.readState(roomId);
    const next: CollabRoomState = { ...cur, callout };
    this.saveState(next);
    this.broadcast(next);
    return next;
  }

  async requestCapture(roomId: string): Promise<{ requestId: string; state: CollabRoomState }> {
    const cur = this.readState(roomId);
    const requestId = `cap_${Date.now().toString(36)}`;
    const next: CollabRoomState = { ...cur, captureRequestId: requestId };
    this.saveState(next);
    this.broadcast(next);
    return { requestId, state: next };
  }

  async getCapturePayload(roomId: string): Promise<{
    meta: MotionCaptureMeta | null;
    filmstripBase64: string | null;
    hasVideo: boolean;
  }> {
    const state = this.readState(roomId);
    const filmstrip = this.readBlob('filmstrip');
    const video = this.readBlob('video');
    let filmstripBase64: string | null = null;
    if (filmstrip) {
      let binary = '';
      const bytes = filmstrip.data;
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      filmstripBase64 = btoa(binary);
    }
    return {
      meta: state.lastCapture,
      filmstripBase64,
      hasVideo: Boolean(video),
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomId = url.searchParams.get('roomId') || 'default';
    const subPath = url.pathname;

    if (request.method === 'GET' && subPath === '/events') {
      const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
      const writer = writable.getWriter();
      this.subscribers.add(writer);

      const initial = this.readState(roomId);
      void writer.write(ENCODER.encode(`data: ${JSON.stringify(initial)}\n\n`));

      request.signal.addEventListener('abort', () => {
        this.subscribers.delete(writer);
        void writer.close().catch(() => {});
      });

      return new Response(readable, {
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
        },
      });
    }

    if (subPath === '/state') {
      if (request.method === 'GET') {
        return Response.json(this.readState(roomId));
      }
      if (request.method === 'POST') {
        const body = (await request.json()) as Partial<CollabRoomState>;
        const cur = this.readState(roomId);
        const next: CollabRoomState = {
          ...cur,
          config: body.config ? { ...cur.config, ...body.config } : cur.config,
          zoom: typeof body.zoom === 'number' ? body.zoom : cur.zoom,
          specimenState:
            typeof body.specimenState === 'string' ? body.specimenState : cur.specimenState,
          activeVariationId:
            body.activeVariationId !== undefined ? body.activeVariationId : cur.activeVariationId,
        };
        this.saveState(next);
        return Response.json({ ok: true, updatedAt: next.updatedAt });
      }
    }

    if (subPath === '/pins' && request.method === 'POST') {
      const pin = (await request.json()) as StudioPin;
      const cur = this.readState(roomId);
      const next: CollabRoomState = {
        ...cur,
        pins: [...cur.pins.filter((p) => p.id !== pin.id), pin],
      };
      this.saveState(next);
      this.broadcast(next);
      return Response.json({ ok: true, pin });
    }

    if (subPath.startsWith('/pins/') && request.method === 'DELETE') {
      const pinId = decodeURIComponent(subPath.slice('/pins/'.length));
      const cur = this.readState(roomId);
      const next: CollabRoomState = {
        ...cur,
        pins: cur.pins.filter((p) => p.id !== pinId),
      };
      this.saveState(next);
      this.broadcast(next);
      return Response.json({ ok: true });
    }

    if (subPath === '/variations/accept' && request.method === 'POST') {
      const body = (await request.json()) as {
        variationId?: string | null;
        config?: CollabRoomState['config'];
      };
      const cur = this.readState(roomId);
      const next: CollabRoomState = {
        ...cur,
        config: body.config ?? cur.config,
        variations: [],
        activeVariationId: null,
        acceptedVariationId: body.variationId ?? null,
      };
      this.saveState(next);
      this.broadcast(next);
      return Response.json({ ok: true, acceptedVariationId: next.acceptedVariationId });
    }

    if (subPath === '/variations' && request.method === 'DELETE') {
      await this.clearVariations(roomId);
      return Response.json({ ok: true });
    }

    if (subPath === '/capture' && request.method === 'POST') {
      const form = await request.formData();
      const filmstripFile = form.get('filmstrip');
      const videoFile = form.get('video');
      let filmstripBytes = 0;
      let videoBytes = 0;

      if (filmstripFile instanceof File) {
        const buf = new Uint8Array(await filmstripFile.arrayBuffer());
        filmstripBytes = buf.byteLength;
        this.saveBlob('filmstrip', 'image/png', buf);
      }
      if (videoFile instanceof File) {
        const buf = new Uint8Array(await videoFile.arrayBuffer());
        videoBytes = buf.byteLength;
        this.saveBlob('video', videoFile.type || 'video/webm', buf);
      }

      const meta: MotionCaptureMeta = {
        id: String(form.get('requestId') || `cap_${Date.now().toString(36)}`),
        createdAt: Date.now(),
        durationMs: Number(form.get('durationMs') || 960),
        frameCount: Number(form.get('frameCount') || 5),
        hasVideo: videoBytes > 0,
        hasFilmstrip: filmstripBytes > 0,
        videoBytes,
        filmstripBytes,
        configSummary: String(form.get('configSummary') || ''),
      };

      const cur = this.readState(roomId);
      const next: CollabRoomState = {
        ...cur,
        captureRequestId: null,
        lastCapture: meta,
      };
      this.saveState(next);
      this.broadcast(next);
      return Response.json({ ok: true, meta });
    }

    if (subPath === '/capture/filmstrip.png' && (request.method === 'GET' || request.method === 'HEAD')) {
      const blob = this.readBlob('filmstrip');
      if (!blob) return new Response('No filmstrip captured yet', { status: 404 });
      return new Response(request.method === 'HEAD' ? null : blob.data, {
        headers: {
          'content-type': blob.mime,
          'content-length': String(blob.data.byteLength),
          'cache-control': 'no-store',
        },
      });
    }

    if (subPath === '/capture/motion.webm' && (request.method === 'GET' || request.method === 'HEAD')) {
      const blob = this.readBlob('video');
      if (!blob) return new Response('No video captured yet', { status: 404 });
      return new Response(request.method === 'HEAD' ? null : blob.data, {
        headers: {
          'content-type': blob.mime,
          'content-length': String(blob.data.byteLength),
          'cache-control': 'no-store',
        },
      });
    }

    return new Response('Not found', { status: 404 });
  }
}
