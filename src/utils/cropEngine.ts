import type { AspectRatioPreset, CropKeyframe } from '../types/studio';

export interface SourceCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface InterpolatedCrop {
  centerX: number;
  centerY: number;
  zoom: number;
  activeLabel?: string;
}

export function aspectRatioToNumber(aspect: AspectRatioPreset): number {
  switch (aspect) {
    case '9:16':
      return 9 / 16;
    case '4:5':
      return 4 / 5;
    case '1:1':
      return 1;
    case '16:9':
      return 16 / 9;
  }
}

/**
 * Computes exact pixel crop rectangle in source video dimensions,
 * clamped strictly inside [0, sourceWidth] x [0, sourceHeight].
 */
export function computeCropRect(
  sourceWidth: number,
  sourceHeight: number,
  targetAspect: AspectRatioPreset,
  centerX: number,
  centerY: number,
  zoom: number = 1
): SourceCropRect {
  const safeW = Math.max(1, sourceWidth);
  const safeH = Math.max(1, sourceHeight);
  const safeZoom = Math.max(1, Math.min(3, Number.isFinite(zoom) ? zoom : 1));
  const targetRatio = aspectRatioToNumber(targetAspect);
  const sourceRatio = safeW / safeH;

  let baseSw: number;
  let baseSh: number;

  if (sourceRatio >= targetRatio) {
    // Source is wider than target (typical landscape 16:9 -> vertical 9:16)
    baseSh = safeH;
    baseSw = safeH * targetRatio;
  } else {
    // Source is taller or narrower than target
    baseSw = safeW;
    baseSh = safeW / targetRatio;
  }

  const sw = Math.min(safeW, baseSw / safeZoom);
  const sh = Math.min(safeH, baseSh / safeZoom);

  const clampedCx = Math.max(0, Math.min(1, Number.isFinite(centerX) ? centerX : 0.5));
  const clampedCy = Math.max(0, Math.min(1, Number.isFinite(centerY) ? centerY : 0.5));

  const idealX = clampedCx * safeW - sw / 2;
  const idealY = clampedCy * safeH - sh / 2;

  const sx = Math.max(0, Math.min(safeW - sw, idealX));
  const sy = Math.max(0, Math.min(safeH - sh, idealY));

  return {
    sx: Math.round(sx * 100) / 100,
    sy: Math.round(sy * 100) / 100,
    sw: Math.round(sw * 100) / 100,
    sh: Math.round(sh * 100) / 100,
  };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Applies a deadzone stabilization filter to AI-tracked keyframes so subtle
 * frame-to-frame detection noise doesn't cause camera shake.
 */
export function applyDeadzoneFilter(
  keyframes: CropKeyframe[],
  deadzone: number = 0.04
): CropKeyframe[] {
  if (keyframes.length <= 1) return keyframes;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  const result: CropKeyframe[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i++) {
    const prev = result[result.length - 1];
    const curr = sorted[i];
    const dx = Math.abs(curr.centerX - prev.centerX);
    const dy = Math.abs(curr.centerY - prev.centerY);

    if (dx < deadzone && dy < deadzone && curr.source === 'ai') {
      result.push({
        ...curr,
        centerX: prev.centerX,
        centerY: prev.centerY,
      });
    } else {
      result.push({ ...curr });
    }
  }
  return result;
}

/**
 * Smoothly interpolates crop center & zoom at any timestamp.
 * Smoothing (0..1) blends cubic easing with linear interpolation.
 */
export function interpolateCropAtTime(
  keyframes: CropKeyframe[],
  time: number,
  smoothing: number = 0.75,
  fallbackCenter: { centerX: number; centerY: number; zoom: number } = {
    centerX: 0.5,
    centerY: 0.5,
    zoom: 1,
  }
): InterpolatedCrop {
  if (!keyframes || keyframes.length === 0) {
    return fallbackCenter;
  }

  const sorted = [...keyframes].sort((a, b) => a.time - b.time);

  if (time <= sorted[0].time) {
    return {
      centerX: sorted[0].centerX,
      centerY: sorted[0].centerY,
      zoom: sorted[0].zoom,
      activeLabel: sorted[0].label,
    };
  }

  const last = sorted[sorted.length - 1];
  if (time >= last.time) {
    return {
      centerX: last.centerX,
      centerY: last.centerY,
      zoom: last.zoom,
      activeLabel: last.label,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const linearT = Math.max(0, Math.min(1, (time - a.time) / span));
      const easedT = easeInOutCubic(linearT);
      const blend = Math.max(0, Math.min(1, smoothing));
      const t = linearT * (1 - blend) + easedT * blend;

      return {
        centerX: a.centerX + (b.centerX - a.centerX) * t,
        centerY: a.centerY + (b.centerY - a.centerY) * t,
        zoom: a.zoom + (b.zoom - a.zoom) * t,
        activeLabel: t < 0.5 ? a.label : b.label,
      };
    }
  }

  return fallbackCenter;
}
