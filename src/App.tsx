import { useCallback, useEffect, useRef, useState } from 'react';
import { useCollabRoom } from './collab/useCollabRoom';
import { MockupLayer } from './components/MockupLayer';
import { PinLayer } from './components/PinLayer';
import { TunePanel } from './components/TunePanel';
import { SampleSpecimen } from './specimen/SampleSpecimen';
import {
  DEFAULT_STUDIO_CONFIG,
  FEEL_PRESETS,
  STUDIO_META,
  type PresetId,
  type StudioConfig,
} from './studioMeta';
import { StudioCore } from './wasm/studioCore';

interface ActionToast {
  id: number;
  label: string;
  mode: string;
}

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.0;
const DEFAULT_ZOOM = 1.25;

function clampZoom(v: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v)) * 100) / 100;
}

export function App() {
  const [core, setCore] = useState<StudioCore | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [config, setConfig] = useState<StudioConfig>(DEFAULT_STUDIO_CONFIG);
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [replaySignal, setReplaySignal] = useState(0);
  const [tuneOpen, setTuneOpen] = useState(false);
  const [mockupBarOpen, setMockupBarOpen] = useState(false);
  const [pinMode, setPinMode] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [specimenState, setSpecimenState] = useState('OPEN');
  const [toast, setToast] = useState<ActionToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    StudioCore.load('/studio_core.wasm')
      .then((instance) => {
        if (active) setCore(instance);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.tune-popover')) return;
      if (Math.abs(e.deltaY) < 0.01) return;
      e.preventDefault();
      const delta =
        e.ctrlKey || e.metaKey
          ? -e.deltaY * 0.004
          : -Math.sign(e.deltaY) * Math.min(0.12, Math.max(0.02, Math.abs(e.deltaY) * 0.0012));
      setZoom((prev) => clampZoom(prev + delta));
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, []);

  const handleReplay = useCallback(() => setReplaySignal((n) => n + 1), []);

  const handleUpdateConfig = useCallback((patch: Partial<StudioConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectPreset = useCallback((id: PresetId) => {
    const found = FEEL_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setConfig((prev) => ({ ...prev, ...found.patch }));
    setReplaySignal((n) => n + 1);
  }, []);

  const handleActionFired = useCallback((label: string, mode: string) => {
    setToast({ id: Date.now(), label, mode });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const handleFirstInteract = useCallback(() => setHasInteracted(true), []);

  const collab = useCollabRoom({
    core,
    config,
    zoom,
    specimenState,
    onApplyConfig: handleUpdateConfig,
    onReplay: handleReplay,
  });

  const activeVariation = collab.variations.find((v) => v.id === collab.activeVariationId) ?? null;
  const mockupActive = collab.mockupView.mode !== 'off' && Boolean(collab.mockupView.activeMockupId);

  return (
    <div className="studio-canvas-root">
      <div className="corner-brand">
        <span className="brand-dot" aria-hidden="true" />
        <span className="brand-name">{STUDIO_META.name}</span>
        <span className="brand-sep">/</span>
        <span className="brand-sub">{STUDIO_META.elementLabel}</span>
      </div>

      <button
        type="button"
        className="corner-status"
        onClick={() => setTuneOpen((v) => !v)}
        title={`Live MCP room "${collab.roomId}" · Blood WASM`}
      >
        <span
          className={`status-led ${
            collab.recording ? 'is-recording' : core ? 'is-live' : 'is-err'
          }`}
        />
        <span>{collab.recording ? 'Capturing…' : collab.connected ? 'MCP Live' : 'Blood WASM'}</span>
        {core && !collab.recording && (
          <span className="status-size">{(core.wasmByteLength / 1024).toFixed(1)} KB</span>
        )}
      </button>

      {loadError ? (
        <div className="stage-status stage-error">
          <strong>Blood WASM Core failed to load</strong>
          <p>{loadError}</p>
        </div>
      ) : !core ? (
        <div className="stage-status">Loading…</div>
      ) : (
        <SampleSpecimen
          core={core}
          config={config}
          zoom={zoom}
          replaySignal={replaySignal}
          onStateChange={setSpecimenState}
          onFirstInteract={handleFirstInteract}
        />
      )}

      {/* Visual Mockup / NB3 Look-Dev Overlay & Switcher */}
      <MockupLayer
        panelOpen={mockupBarOpen}
        onClosePanel={() => setMockupBarOpen(false)}
        mockups={collab.mockups}
        mockupView={collab.mockupView}
        uploading={collab.uploadingMockup}
        pinMode={pinMode}
        getMockupUrl={collab.getMockupUrl}
        onUploadFile={(file) => {
          handleFirstInteract();
          setMockupBarOpen(true);
          void collab.uploadMockup(file).then((created) => {
            if (created) handleActionFired(`Added ${created.label}`, 'Ready to Pin');
          });
        }}
        onUpdateView={(patch) => void collab.updateMockupView(patch)}
        onRemoveMockup={(id) => void collab.removeMockup(id)}
      />

      <PinLayer
        pinMode={pinMode}
        onExitPinMode={() => setPinMode(false)}
        pins={collab.pins}
        callout={collab.callout}
        onAddPin={(draft) => {
          handleFirstInteract();
          void collab.addPin(draft);
          handleActionFired(`Pinned ${draft.partLabel}`, 'Synced to MCP');
        }}
        onRemovePin={(id) => void collab.removePin(id)}
      />

      {!hasInteracted && core && !pinMode && !mockupActive && !mockupBarOpen && collab.variations.length === 0 && (
        <div className="whisper-hint" aria-hidden="true">
          {STUDIO_META.whisperHint}
        </div>
      )}

      {collab.variations.length > 0 && !mockupBarOpen && !mockupActive && (
        <div className="variation-bar" role="region" aria-label="Agent Variations">
          <button
            type="button"
            className={`var-pill ${collab.activeVariationId === null ? 'is-active' : ''}`}
            onClick={() => collab.selectVariation(null)}
          >
            Current
          </button>
          {collab.variations.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`var-pill ${collab.activeVariationId === v.id ? 'is-active' : ''}`}
              onClick={() => collab.selectVariation(v.id)}
              title={v.note}
            >
              {v.label}
            </button>
          ))}
          {activeVariation && (
            <button
              type="button"
              className="var-keep"
              onClick={() => {
                void collab.acceptActiveVariation();
                handleActionFired(`Kept ${activeVariation.label}`, 'Saved');
              }}
            >
              Keep
            </button>
          )}
          <button
            type="button"
            className="var-close"
            onClick={() => void collab.dismissVariations()}
            aria-label="Dismiss variations"
          >
            ×
          </button>
        </div>
      )}

      {toast && (
        <div className="action-toast" role="status" aria-live="polite">
          <span className="toast-dot" />
          <strong>{toast.label}</strong>
          <span className="toast-mode">{toast.mode}</span>
        </div>
      )}

      <TunePanel
        open={tuneOpen}
        onClose={() => setTuneOpen(false)}
        core={core}
        config={config}
        onUpdateConfig={handleUpdateConfig}
        onReplay={handleReplay}
        roomId={collab.roomId}
        collabConnected={collab.connected}
        specimenState={specimenState}
        wasmByteLength={core?.wasmByteLength ?? 0}
      />

      <div className="zoom-pill" role="group" aria-label="Canvas Zoom">
        <button
          type="button"
          className="zoom-btn"
          onClick={() => setZoom((z) => clampZoom(z - 0.15))}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          className="zoom-readout"
          onClick={() => setZoom((z) => (Math.abs(z - DEFAULT_ZOOM) < 0.01 ? 1.0 : DEFAULT_ZOOM))}
          title="Toggle 125% / 100% zoom"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className="zoom-btn"
          onClick={() => setZoom((z) => clampZoom(z + 0.15))}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Zoom in"
        >
          +
        </button>
      </div>

      <nav className="floating-dock" aria-label="Feel Controls">
        <div className="dock-presets" role="group" aria-label="Motion Feel">
          {FEEL_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`dock-pill ${config.preset === p.id ? 'is-active' : ''} ${p.id === 'anti-pattern' ? 'is-bad' : ''}`}
              onClick={() => handleSelectPreset(p.id)}
              title={p.subtitle}
            >
              {p.shortName}
            </button>
          ))}
        </div>

        <span className="dock-divider" aria-hidden="true" />

        <button
          type="button"
          className={`dock-action ${config.slowMo < 1 ? 'is-active' : ''}`}
          onClick={() => handleUpdateConfig({ slowMo: config.slowMo < 1 ? 1 : 0.25 })}
          title="Toggle 0.25× slow motion"
        >
          {config.slowMo < 1 ? '0.25×' : '1×'}
        </button>

        <button
          type="button"
          className={`dock-action ${mockupBarOpen || mockupActive ? 'is-active' : ''}`}
          onClick={() => {
            if (mockupBarOpen || mockupActive) {
              setMockupBarOpen(false);
              if (mockupActive) void collab.updateMockupView({ mode: 'off' });
            } else {
              setMockupBarOpen(true);
              if (collab.mockups.length > 0) {
                const targetId =
                  collab.mockupView.activeMockupId ||
                  collab.mockups[collab.mockups.length - 1].id;
                void collab.updateMockupView({ activeMockupId: targetId, mode: 'solo' });
              }
            }
          }}
          title="View or drop Nano Banana 3 visual mockups"
        >
          Mockup{collab.mockups.length > 0 ? ` (${collab.mockups.length})` : ''}
        </button>

        <button
          type="button"
          className={`dock-action ${pinMode ? 'is-active' : ''}`}
          onClick={() => setPinMode((v) => !v)}
          title="Click anywhere (on live UI or a mockup) to drop a pin for an AI agent"
        >
          Pin{collab.pins.length > 0 ? ` (${collab.pins.length})` : ''}
        </button>

        <button
          type="button"
          className={`dock-action ${tuneOpen ? 'is-active' : ''}`}
          onClick={() => setTuneOpen((v) => !v)}
          aria-expanded={tuneOpen}
          title="Tune motion, behavior, and tests"
        >
          Tune
        </button>
      </nav>
    </div>
  );
}
