import { useState } from 'react';
import { SCENARIOS, type ScenarioId, type StudioConfig } from '../studioMeta';
import type { StudioCore } from '../wasm/studioCore';
import { SpringScope } from './SpringScope';

type TuneTab = 'motion' | 'behavior' | 'test';

interface TunePanelProps {
  open: boolean;
  onClose: () => void;
  core: StudioCore | null;
  config: StudioConfig;
  onUpdateConfig: (patch: Partial<StudioConfig>) => void;
  onReplay: () => void;
  roomId: string;
  collabConnected: boolean;
  specimenState: string;
  wasmByteLength: number;
}

function dampingToBouncePct(zeta: number): number {
  return Math.max(0, Math.min(85, Math.round(((1.0 - zeta) / 0.8) * 100)));
}
function bouncePctToDamping(pct: number): number {
  return Math.round((1.0 - (pct / 100) * 0.8) * 100) / 100;
}
function responseToSpeed(resp: number): number {
  const norm = (0.48 - resp) / (0.48 - 0.11);
  return Math.max(0, Math.min(100, Math.round(norm * 100)));
}
function speedToResponse(speed: number): number {
  const resp = 0.48 - (speed / 100) * (0.48 - 0.11);
  return Math.round(resp * 100) / 100;
}
function speedWord(speed: number): string {
  if (speed >= 80) return 'Snappy';
  if (speed >= 52) return 'Balanced';
  if (speed >= 26) return 'Gentle';
  return 'Slow';
}

