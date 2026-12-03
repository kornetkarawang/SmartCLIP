import type {
  AspectRatioPreset,
  CloudProjectRecord,
  CropKeyframe,
  CropMode,
  ExportPresetId,
  SubtitleStyle,
  SubtitleWord,
} from '../types/studio';

export interface ProjectDraftInput {
  id?: string;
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
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeProjectId(rawId?: string): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  const rand = Math.random().toString(36).slice(2, 8);
  return `clip-${Date.now()}-${rand}`;
}

export function validateProjectTitle(rawTitle: string): { valid: boolean; title: string; error?: string } {
  const trimmed = rawTitle.trim().slice(0, 120);
  if (!trimmed) {
    return { valid: false, title: '', error: 'Judul proyek wajib diisi.' };
  }
  return { valid: true, title: trimmed };
}

export function buildClipProjectPayload(input: ProjectDraftInput): CloudProjectRecord {
  const projectId = sanitizeProjectId(input.id);
  const titleCheck = validateProjectTitle(input.title);
  const safeTitle = titleCheck.valid ? titleCheck.title : 'Proyek SmartCLIP';
  const safeMediaName = (input.mediaName || 'Video.mp4').trim().slice(0, 180) || 'Video.mp4';

  const safeKeyframes: CropKeyframe[] = (input.keyframes || []).slice(0, 60).map((kf, idx) => {
    const item: CropKeyframe = {
      id: sanitizeProjectId(kf.id || `kf-${idx}`).slice(0, 64),
      time: clampNumber(kf.time, 0, 86400, 0),
      centerX: clampNumber(kf.centerX, 0, 1, 0.5),
      centerY: clampNumber(kf.centerY, 0, 1, 0.5),
      zoom: clampNumber(kf.zoom, 1, 3, 1),
      source: kf.source === 'ai' ? 'ai' : 'manual',
    };
    if (kf.label && typeof kf.label === 'string' && kf.label.trim()) {
      item.label = kf.label.trim().slice(0, 60);
    }
    return item;
  });

  const safeSubtitles: SubtitleWord[] = (input.subtitles || [])
    .slice(0, 400)
    .map((w, idx) => ({
      id: sanitizeProjectId(w.id || `sub-${idx}`).slice(0, 64),
      word: String(w.word || '').trim().slice(0, 80) || '...',
      start: clampNumber(w.start, 0, 86400, 0),
      end: clampNumber(w.end, 0.05, 86400, 0.4),
    }));

  const st = input.subtitleStyle;
  const safeStyle: SubtitleStyle = {
    template: st.template,
    wordsPerLine: Math.round(clampNumber(st.wordsPerLine, 1, 8, 3)),
    fontSize: clampNumber(st.fontSize, 12, 120, 42),
    yPosition: clampNumber(st.yPosition, 5, 95, 76),
    primaryColor: String(st.primaryColor || '#FFFFFF').slice(0, 40),
    accentColor: String(st.accentColor || '#2A9D8F').slice(0, 40),
    bgColor: String(st.bgColor || 'rgba(15, 23, 42, 0.72)').slice(0, 60),
    uppercase: Boolean(st.uppercase),
    strokeWidth: clampNumber(st.strokeWidth, 0, 10, 2),
  };

  return {
    id: projectId,
    ownerId: sanitizeProjectId(input.ownerId),
    title: safeTitle,
    mediaName: safeMediaName,
    mediaWidth: clampNumber(input.mediaWidth, 16, 16384, 1280),
    mediaHeight: clampNumber(input.mediaHeight, 16, 16384, 720),
    mediaDuration: clampNumber(input.mediaDuration, 0.1, 86400, 10),
    isDemo: Boolean(input.isDemo),
    aspectRatio: input.aspectRatio,
    cropMode: input.cropMode,
    manualCenterX: clampNumber(input.manualCenterX, 0, 1, 0.5),
    manualCenterY: clampNumber(input.manualCenterY, 0, 1, 0.5),
    manualZoom: clampNumber(input.manualZoom, 1, 3, 1),
    smoothing: clampNumber(input.smoothing, 0, 1, 0.75),
    deadzone: clampNumber(input.deadzone, 0, 0.5, 0.04),
    keyframes: safeKeyframes,
    subtitles: safeSubtitles,
    subtitlesEnabled: Boolean(input.subtitlesEnabled),
    subtitleStyle: safeStyle,
    exportPreset: String(input.exportPreset || 'tiktok-1080').slice(0, 40) as ExportPresetId,
  };
}

export function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function sortProjectsByRecent(projects: CloudProjectRecord[]): CloudProjectRecord[] {
  return [...projects].sort(
    (a, b) => extractTimestampMs(b.updatedAt) - extractTimestampMs(a.updatedAt)
  );
}
