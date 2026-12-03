export type CropMode = 'auto' | 'manual';

export type AspectRatioPreset = '9:16' | '4:5' | '1:1' | '16:9';

export interface CropKeyframe {
  id: string;
  time: number;
  centerX: number; // 0.0 to 1.0 normalized
  centerY: number; // 0.0 to 1.0 normalized
  zoom: number;    // 1.0 to 2.5
  label?: string;
  source: 'ai' | 'manual';
}

export interface SubtitleWord {
  id: string;
  word: string;
  start: number;
  end: number;
}

export type SubtitleTemplateId =
  | 'word-highlight'
  | 'pop-word'
  | 'karaoke-sweep'
  | 'hormozi-bold'
  | 'neon-pulse'
  | 'minimal-editorial'
  | 'boxed-dual'
  | 'typewriter-bounce';

export interface SubtitleStyle {
  template: SubtitleTemplateId;
  wordsPerLine: number;
  fontSize: number;
  yPosition: number; // percentage from top (15..88)
  primaryColor: string;
  accentColor: string;
  bgColor: string;
  uppercase: boolean;
  strokeWidth: number;
}

export type ExportPresetId =
  | 'tiktok-1080'
  | 'reels-1080'
  | 'shorts-1080'
  | 'hd-720'
  | 'ultra-2k';

export interface ExportPreset {
  id: ExportPresetId;
  name: string;
  platform: string;
  width: number;
  height: number;
  fps: 30 | 60;
  bitrateMbps: number;
  aspect: AspectRatioPreset;
  note: string;
}

export interface ExportSettings {
  preset: ExportPresetId;
  width: number;
  height: number;
  fps: 30 | 60;
  bitrateMbps: number;
  burnSubtitles: boolean;
  includeAudio: boolean;
}

export interface AiProviderConfig {
  provider: 'gemini' | 'openai';
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiVisionModel: string;
  openaiVisionFallbacks: string[];
  openaiTranscriptionModel: string;
  openaiTranscriptionFallbacks: string[];
  fetchedModels: string[];
  fallbackToGemini: boolean;
  geminiVisionModel: string;
  language: 'id' | 'en' | 'auto';
}

export interface VideoMediaMeta {
  name: string;
  url: string;
  duration: number;
  width: number;
  height: number;
  isDemo: boolean;
}

export type WindowId = 'crop' | 'subtitles' | 'export' | 'ai-settings' | 'projects' | 'clips' | 'track';

export interface FloatingWindowState {
  id: WindowId;
  title: string;
  open: boolean;
  minimized: boolean;
  x: number;
  y: number;
  width: number;
  zIndex: number;
  dockEdge?: 'left' | 'right';
  movedByUser?: boolean;
}

export interface WorkspaceUser {
  id: string;
  email: string;
  displayName: string;
  createdAt?: number;
}

export interface CloudProjectRecord {
  id: string;
  ownerId: string;
  title: string;
  mediaName: string;
  mediaWidth: number;
  mediaHeight: number;
  mediaDuration: number;
  isDemo: boolean;
  aspectRatio: AspectRatioPreset;
  cropMode: CropMode;
  manualCenterX: number;
  manualCenterY: number;
  manualZoom: number;
  smoothing: number;
  deadzone: number;
  keyframes: CropKeyframe[];
  subtitles: SubtitleWord[];
  subtitlesEnabled: boolean;
  subtitleStyle: SubtitleStyle;
  exportPreset: ExportPresetId;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Snapshot of the editing settings that produced a clip, so it can be
// re-opened in the editor for further refinement ("menunggu editing selanjutnya").
export interface ClipSettingsSnapshot {
  aspectRatio: AspectRatioPreset;
  cropMode: CropMode;
  manualCrop: { centerX: number; centerY: number; zoom: number };
  smoothing: number;
  deadzone: number;
  keyframes: CropKeyframe[];
  subtitles: SubtitleWord[];
  subtitlesEnabled: boolean;
  subtitleStyle: SubtitleStyle;
  exportSettings: ExportSettings;
}

// A rendered vertical clip extracted from a chosen source timeframe.
export interface ClipRecord {
  id: string;
  title: string;
  createdAt: number;
  sourceName: string;
  // Absolute source window in seconds.
  clipStart: number;
  clipEnd: number;
  duration: number;
  // Rendered output (in-memory object URL, valid for this session).
  videoUrl: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  sizeMb: number;
  snapshot: ClipSettingsSnapshot;
}

