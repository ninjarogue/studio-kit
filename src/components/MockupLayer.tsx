import { useEffect, useRef, useState } from 'react';
import type { MockupViewState, StudioMockup } from '../collab/types';

interface MockupLayerProps {
  panelOpen: boolean;
  onClosePanel: () => void;
  mockups: StudioMockup[];
  mockupView: MockupViewState;
  uploading: boolean;
  pinMode: boolean;
  getMockupUrl: (id: string) => string;
  onUploadFile: (file: File) => void;
  onUpdateView: (patch: Partial<MockupViewState>) => void;
  onRemoveMockup: (id: string) => void;
}

/**
 * Lightweight Visual Mockup / NB3 Look-Dev layer.
 * - Drag & drop any PNG/JPG/WebP mockup anywhere onto the studio canvas.
 * - Switch between `Live` (real Blood component) and any NB3 concept in `Solo` or `Ghost` overlay mode.
 * - Tagged with `data-studio-part="mockup:<id>"` so Pin mode records exact image-relative coordinates.
 */
export function MockupLayer({
  panelOpen,
  onClosePanel,
  mockups,
  mockupView,
  uploading,
  pinMode,
  getMockupUrl,
  onUploadFile,
  onUpdateView,
  onRemoveMockup,
}: MockupLayerProps) {
  const [draggingFile, setDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  // Global drag-and-drop for dropping NB3 mockups straight onto the studio canvas
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDraggingFile(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDraggingFile(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDraggingFile(false);
      const file = Array.from(e.dataTransfer?.files ?? []).find((f) =>
        f.type.startsWith('image/'),
      );
      if (file) onUploadFile(file);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [onUploadFile]);

  const activeMockup =
    mockupView.mode !== 'off' && mockupView.activeMockupId
      ? mockups.find((m) => m.id === mockupView.activeMockupId) ?? null
      : null;

  const isSolo = Boolean(activeMockup && mockupView.mode === 'solo');
  const isGhost = Boolean(activeMockup && mockupView.mode === 'ghost');
  const showBar = panelOpen || Boolean(activeMockup);

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUploadFile(file);
          e.target.value = '';
        }}
      />

      {/* Active Visual Mockup Canvas (Solo full inspect OR translucent Ghost overlay) */}
      {activeMockup && (
        <div
          className={`mockup-stage-overlay ${isSolo ? 'is-solo' : 'is-ghost'} ${
            pinMode ? 'is-pinning' : ''
          }`}
          aria-label={`Visual mockup: ${activeMockup.label}`}
        >
          <div className="mockup-frame">
            <img
              src={getMockupUrl(activeMockup.id)}
              alt={activeMockup.label}
              className="mockup-image"
              draggable={false}
              style={isGhost ? { opacity: mockupView.ghostOpacity } : undefined}
              data-studio-part={`mockup:${activeMockup.id}`}
              data-studio-file={`mockup:${activeMockup.id}`}
              data-studio-label={`Mockup: ${activeMockup.label}`}
            />
            {isSolo && activeMockup.note && (
              <div className="mockup-caption">
                <strong>{activeMockup.label}</strong>
                <span>{activeMockup.note}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Drag-and-drop file veil */}
      {draggingFile && (
        <div className="mockup-drop-veil" aria-hidden="true">
          <div className="mockup-drop-card">
            <strong>Drop your Nano Banana 3 mockup</strong>
            <span>Pin directly on the image or overlay it as a Ghost</span>
          </div>
        </div>
      )}

      {/* Minimal Floating Mockup Switcher Bar */}
      {showBar && (
        <div className="mockup-bar" role="region" aria-label="Visual Mockups">
          {mockups.length === 0 ? (
            <>
              <button
                type="button"
                className="var-pill is-active"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? 'Uploading…' : '+ Drop or pick NB3 image'}
              </button>
              <span className="mockup-bar-hint">or push from Antigravity / MCP</span>
              <button
                type="button"
                className="var-close"
                onClick={onClosePanel}
                aria-label="Close mockup bar"
              >
                ×
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`var-pill ${mockupView.mode === 'off' ? 'is-active' : ''}`}
                onClick={() => onUpdateView({ mode: 'off' })}
              >
                Live
              </button>

              {mockups.map((m) => {
                const isSelected = mockupView.mode !== 'off' && mockupView.activeMockupId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`var-pill ${isSelected ? 'is-active' : ''}`}
                    onClick={() =>
                      onUpdateView({
                        activeMockupId: m.id,
                        mode: mockupView.mode === 'ghost' ? 'ghost' : 'solo',
                      })
                    }
                    title={m.note || `By ${m.author}`}
                  >
                    {m.label}
                  </button>
                );
              })}

              {activeMockup && (
                <>
                  <span className="dock-divider" aria-hidden="true" />
                  <button
                    type="button"
                    className={`mockup-mode-btn ${isGhost ? 'is-active' : ''}`}
                    onClick={() => onUpdateView({ mode: isGhost ? 'solo' : 'ghost' })}
                    title="Overlay mockup transparently on top of live code"
                  >
                    {isGhost ? 'Ghost' : 'Solo'}
                  </button>

                  {isGhost && (
                    <input
                      type="range"
                      className="mockup-opacity-slider"
                      min={15}
                      max={85}
                      step={5}
                      value={Math.round(mockupView.ghostOpacity * 100)}
                      aria-label="Ghost overlay opacity"
                      onChange={(e) =>
                        onUpdateView({ ghostOpacity: Number(e.target.value) / 100 })
                      }
                    />
                  )}

                  <button
                    type="button"
                    className="mockup-icon-btn"
                    onClick={() => onRemoveMockup(activeMockup.id)}
                    title={`Remove "${activeMockup.label}"`}
                    aria-label={`Remove ${activeMockup.label}`}
                  >
                    ⌫
                  </button>
                </>
              )}

              <button
                type="button"
                className="mockup-icon-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                title="Upload another NB3 mockup"
                aria-label="Upload mockup"
              >
                +
              </button>

              <button
                type="button"
                className="var-close"
                onClick={() => {
                  if (mockupView.mode !== 'off') onUpdateView({ mode: 'off' });
                  onClosePanel();
                }}
                aria-label="Hide mockup bar"
              >
                ×
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
