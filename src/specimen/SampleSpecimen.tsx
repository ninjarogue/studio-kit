import { useEffect, useRef, useState } from 'react';
import type { StudioConfig } from '../studioMeta';
import type { StudioCore } from '../wasm/studioCore';

interface SampleSpecimenProps {
  core: StudioCore;
  config: StudioConfig;
  zoom: number;
  replaySignal: number;
  onStateChange: (stateLabel: string) => void;
  onFirstInteract: () => void;
}

/**
 * Starter specimen proving the Blood WASM spring engine, frosted glass vs. solid surface,
 * Emil Kowalski motion tokens, and Point-and-Pin `data-studio-part` tags.
 *
 * Replace this file when starting a new single-element studio!
 */
export function SampleSpecimen({
  core,
  config,
  zoom,
  replaySignal,
  onStateChange,
  onFirstInteract,
}: SampleSpecimenProps) {
  const [open, setOpen] = useState(true);
  const [pressing, setPressing] = useState(false);
  const [progress, setProgress] = useState(1);

  const springRef = useRef({ pos: 1, vel: 0 });
  const rafRef = useRef<number | null>(null);
  const targetRef = useRef(1);

  useEffect(() => {
    onStateChange(open ? 'OPEN' : 'CLOSED');
  }, [open, onStateChange]);

  // Replay animation cleanly from 0 -> 1 whenever Replay or a preset is triggered
  useEffect(() => {
    if (replaySignal === 0) return;
    setOpen(true);
    springRef.current = { pos: 0, vel: 0 };
    targetRef.current = 1;
    setProgress(0);
  }, [replaySignal]);

  // Blood WASM spring loop
  useEffect(() => {
    targetRef.current = open ? 1 : 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000)) * config.slowMo;
      lastTs = now;

      const target = targetRef.current;
      const isClosing = target === 0;
      const resp = isClosing ? config.response * config.exitSpeedBoost : config.response;

      if (config.reducedMotion) {
        const step = dt / 0.16;
        const nextPos =
          target > springRef.current.pos
            ? Math.min(1, springRef.current.pos + step)
            : Math.max(0, springRef.current.pos - step);
        springRef.current = { pos: nextPos, vel: 0 };
        setProgress(nextPos);
        if (Math.abs(nextPos - target) > 0.002) {
          rafRef.current = requestAnimationFrame(tick);
        }
        return;
      }

      const res = core.stepSpring(
        springRef.current.pos,
        springRef.current.vel,
        target,
        config.dampingRatio,
        resp,
        dt,
      );
      springRef.current = { pos: res.pos, vel: res.vel };
      setProgress(res.pos);

      if (!res.settled) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [core, open, replaySignal, config.dampingRatio, config.response, config.exitSpeedBoost, config.slowMo, config.reducedMotion]);

  // Compute specimen visual transform from Blood WASM progress
  let scale = 1;
  let offsetY = 0;
  let opacity = 1;
  let blurPx = 0;

  if (config.reducedMotion) {
    opacity = Math.max(0, Math.min(1, progress));
  } else if (config.antiPattern) {
    const c = Math.pow(Math.max(0, Math.min(1, progress)), 3);
    scale = Math.max(0.01, c);
    offsetY = (1 - c) * 16;
    opacity = c;
  } else {
    const base = Math.max(0.5, Math.min(0.99, config.startScale));
    scale = base + (1 - base) * progress;
    offsetY = -(1 - progress) * 16;
    opacity = Math.max(0, Math.min(1, progress * 1.25));
    blurPx = config.materialBlurPx * Math.max(0, 1 - progress);
  }

  const isTouch = config.scenario === 'touch';
  const isWorst = config.scenario === 'worst-case';
  const isBusy = config.scenario === 'busy';

  return (
    <main className={`stage ${isBusy ? 'is-busy' : ''}`}>
      <div className="stage-zoom-layer" style={{ transform: `scale(${zoom})` }}>
        <div className="specimen-stack">
          <button
            type="button"
            className={`specimen-trigger ${isTouch ? 'is-touch' : ''}`}
            data-studio-part="trigger-btn"
            data-studio-file="src/specimen/SampleSpecimen.tsx"
            data-studio-label="Trigger Button"
            style={{ transform: pressing ? `scale(${config.pressScale})` : 'scale(1)' }}
            onPointerDown={() => {
              setPressing(true);
              onFirstInteract();
            }}
            onPointerUp={() => setPressing(false)}
            onPointerLeave={() => setPressing(false)}
            onClick={() => {
              onFirstInteract();
              setOpen((v) => !v);
            }}
          >
            {open ? 'Hide Specimen' : 'Show Specimen'}
          </button>

          {progress > 0.005 && (
            <section
              className={`specimen-card ${config.reducedTransparency ? 'is-solid' : ''}`}
              data-studio-part="specimen-surface"
              data-studio-file="src/specimen/SampleSpecimen.tsx"
              data-studio-label="Specimen Card"
              style={{
                opacity,
                transform: `translate3d(0, ${offsetY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`,
                filter: blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
              }}
            >
              <div className="specimen-eyebrow">Starter Template</div>
              <h2 className="specimen-title" dir={isWorst ? 'auto' : undefined}>
                {isWorst
                  ? 'ExtremelyLongUnbrokenComponentHeadline_مرحبا_بالعالم ✨'
                  : 'Replace with your UI element'}
              </h2>
              <p className="specimen-copy">
                {isWorst
                  ? 'Stress-testing long wrapping descriptions, emoji 🚀, and high-density layouts without breaking spacing or alignment.'
                  : 'Driven by Blood WebAssembly spring physics. Swap src/specimen/SampleSpecimen.tsx to craft a Drawer, Navbar, Button, or Sheet.'}
              </p>
              <div className="specimen-pills">
                <span
                  className="specimen-chip"
                  data-studio-part="specimen-chip"
                  data-studio-file="src/specimen/SampleSpecimen.tsx"
                  data-studio-label="Status Chip"
                >
                  Blood WASM
                </span>
                <span className="specimen-chip">MCP Ready</span>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
