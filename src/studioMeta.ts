export type ScenarioId = 'standard' | 'worst-case' | 'touch' | 'busy';

export type PresetId = 'apple-fluid' | 'tactile-spring' | 'raycast-crisp' | 'anti-pattern';

/**
 * Single place to customize when cloning `studio-kit` for a new UI element
 * (e.g. Drawer, Navigation Bar, Action Button, Toast Stack, Dialog Sheet).
 */
export const STUDIO_META = {
  id: 'studio-kit',
  name: 'Studio Kit',
  elementSlug: 'sample-card',
  elementLabel: 'Sample Element',
  whisperHint: 'Click to toggle · Scroll to zoom · Drop a Pin for your AI agent',
} as const;

export interface StudioConfig {
  preset: PresetId;
  dampingRatio: number;
  response: number;
  startScale: number;
  exitSpeedBoost: number;
  pressScale: number;
  itemStaggerMs: number;
  materialBlurPx: number;
  slowMo: number;
  reducedMotion: boolean;
  reducedTransparency: boolean;
  antiPattern: boolean;
  scenario: ScenarioId;
}

export interface FeelPreset {
  id: PresetId;
  name: string;
  shortName: string;
  subtitle: string;
  patch: Partial<StudioConfig>;
}

export const FEEL_PRESETS: FeelPreset[] = [
  {
    id: 'apple-fluid',
    name: 'Apple Fluid',
    shortName: 'Fluid',
    subtitle: 'Smooth · 220ms · Emil sweet spot',
    patch: {
      preset: 'apple-fluid',
      dampingRatio: 1.0,
      response: 0.22,
      startScale: 0.94,
      exitSpeedBoost: 0.78,
      pressScale: 0.97,
      itemStaggerMs: 18,
      materialBlurPx: 4,
      antiPattern: false,
    },
  },
  {
    id: 'tactile-spring',
    name: 'Tactile Spring',
    shortName: 'Spring',
    subtitle: 'Bouncy · 280ms · playful pop',
    patch: {
      preset: 'tactile-spring',
      dampingRatio: 0.52,
      response: 0.28,
      startScale: 0.91,
      exitSpeedBoost: 0.78,
      pressScale: 0.95,
      itemStaggerMs: 22,
      materialBlurPx: 4,
      antiPattern: false,
    },
  },
  {
    id: 'raycast-crisp',
    name: 'Crisp Tool',
    shortName: 'Crisp',
    subtitle: 'Zero bounce · 150ms · fast',
    patch: {
      preset: 'raycast-crisp',
      dampingRatio: 1.0,
      response: 0.15,
      startScale: 0.96,
      exitSpeedBoost: 0.7,
      pressScale: 0.98,
      itemStaggerMs: 0,
      materialBlurPx: 2,
      antiPattern: false,
    },
  },
  {
    id: 'anti-pattern',
    name: 'Bad UI',
    shortName: 'Bad UI',
    subtitle: 'Slow 440ms · scale from 0 · sluggish',
    patch: {
      preset: 'anti-pattern',
      dampingRatio: 1.0,
      response: 0.44,
      startScale: 0.0,
      exitSpeedBoost: 1.0,
      pressScale: 1.0,
      itemStaggerMs: 45,
      materialBlurPx: 0,
      antiPattern: true,
    },
  },
];

export const DEFAULT_STUDIO_CONFIG: StudioConfig = {
  preset: 'apple-fluid',
  dampingRatio: 1.0,
  response: 0.22,
  startScale: 0.94,
  exitSpeedBoost: 0.78,
  pressScale: 0.97,
  itemStaggerMs: 18,
  materialBlurPx: 4,
  slowMo: 1.0,
  reducedMotion: false,
  reducedTransparency: false,
  antiPattern: false,
  scenario: 'standard',
};

export const SCENARIOS: Record<ScenarioId, { label: string; hint: string }> = {
  standard: { label: 'Normal', hint: 'Everyday balanced copy' },
  'worst-case': { label: 'Long & RTL', hint: 'Long strings, RTL, emoji, overflow stress' },
  touch: { label: 'Touch', hint: 'Larger 44px comfortable tap targets' },
  busy: { label: 'Colorful bg', hint: 'Vibrant backdrop behind frosted glass' },
};
