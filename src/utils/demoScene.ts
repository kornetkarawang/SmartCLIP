import type { CropKeyframe, SubtitleWord } from '../types/studio';

export const DEMO_VIDEO_DURATION = 9.0;
export const DEMO_VIDEO_WIDTH = 1280;
export const DEMO_VIDEO_HEIGHT = 720;

/**
 * Computes deterministic subject center X (0..1) in the built-in demo scene
 * as the speaker walks from left to center to right across the studio stage.
 */
export function getDemoSubjectPosition(time: number): { x: number; y: number } {
  const t = Math.max(0, Math.min(DEMO_VIDEO_DURATION, time));
  const norm = t / DEMO_VIDEO_DURATION;
  // Smooth path: starts at 0.25 -> 0.52 -> 0.76 -> 0.50
  const x =
    0.5 +
    0.26 * Math.sin(norm * Math.PI * 2 - Math.PI * 0.45);
  const y = 0.44 + 0.02 * Math.sin(norm * Math.PI * 4);
  return { x, y };
}

/**
 * Draws a clean, deterministic 1280x720 landscape studio frame for the built-in
 * demo clip so users can test Smart Cropping, Keyframes, Subtitles, and Export immediately.
 */
export function drawDemoLandscapeFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number
) {
  ctx.save();

  // Studio cyclorama backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#18222f');
  bg.addColorStop(0.55, '#202e3e');
  bg.addColorStop(1, '#131a24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural studio wall panels
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    const px = (width / 6) * i;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height * 0.78);
    ctx.stroke();
  }

  // Soft floor horizon
  const floorGrad = ctx.createLinearGradient(0, height * 0.74, 0, height);
  floorGrad.addColorStop(0, '#17202b');
  floorGrad.addColorStop(1, '#0d131a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, height * 0.74, width, height * 0.26);

  // Studio desk / prop elements on left & right to emphasize landscape depth
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(width * 0.07, height * 0.58, width * 0.14, height * 0.16);
  ctx.fillRect(width * 0.79, height * 0.56, width * 0.14, height * 0.18);

  // Moving presenter subject
  const subject = getDemoSubjectPosition(time);
  const sx = subject.x * width;
  const sy = subject.y * height;

  // Soft rim spotlight behind subject
  const spot = ctx.createRadialGradient(sx, sy, 20, sx, sy, width * 0.24);
  spot.addColorStop(0, 'rgba(72, 169, 166, 0.34)');
  spot.addColorStop(1, 'rgba(72, 169, 166, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, width, height);

  // Presenter torso
  const headR = height * 0.09;
  ctx.fillStyle = '#2d6a6a';
  ctx.beginPath();
  ctx.roundRect(sx - headR * 1.35, sy + headR * 0.9, headR * 2.7, height * 0.28, 36);
  ctx.fill();

  // Presenter collar accent
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(sx - headR * 0.45, sy + headR * 0.9);
  ctx.lineTo(sx, sy + headR * 1.45);
  ctx.lineTo(sx + headR * 0.45, sy + headR * 0.9);
  ctx.closePath();
  ctx.fill();

  // Presenter head
  ctx.fillStyle = '#f2c6a0';
  ctx.beginPath();
  ctx.arc(sx, sy, headR, 0, Math.PI * 2);
  ctx.fill();

  // Hair silhouette
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(sx, sy - headR * 0.18, headR * 1.03, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();

  // Subtle animated talking mouth & glasses
  const mouthOpen = 3 + Math.abs(Math.sin(time * 11)) * 6;
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(sx, sy + headR * 0.38, headR * 0.22, mouthOpen, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx - headR * 0.32, sy - headR * 0.02, headR * 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx + headR * 0.32, sy - headR * 0.02, headR * 0.2, 0, Math.PI * 2);
  ctx.stroke();

  // Handheld mic / gesture indicator
  const waveY = sy + headR * 1.7 + Math.sin(time * 5) * 8;
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(sx + headR * 0.7, waveY, 10, 0, Math.PI * 2);
  ctx.fill();

  // Subtle timecode & framing guide markers in landscape corners
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText(`SAMPLE CLIP · ${time.toFixed(1)}s`, 28, 36);

  ctx.restore();
}

export const DEMO_INITIAL_KEYFRAMES: CropKeyframe[] = [
  { id: 'kf-demo-1', time: 0.0, centerX: 0.25, centerY: 0.46, zoom: 1.05, label: 'Pembicara', source: 'ai' },
  { id: 'kf-demo-2', time: 2.2, centerX: 0.52, centerY: 0.45, zoom: 1.08, label: 'Pembicara', source: 'ai' },
  { id: 'kf-demo-3', time: 4.5, centerX: 0.76, centerY: 0.46, zoom: 1.05, label: 'Pembicara', source: 'ai' },
  { id: 'kf-demo-4', time: 7.0, centerX: 0.56, centerY: 0.45, zoom: 1.08, label: 'Pembicara', source: 'ai' },
  { id: 'kf-demo-5', time: 9.0, centerX: 0.26, centerY: 0.46, zoom: 1.05, label: 'Pembicara', source: 'ai' },
];

export const DEMO_INITIAL_SUBTITLES: SubtitleWord[] = [
  { id: 'dw-1', word: 'Ubah', start: 0.2, end: 0.6 },
  { id: 'dw-2', word: 'video', start: 0.62, end: 1.05 },
  { id: 'dw-3', word: 'landscape', start: 1.08, end: 1.65 },
  { id: 'dw-4', word: 'jadi', start: 1.7, end: 2.05 },
  { id: 'dw-5', word: 'vertikal', start: 2.08, end: 2.65 },
  { id: 'dw-6', word: 'dalam', start: 2.9, end: 3.25 },
  { id: 'dw-7', word: 'hitungan', start: 3.28, end: 3.75 },
  { id: 'dw-8', word: 'detik!', start: 3.78, end: 4.3 },
  { id: 'dw-9', word: 'Subjek', start: 4.6, end: 5.05 },
  { id: 'dw-10', word: 'tetap', start: 5.08, end: 5.45 },
  { id: 'dw-11', word: 'di', start: 5.48, end: 5.7 },
  { id: 'dw-12', word: 'tengah', start: 5.72, end: 6.2 },
  { id: 'dw-13', word: 'dengan', start: 6.45, end: 6.85 },
  { id: 'dw-14', word: 'subtitle', start: 6.88, end: 7.45 },
  { id: 'dw-15', word: 'dinamis', start: 7.48, end: 8.05 },
  { id: 'dw-16', word: 'otomatis.', start: 8.08, end: 8.75 },
];