export function TunePanel({
  open,
  onClose,
  core,
  config,
  onUpdateConfig,
  onReplay,
  roomId,
  collabConnected,
  specimenState,
  wasmByteLength,
}: TunePanelProps) {
  const [tab, setTab] = useState<TuneTab>('motion');
  const [showTactile, setShowTactile] = useState(false);
  const [showEngine, setShowEngine] = useState(false);

  if (!open) return null;

  const bouncePct = dampingToBouncePct(config.dampingRatio);
  const speedVal = responseToSpeed(config.response);
  const responseMs = Math.round(config.response * 1000);
  const startScalePct = Math.round(config.startScale * 100);
  const pressSquishPct = Math.round((1 - config.pressScale) * 100);
  const exitBoostPct = Math.round((1 - config.exitSpeedBoost) * 100);

  return (
    <aside className="tune-popover" aria-label="Tune Controls">
      <div className="tune-header">
        <div className="tune-tabs" role="tablist" aria-label="Control categories">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'motion'}
            className={`tune-tab ${tab === 'motion' ? 'is-active' : ''}`}
            onClick={() => setTab('motion')}
          >
            Motion
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'behavior'}
            className={`tune-tab ${tab === 'behavior' ? 'is-active' : ''}`}
            onClick={() => setTab('behavior')}
          >
            Behavior
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'test'}
            className={`tune-tab ${tab === 'test' ? 'is-active' : ''}`}
            onClick={() => setTab('test')}
          >
            Test
          </button>
        </div>
        <button type="button" className="tune-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      <div className="tune-body">
        {tab === 'motion' && (
          <>
            {core && (
              <SpringScope
                core={core}
                dampingRatio={config.dampingRatio}
                response={config.response}
                reducedMotion={config.reducedMotion}
                antiPattern={config.antiPattern}
                onReplay={onReplay}
              />
            )}

            <div className="slider-list">
              <SweetSlider
                label="Bounce"
                valueText={bouncePct === 0 ? 'None' : `${bouncePct}%`}
                min={0}
                max={85}
                step={1}
                value={bouncePct}
                sweetStartPct={0}
                sweetWidthPct={18}
                inSweet={bouncePct <= 15}
                leftLabel="Smooth"
                rightLabel="Bouncy"
                onChange={(v) =>
                  onUpdateConfig({ dampingRatio: bouncePctToDamping(v), antiPattern: false })
                }
                onRelease={onReplay}
              />

              <SweetSlider
                label="Speed"
                valueText={`${speedWord(speedVal)} · ${responseMs}ms`}
                min={0}
                max={100}
                step={2}
                value={speedVal}
                sweetStartPct={62}
                sweetWidthPct={28}
                inSweet={responseMs >= 140 && responseMs <= 260}
                leftLabel="Slow"
                rightLabel="Snappy"
                hint={responseMs > 300 ? 'Tip: Keep UI interactions under 300ms' : undefined}
                onChange={(v) =>
                  onUpdateConfig({ response: speedToResponse(v), antiPattern: false })
                }
                onRelease={onReplay}
              />

              <SweetSlider
                label="Soft focus"
                valueText={config.materialBlurPx === 0 ? 'Off' : `${config.materialBlurPx}px`}
                min={0}
                max={10}
                step={1}
                value={config.materialBlurPx}
                sweetStartPct={20}
                sweetWidthPct={32}
                inSweet={config.materialBlurPx >= 2 && config.materialBlurPx <= 5}
                hint="Gentle blur as the surface arrives"
                onChange={(v) => onUpdateConfig({ materialBlurPx: v })}
                onRelease={onReplay}
              />

              <button
                type="button"
                className="sub-expand-btn"
                onClick={() => setShowTactile((v) => !v)}
                aria-expanded={showTactile}
              >
                <span>Emil&apos;s craft details</span>
                <span className="engine-chevron">{showTactile ? '▾' : '▸'}</span>
              </button>

              {showTactile && (
                <div className="tactile-box">
                  <SweetSlider
                    label="Start size"
                    valueText={`${startScalePct}%`}
                    min={84}
                    max={98}
                    step={1}
                    value={Math.max(84, Math.min(98, startScalePct))}
                    sweetStartPct={57}
                    sweetWidthPct={29}
                    inSweet={startScalePct >= 92 && startScalePct <= 96}
                    hint="Never grow from 0% — start near full size"
                    onChange={(v) => onUpdateConfig({ startScale: v / 100, antiPattern: false })}
                    onRelease={onReplay}
                  />

                  <SweetSlider
                    label="Faster exit"
                    valueText={exitBoostPct === 0 ? 'Same' : `${exitBoostPct}% faster`}
                    min={0}
                    max={45}
                    step={5}
                    value={exitBoostPct}
                    sweetStartPct={33}
                    sweetWidthPct={44}
                    inSweet={exitBoostPct >= 15 && exitBoostPct <= 35}
                    hint="Closing should feel crisper than opening"
                    onChange={(v) => onUpdateConfig({ exitSpeedBoost: 1 - v / 100 })}
                    onRelease={onReplay}
                  />

                  <SweetSlider
                    label="Press squish"
                    valueText={pressSquishPct === 0 ? 'Off' : `-${pressSquishPct}%`}
                    min={0}
                    max={7}
                    step={0.5}
                    value={pressSquishPct}
                    sweetStartPct={28}
                    sweetWidthPct={29}
                    inSweet={pressSquishPct >= 2 && pressSquishPct <= 4}
                    hint="Subtle squeeze when you press a button"
                    onChange={(v) => onUpdateConfig({ pressScale: Number((1 - v / 100).toFixed(3)) })}
                  />

                  <SweetSlider
                    label="Item stagger"
                    valueText={config.itemStaggerMs === 0 ? 'Off' : `${config.itemStaggerMs}ms`}
                    min={0}
                    max={50}
                    step={2}
                    value={config.itemStaggerMs}
                    sweetStartPct={24}
                    sweetWidthPct={42}
                    inSweet={config.itemStaggerMs >= 12 && config.itemStaggerMs <= 34}
                    hint="Gentle cascade as inner items appear"
                    onChange={(v) => onUpdateConfig({ itemStaggerMs: v })}
                    onRelease={onReplay}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'behavior' && (
          <div className="toggle-list">
            <ToggleRow
              label="Reduce motion"
              hint="Simple fade instead of spring movement"
              checked={config.reducedMotion}
              onChange={(v) => {
                onUpdateConfig({ reducedMotion: v });
                onReplay();
              }}
            />
            <ToggleRow
              label="Solid surface"
              hint="Turns off glass blur for higher contrast"
              checked={config.reducedTransparency}
              onChange={(v) => onUpdateConfig({ reducedTransparency: v })}
            />
          </div>
        )}

        {tab === 'test' && (
          <div className="test-cards">
            {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => (
              <button
                key={id}
                type="button"
                className={`test-card ${config.scenario === id ? 'is-active' : ''}`}
                onClick={() => onUpdateConfig({ scenario: id })}
              >
                <strong>{SCENARIOS[id].label}</strong>
                <span>{SCENARIOS[id].hint}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="engine-footer">
        <button
          type="button"
          className="engine-toggle"
          onClick={() => setShowEngine((v) => !v)}
          aria-expanded={showEngine}
        >
          <span>Engine &amp; MCP session</span>
          <span className="engine-chevron">{showEngine ? '▾' : '▸'}</span>
        </button>
        {showEngine && (
          <div className="engine-readout">
            <span>{collabConnected ? `MCP live (${roomId})` : `Room: ${roomId}`}</span>
            <span>{specimenState}</span>
            <span>{(wasmByteLength / 1024).toFixed(1)} KB</span>
          </div>
        )}
      </div>
    </aside>
  );
}

export function SweetSlider({
  label,
  valueText,
  min,
  max,
  step,
  value,
  sweetStartPct,
  sweetWidthPct,
  inSweet,
  leftLabel,
  rightLabel,
  hint,
  onChange,
  onRelease,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  sweetStartPct: number;
  sweetWidthPct: number;
  inSweet: boolean;
  leftLabel?: string;
  rightLabel?: string;
  hint?: string;
  onChange: (val: number) => void;
  onRelease?: () => void;
}) {
  return (
    <label className="slider-row">
      <div className="slider-top">
        <span>{label}</span>
        <strong className={inSweet ? 'is-sweet' : ''}>
          {inSweet && <i className="sweet-dot" aria-hidden="true" />}
          {valueText}
        </strong>
      </div>
      <div className="sweet-range-wrap">
        <span
          className="sweet-band"
          style={{ left: `${sweetStartPct}%`, width: `${sweetWidthPct}%` }}
          title="Recommended sweet spot"
          aria-hidden="true"
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onRelease}
          onKeyUp={onRelease}
        />
      </div>
      {(leftLabel || rightLabel) && (
        <div className="slider-ends">
          <span>{leftLabel}</span>
          <span>{rightLabel}</span>
        </div>
      )}
      {hint && <span className="control-hint">{hint}</span>}
    </label>
  );
}

export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <div className="toggle-copy">
        <span className="toggle-label">{label}</span>
        <span className="control-hint">{hint}</span>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="toggle-input"
      />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </label>
  );
}
