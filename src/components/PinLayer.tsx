import { useEffect, useRef, useState } from 'react';
import type { AgentCallout, StudioPin } from '../collab/types';

interface PinLayerProps {
  pinMode: boolean;
  onExitPinMode: () => void;
  pins: StudioPin[];
  callout: AgentCallout | null;
  onAddPin: (draft: Omit<StudioPin, 'id' | 'index' | 'createdAt' | 'resolved'>) => void;
  onRemovePin: (id: string) => void;
}

interface PendingPin {
  clientX: number;
  clientY: number;
  nx: number;
  ny: number;
  partId: string;
  sourceFile: string;
  partLabel: string;
  mockupId?: string;
  mockupX?: number;
  mockupY?: number;
}

function inspectElementAt(clientX: number, clientY: number): {
  partId: string;
  sourceFile: string;
  partLabel: string;
  rect: DOMRect | null;
  mockupId?: string;
  mockupX?: number;
  mockupY?: number;
} {
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.closest('.pin-layer, .floating-dock, .zoom-pill, .variation-bar, .mockup-bar')) continue;
    const tagged = el.closest<HTMLElement>('[data-studio-part]');
    if (tagged) {
      const rect = tagged.getBoundingClientRect();
      const partId = tagged.dataset.studioPart ?? 'canvas';
      const baseLabel = tagged.dataset.studioLabel ?? partId;

      if (partId.startsWith('mockup:') && rect.width > 0 && rect.height > 0) {
        const mockupId = partId.slice('mockup:'.length);
        const mx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const my = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
        const pctX = Math.round(mx * 100);
        const pctY = Math.round(my * 100);
        return {
          partId,
          sourceFile: tagged.dataset.studioFile ?? partId,
          partLabel: `${baseLabel} (${pctX}%, ${pctY}%)`,
          rect,
          mockupId,
          mockupX: Number(mx.toFixed(3)),
          mockupY: Number(my.toFixed(3)),
        };
      }

      return {
        partId,
        sourceFile: tagged.dataset.studioFile ?? 'src/specimen/SampleSpecimen.tsx',
        partLabel: baseLabel,
        rect,
      };
    }
  }
  return {
    partId: 'stage-canvas',
    sourceFile: 'src/styles/studio.css',
    partLabel: 'Canvas',
    rect: null,
  };
}

export function PinLayer({
  pinMode,
  onExitPinMode,
  pins,
  callout,
  onAddPin,
  onRemovePin,
}: PinLayerProps) {
  const [hoverRect, setHoverRect] = useState<DOMRect | null>(null);
  const [hoverLabel, setHoverLabel] = useState<string>('');
  const [pending, setPending] = useState<PendingPin | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [openPinId, setOpenPinId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pending) inputRef.current?.focus();
  }, [pending]);

  useEffect(() => {
    if (!pinMode) {
      setHoverRect(null);
      setHoverLabel('');
      setPending(null);
      setDraftNote('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pending) setPending(null);
        else onExitPinMode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pinMode, pending, onExitPinMode]);

  const handleOverlayMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pending) return;
    const hit = inspectElementAt(e.clientX, e.clientY);
    setHoverRect(hit.rect);
    setHoverLabel(hit.partLabel);
  };

  const handleOverlayClick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pending) {
      setPending(null);
      return;
    }
    const hit = inspectElementAt(e.clientX, e.clientY);
    setPending({
      clientX: e.clientX,
      clientY: e.clientY,
      nx: e.clientX / Math.max(1, window.innerWidth),
      ny: e.clientY / Math.max(1, window.innerHeight),
      partId: hit.partId,
      sourceFile: hit.sourceFile,
      partLabel: hit.partLabel,
      mockupId: hit.mockupId,
      mockupX: hit.mockupX,
      mockupY: hit.mockupY,
    });
    setDraftNote('');
  };

  const submitPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending || !draftNote.trim()) return;
    onAddPin({
      nx: pending.nx,
      ny: pending.ny,
      partId: pending.partId,
      sourceFile: pending.sourceFile,
      partLabel: pending.partLabel,
      mockupId: pending.mockupId,
      mockupX: pending.mockupX,
      mockupY: pending.mockupY,
      note: draftNote.trim(),
    });
    setPending(null);
    setDraftNote('');
    onExitPinMode();
  };

  const [calloutRect, setCalloutRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (!callout) {
      setCalloutRect(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(`[data-studio-part="${CSS.escape(callout.partId)}"]`);
    setCalloutRect(el ? el.getBoundingClientRect() : null);
  }, [callout]);

  return (
    <div className={`pin-layer ${pinMode ? 'is-pinning' : ''}`}>
      {pinMode && (
        <div
          className="pin-capture-veil"
          onPointerMove={handleOverlayMove}
          onPointerDown={handleOverlayClick}
        />
      )}

      {pinMode && hoverRect && !pending && (
        <div
          className="pin-hover-ring"
          style={{
            left: `${hoverRect.left - 3}px`,
            top: `${hoverRect.top - 3}px`,
            width: `${hoverRect.width + 6}px`,
            height: `${hoverRect.height + 6}px`,
          }}
        >
          <span className="pin-hover-tag">{hoverLabel}</span>
        </div>
      )}

      {callout && calloutRect && (
        <div
          className="agent-callout-ring"
          style={{
            left: `${calloutRect.left - 4}px`,
            top: `${calloutRect.top - 4}px`,
            width: `${calloutRect.width + 8}px`,
            height: `${calloutRect.height + 8}px`,
          }}
        >
          <div className="agent-callout-chip">
            <strong>{callout.label}</strong>
            <span>{callout.note}</span>
          </div>
        </div>
      )}

      {pins.map((pin) => {
        const isOpen = openPinId === pin.id;
        return (
          <div
            key={pin.id}
            className="pin-anchor"
            style={{ left: `${pin.nx * 100}%`, top: `${pin.ny * 100}%` }}
          >
            <button
              type="button"
              className={`pin-dot ${isOpen ? 'is-open' : ''}`}
              onClick={() => setOpenPinId(isOpen ? null : pin.id)}
              title={`${pin.partLabel}: ${pin.note}`}
            >
              {pin.index}
            </button>
            {isOpen && (
              <div className="pin-card">
                <div className="pin-card-head">
                  <strong>{pin.partLabel}</strong>
                  <button
                    type="button"
                    className="pin-delete"
                    onClick={() => {
                      onRemovePin(pin.id);
                      setOpenPinId(null);
                    }}
                    title="Resolve & remove pin"
                  >
                    Done
                  </button>
                </div>
                <p>{pin.note}</p>
              </div>
            )}
          </div>
        );
      })}

      {pending && (
        <form
          className="pin-composer"
          style={{
            left: `${Math.min(window.innerWidth - 270, Math.max(16, pending.clientX + 12))}px`,
            top: `${Math.min(window.innerHeight - 120, Math.max(16, pending.clientY - 12))}px`,
          }}
          onSubmit={submitPin}
        >
          <div className="pin-composer-label">{pending.partLabel}</div>
          <div className="pin-composer-row">
            <input
              ref={inputRef}
              type="text"
              placeholder="Tell the agent what to change…"
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
            />
            <button type="submit" disabled={!draftNote.trim()}>
              Pin
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
