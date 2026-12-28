import type { StudioConfig } from '../studioMeta';

export interface StudioPin {
  id: string;
  index: number;
  nx: number;
  ny: number;
  partId: string;
  sourceFile: string;
  partLabel: string;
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
  callout: AgentCallout | null;
  captureRequestId: string | null;
  lastCapture: MotionCaptureMeta | null;
}
