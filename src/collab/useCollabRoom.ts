import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudioConfig } from '../studioMeta';
import type { StudioCore } from '../wasm/studioCore';
import {
  recordMotionCapture,
  renderDefaultSpecimenFrame,
  type FrameRenderer,
} from './motionCapture';
import type {
  AgentCallout,
  CollabRoomState,
  MockupViewState,
  StudioMockup,
  StudioPin,
  StudioVariation,
} from './types';

function resolveRoomId(): string {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('room')?.trim();
  if (fromUrl && /^[a-zA-Z0-9_-]{2,40}$/.test(fromUrl)) return fromUrl;
  return 'default';
}

const DEFAULT_MOCKUP_VIEW: MockupViewState = {
  activeMockupId: null,
  mode: 'off',
  ghostOpacity: 0.45,
};

interface UseCollabRoomOptions {
  core: StudioCore | null;
  config: StudioConfig;
  zoom: number;
  specimenState: string;
  renderCaptureFrame?: FrameRenderer;
  onApplyConfig: (patch: Partial<StudioConfig>) => void;
  onReplay: () => void;
}

export function useCollabRoom({
  core,
  config,
  zoom,
  specimenState,
  renderCaptureFrame = renderDefaultSpecimenFrame,
  onApplyConfig,
  onReplay,
}: UseCollabRoomOptions) {
  const [roomId] = useState<string>(resolveRoomId);
  const [connected, setConnected] = useState(false);
  const [pins, setPins] = useState<StudioPin[]>([]);
  const [variations, setVariations] = useState<StudioVariation[]>([]);
  const [activeVariationId, setActiveVariationId] = useState<string | null>(null);
  const [mockups, setMockups] = useState<StudioMockup[]>([]);
  const [mockupView, setMockupView] = useState<MockupViewState>(DEFAULT_MOCKUP_VIEW);
  const [callout, setCallout] = useState<AgentCallout | null>(null);
  const [recording, setRecording] = useState(false);
  const [uploadingMockup, setUploadingMockup] = useState(false);

  const baselineConfigRef = useRef<StudioConfig | null>(null);
  const lastCaptureReqRef = useRef<string | null>(null);
  const configRef = useRef(config);
  configRef.current = config;
  const coreRef = useRef(core);
  coreRef.current = core;
  const rendererRef = useRef(renderCaptureFrame);
  rendererRef.current = renderCaptureFrame;

  const captureAndUpload = useCallback(
    async (requestId?: string) => {
      const c = coreRef.current;
      if (!c) return;
      setRecording(true);
      try {
        const bundle = await recordMotionCapture(c, configRef.current, rendererRef.current);
        const form = new FormData();
        form.append('filmstrip', bundle.filmstripBlob, 'filmstrip.png');
        if (bundle.videoBlob) {
          form.append('video', bundle.videoBlob, 'motion.webm');
        }
        form.append('durationMs', String(bundle.durationMs));
        form.append('frameCount', String(bundle.frameCount));
        form.append('configSummary', bundle.configSummary);
        if (requestId) form.append('requestId', requestId);

        await fetch(`/api/collab/${encodeURIComponent(roomId)}/capture`, {
          method: 'POST',
          body: form,
        });
      } catch {
        // Offline / local dev without Worker: fail quietly
      } finally {
        setRecording(false);
      }
    },
    [roomId],
  );

  useEffect(() => {
    let closed = false;
    let source: EventSource | null = null;
    let retryTimer: number | null = null;

    const applyRemote = (state: CollabRoomState) => {
      setPins(state.pins ?? []);
      setVariations(state.variations ?? []);
      setMockups(state.mockups ?? []);
      if (state.mockupView) {
        setMockupView(state.mockupView);
      }
      setCallout(state.callout ?? null);

      if (state.variations && state.variations.length === 0) {
        setActiveVariationId(null);
        baselineConfigRef.current = null;
      }

      if (state.captureRequestId && state.captureRequestId !== lastCaptureReqRef.current) {
        lastCaptureReqRef.current = state.captureRequestId;
        void captureAndUpload(state.captureRequestId);
      }
    };

    const connect = () => {
      if (closed) return;
      source = new EventSource(`/api/collab/${encodeURIComponent(roomId)}/events`);
      source.onopen = () => setConnected(true);
      source.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as CollabRoomState;
          applyRemote(parsed);
        } catch {
          // Ignore keepalive frames
        }
      };
      source.onerror = () => {
        setConnected(false);
        source?.close();
        if (!closed) {
          retryTimer = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      source?.close();
    };
  }, [roomId, captureAndUpload]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetch(`/api/collab/${encodeURIComponent(roomId)}/state`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ config, zoom, specimenState, activeVariationId }),
      }).catch(() => {});
    }, 180);
    return () => window.clearTimeout(timer);
  }, [roomId, config, zoom, specimenState, activeVariationId]);

  const addPin = useCallback(
    async (draft: Omit<StudioPin, 'id' | 'index' | 'createdAt' | 'resolved'>) => {
      const pin: StudioPin = {
        ...draft,
        id: `pin_${Date.now().toString(36)}`,
        index: pins.length + 1,
        createdAt: Date.now(),
        resolved: false,
      };
      setPins((prev) => [...prev, pin]);
      await fetch(`/api/collab/${encodeURIComponent(roomId)}/pins`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(pin),
      }).catch(() => {});
      void captureAndUpload();
    },
    [pins.length, roomId, captureAndUpload],
  );

  const removePin = useCallback(
    async (pinId: string) => {
      setPins((prev) => prev.filter((p) => p.id !== pinId));
      await fetch(`/api/collab/${encodeURIComponent(roomId)}/pins/${encodeURIComponent(pinId)}`, {
        method: 'DELETE',
      }).catch(() => {});
    },
    [roomId],
  );

  const selectVariation = useCallback(
    (variationId: string | null) => {
      if (variationId === null) {
        if (baselineConfigRef.current) onApplyConfig(baselineConfigRef.current);
        setActiveVariationId(null);
        onReplay();
        return;
      }
      if (!baselineConfigRef.current) baselineConfigRef.current = { ...configRef.current };
      const found = variations.find((v) => v.id === variationId);
      if (!found) return;
      onApplyConfig({ ...baselineConfigRef.current, ...found.configPatch });
      setActiveVariationId(variationId);
      onReplay();
    },
    [variations, onApplyConfig, onReplay],
  );

  const acceptActiveVariation = useCallback(async () => {
    const winnerId = activeVariationId;
    baselineConfigRef.current = null;
    setVariations([]);
    setActiveVariationId(null);
    await fetch(`/api/collab/${encodeURIComponent(roomId)}/variations/accept`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ variationId: winnerId, config: configRef.current }),
    }).catch(() => {});
  }, [activeVariationId, roomId]);

  const dismissVariations = useCallback(async () => {
    if (baselineConfigRef.current) {
      onApplyConfig(baselineConfigRef.current);
      baselineConfigRef.current = null;
    }
    setVariations([]);
    setActiveVariationId(null);
    await fetch(`/api/collab/${encodeURIComponent(roomId)}/variations`, {
      method: 'DELETE',
    }).catch(() => {});
  }, [onApplyConfig, roomId]);

  const uploadMockup = useCallback(
    async (file: File, label?: string) => {
      setUploadingMockup(true);
      try {
        const cleanLabel =
          label?.trim() ||
          file.name
            .replace(/\.[^.]+$/, '')
            .replace(/[_-]+/g, ' ')
            .slice(0, 28) ||
          'NB3 Concept';
        const form = new FormData();
        form.append('image', file);
        form.append('label', cleanLabel);
        form.append('author', 'User Upload');
        form.append('mode', 'solo');
        form.append('activate', 'true');

        const res = await fetch(`/api/collab/${encodeURIComponent(roomId)}/mockups`, {
          method: 'POST',
          body: form,
        });
        if (res.ok) {
          const data = (await res.json()) as { mockup?: StudioMockup; mockupView?: MockupViewState };
          if (data.mockup) {
            setMockups((prev) => [...prev.filter((m) => m.id !== data.mockup!.id), data.mockup!]);
          }
          if (data.mockupView) {
            setMockupView(data.mockupView);
          }
          return data.mockup ?? null;
        }
        return null;
      } catch {
        return null;
      } finally {
        setUploadingMockup(false);
      }
    },
    [roomId],
  );

  const updateMockupView = useCallback(
    async (patch: Partial<MockupViewState>) => {
      setMockupView((prev) => ({ ...prev, ...patch }));
      await fetch(`/api/collab/${encodeURIComponent(roomId)}/mockups/view`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      }).catch(() => {});
    },
    [roomId],
  );

  const removeMockup = useCallback(
    async (mockupId: string) => {
      setMockups((prev) => prev.filter((m) => m.id !== mockupId));
      await fetch(`/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(mockupId)}`, {
        method: 'DELETE',
      }).catch(() => {});
    },
    [roomId],
  );

  const getMockupUrl = useCallback(
    (mockupId: string) =>
      `/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(mockupId)}`,
    [roomId],
  );

  return {
    roomId,
    connected,
    pins,
    variations,
    activeVariationId,
    mockups,
    mockupView,
    uploadingMockup,
    callout,
    recording,
    addPin,
    removePin,
    selectVariation,
    acceptActiveVariation,
    dismissVariations,
    uploadMockup,
    updateMockupView,
    removeMockup,
    getMockupUrl,
    captureAndUpload,
  };
}
