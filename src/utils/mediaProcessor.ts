import type {
  AspectRatioPreset,
  CropKeyframe,
  CropMode,
  ExportSettings,
  SubtitleStyle,
  SubtitleWord,
} from '../types/studio';
import { computeCropRect, interpolateCropAtTime } from './cropEngine';
import { groupWordsIntoChunks, getActiveSubtitleState } from './subtitleEngine';
import { drawSubtitleOnCanvas } from './canvasSubtitleRenderer';
import { drawDemoLandscapeFrame, DEMO_VIDEO_WIDTH, DEMO_VIDEO_HEIGHT } from './demoScene';

export interface SampledFrame {
  time: number;
  imageBase64: string;
  mimeType: string;
}

/**
 * Samples evenly spaced frames from either a real <video> element or the demo scene
 * so the AI Smart Cropper can track the primary subject over time.
 */
export async function sampleFramesForTracking(
  videoEl: HTMLVideoElement | null,
  isDemo: boolean,
  duration: number,
  sampleCount: number = 8,
  regionStart = 0,
  regionEnd = duration
): Promise<SampledFrame[]> {
  const count = Math.max(2, Math.min(16, sampleCount));
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak tersedia.');

  const frames: SampledFrame[] = [];
  const safeDuration = Math.max(0.5, duration);
  const rStart = Math.max(0, Math.min(regionStart, safeDuration));
  const rEnd = Math.max(rStart + 0.1, Math.min(regionEnd, safeDuration));
  const span = rEnd - rStart;

  if (isDemo || !videoEl) {
    for (let i = 0; i < count; i++) {
      const time = rStart + (span * i) / Math.max(1, count - 1);
      drawDemoLandscapeFrame(ctx, canvas.width, canvas.height, time);
      frames.push({
        time: Number(time.toFixed(2)),
        imageBase64: canvas.toDataURL('image/jpeg', 0.78),
        mimeType: 'image/jpeg',
      });
    }
    return frames;
  }

  const prevTime = videoEl.currentTime;
  const wasPaused = videoEl.paused;
  if (!wasPaused) videoEl.pause();

  for (let i = 0; i < count; i++) {
    const time = Math.min(rEnd, rStart + (span * i) / Math.max(1, count - 1));
    await seekVideo(videoEl, time);
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    frames.push({
      time: Number(time.toFixed(2)),
      imageBase64: canvas.toDataURL('image/jpeg', 0.78),
      mimeType: 'image/jpeg',
    });
  }

  await seekVideo(videoEl, prevTime);
  return frames;
}

function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(video.duration || time, time));
    if (Math.abs(video.currentTime - clamped) < 0.03) {
      resolve();
      return;
    }
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = clamped;
    setTimeout(() => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    }, 1200);
  });
}

/**
 * Extracts mono 16kHz WAV audio from an uploaded video File using Web Audio API.
 * Falls back cleanly if the video has no audio track.
 */
export async function extractAudioWavBase64(
  file: File,
  maxSeconds: number = 90
): Promise<{ audioBase64: string; mimeType: string }> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const clippedDur = Math.min(decoded.duration, maxSeconds);
    const frameCount = Math.max(1, Math.floor(clippedDur * targetRate));
    const offline = new OfflineAudioContext(1, frameCount, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const pcm = rendered.getChannelData(0);
    const wavBytes = encodePcmToWav(pcm, targetRate);
    const base64 = uint8ToBase64(wavBytes);
    return { audioBase64: base64, mimeType: 'audio/wav' };
  } finally {
    await ctx.close();
  }
}

function encodePcmToWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export interface RenderVerticalOptions {
  videoEl: HTMLVideoElement | null;
  isDemo: boolean;
  duration: number;
  sourceWidth: number;
  sourceHeight: number;
  aspectRatio: AspectRatioPreset;
  cropMode: CropMode;
  manualCrop: { centerX: number; centerY: number; zoom: number };
  keyframes: CropKeyframe[];
  smoothing: number;
  subtitles: SubtitleWord[];
  subtitleStyle: SubtitleStyle;
  exportSettings: ExportSettings;
  onProgress: (pct: number) => void;
  signal?: AbortSignal;
  // Optional source window to render. Defaults to the full clip [0, duration].
  // Used by the "Clip & Save" feature to export only a selected timeframe.
  clipStart?: number;
  clipEnd?: number;
}

export interface RenderVerticalResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
}

export function pickSupportedVideoMimeType(): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

/**
 * Renders the vertical cropped video with burned-in dynamic subtitles directly in-browser
 * using Canvas 2D + MediaRecorder.
 */
