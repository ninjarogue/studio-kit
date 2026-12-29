import type { StudioConfig } from '../studioMeta';

export interface StudioPin {
  id: string;
  index: number;
  /** Viewport normalized coords (0..1) */
  nx: number;
  ny: number;
  /** Semantic target ID (e.g. "trigger-btn" or "mockup:warm-atelier") */
  partId: string;
  sourceFile: string;
  partLabel: string;
  /** If pinned on a visual mockup, exact image-relative coords (0..1) */
  mockupId?: string;
  mockupX?: number;
  mockupY?: number;
  note: string;
  createdAt: number;
  resolved: boolean;
}

export interface StudioVariation {
  id: string;
  label: string;
  note: string;
  author: string;
  configPatch: Partial<StudioConfig>;
  createdAt: number;
}

export interface StudioMockup {
  id: string;
  label: string;
  note: string;
  author: string;
  mime: string;
  bytes: number;
  createdAt: number;
}

export type MockupViewMode = 'off' | 'solo' | 'ghost';

export interface MockupViewState {
  activeMockupId: string | null;
  mode: MockupViewMode;
  ghostOpacity: number;
}

export interface AgentCallout {
  partId: string;
  label: string;
  note: string;
  createdAt: number;
}

export interface MotionCaptureMeta {
  id: string;
  createdAt: number;
  durationMs: number;
  frameCount: number;
  hasVideo: boolean;
  hasFilmstrip: boolean;
  videoBytes: number;
  filmstripBytes: number;
  configSummary: string;
}

export interface CollabRoomState {
  roomId: string;
  updatedAt: number;
  config: StudioConfig;
  zoom: number;
  specimenState: string;
  pins: StudioPin[];
  variations: StudioVariation[];
  activeVariationId: string | null;
  acceptedVariationId: string | null;
  mockups: StudioMockup[];
  mockupView: MockupViewState;
  callout: AgentCallout | null;
  captureRequestId: string | null;
  lastCapture: MotionCaptureMeta | null;
}