export async function renderVerticalVideo(
  opts: RenderVerticalOptions
): Promise<RenderVerticalResult> {
  const {
    videoEl,
    isDemo,
    duration,
    sourceWidth,
    sourceHeight,
    aspectRatio,
    cropMode,
    manualCrop,
    keyframes,
    smoothing,
    subtitles,
    subtitleStyle,
    exportSettings,
    onProgress,
    signal,
  } = opts;

  // Rendered source window (defaults to the full clip for normal export).
  const windowStart = Math.max(0, Math.min(Number(opts.clipStart) || 0, duration));
  const windowEnd = Math.max(
    windowStart + 0.05,
    Math.min(Number.isFinite(opts.clipEnd as number) ? (opts.clipEnd as number) : duration, duration)
  );
  const windowSpan = Math.max(0.05, windowEnd - windowStart);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = exportSettings.width;
  outCanvas.height = exportSettings.height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Gagal membuat canvas render.');

  const demoCanvas = document.createElement('canvas');
  demoCanvas.width = DEMO_VIDEO_WIDTH;
  demoCanvas.height = DEMO_VIDEO_HEIGHT;
  const demoCtx = demoCanvas.getContext('2d');

  const chunks = groupWordsIntoChunks(subtitles, subtitleStyle.wordsPerLine);
  const { mimeType, extension } = pickSupportedVideoMimeType();

  const stream = outCanvas.captureStream(exportSettings.fps);

  // Attach audio track from video element if available & requested
  let audioCtx: AudioContext | null = null;
  if (!isDemo && videoEl && exportSettings.includeAudio) {
    try {
      const capStream = (videoEl as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
      if (capStream) {
        capStream.getAudioTracks().forEach((track) => stream.addTrack(track));
      }
    } catch {
      // Audio capture unsupported on some browsers; continue video-only cleanly
    }
  } else if (isDemo && exportSettings.includeAudio && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 220;
      gain.gain.value = 0.008; // subtle ambient bed for valid audio stream
      osc.connect(gain);
      gain.connect(dest);
      osc.start();
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // Ignore if AudioContext cannot start
    }
  }

  const recordedBlobs: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: exportSettings.bitrateMbps * 1_000_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) recordedBlobs.push(ev.data);
  };

  const stoppedPromise = new Promise<RenderVerticalResult>((resolve, reject) => {
    recorder.onstop = () => {
      audioCtx?.close().catch(() => {});
      const blob = new Blob(recordedBlobs, { type: mimeType });
      resolve({ blob, mimeType, extension });
    };
    recorder.onerror = () => {
      audioCtx?.close().catch(() => {});
      reject(new Error('Terjadi kesalahan saat merekam output render.'));
    };
  });

  const drawFrameAt = (t: number) => {
    const activeCrop =
      cropMode === 'auto' && keyframes.length > 0
        ? interpolateCropAtTime(keyframes, t, smoothing, manualCrop)
        : manualCrop;

    const srcW = isDemo ? DEMO_VIDEO_WIDTH : sourceWidth;
    const srcH = isDemo ? DEMO_VIDEO_HEIGHT : sourceHeight;
    const rect = computeCropRect(
      srcW,
      srcH,
      aspectRatio,
      activeCrop.centerX,
      activeCrop.centerY,
      activeCrop.zoom
    );

    outCtx.fillStyle = '#000000';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    if (isDemo && demoCtx) {
      drawDemoLandscapeFrame(demoCtx, DEMO_VIDEO_WIDTH, DEMO_VIDEO_HEIGHT, t);
      outCtx.drawImage(
        demoCanvas,
        rect.sx,
        rect.sy,
        rect.sw,
        rect.sh,
        0,
        0,
        outCanvas.width,
        outCanvas.height
      );
    } else if (videoEl) {
      outCtx.drawImage(
        videoEl,
        rect.sx,
        rect.sy,
        rect.sw,
        rect.sh,
        0,
        0,
        outCanvas.width,
        outCanvas.height
      );
    }

    if (exportSettings.burnSubtitles) {
      const subState = getActiveSubtitleState(chunks, t);
      drawSubtitleOnCanvas(outCtx, outCanvas.width, outCanvas.height, subState, subtitleStyle);
    }
  };

  recorder.start(200);

  if (!isDemo && videoEl) {
    const prevMuted = videoEl.muted;
    const prevTime = videoEl.currentTime;
    videoEl.muted = true;
    await seekVideo(videoEl, windowStart);
    await videoEl.play();

    await new Promise<void>((resolve, reject) => {
      let rafId = 0;
      const tick = () => {
        if (signal?.aborted) {
          cancelAnimationFrame(rafId);
          videoEl.pause();
          reject(new Error('Render dibatalkan oleh pengguna.'));
          return;
        }
        const t = videoEl.currentTime;
        drawFrameAt(t);
        onProgress(Math.min(99, Math.round(((t - windowStart) / windowSpan) * 100)));

        if (videoEl.ended || t >= windowEnd - 0.04) {
          cancelAnimationFrame(rafId);
          videoEl.pause();
          resolve();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }).finally(() => {
      videoEl.muted = prevMuted;
      videoEl.currentTime = prevTime;
    });
  } else {
    // Demo scene real-time paced render loop (honoring the clip window)
    const startMs = performance.now();
    await new Promise<void>((resolve, reject) => {
      const step = () => {
        if (signal?.aborted) {
          reject(new Error('Render dibatalkan oleh pengguna.'));
          return;
        }
        const elapsed = (performance.now() - startMs) / 1000;
        const t = Math.min(windowEnd, windowStart + elapsed);
        drawFrameAt(t);
        onProgress(Math.min(99, Math.round((elapsed / windowSpan) * 100)));
        if (elapsed >= windowSpan) {
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  onProgress(100);
  recorder.stop();
  return stoppedPromise;
}
