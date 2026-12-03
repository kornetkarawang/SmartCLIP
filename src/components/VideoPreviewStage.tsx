import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Upload,
  Eye,
  Columns2,
  Smartphone,
  Monitor,
  Film,
  Volume2,
  VolumeX,
  Scissors,
  Bookmark,
} from 'lucide-react';
import type {
  AspectRatioPreset,
  CropKeyframe,
  CropMode,
  SubtitleStyle,
  SubtitleWord,
  VideoMediaMeta,
} from '../types/studio';
import {
  aspectRatioToNumber,
  computeCropRect,
  interpolateCropAtTime,
} from '../utils/cropEngine';
import { getActiveSubtitleState, groupWordsIntoChunks } from '../utils/subtitleEngine';
import { drawSubtitleOnCanvas } from '../utils/canvasSubtitleRenderer';
import {
  DEMO_VIDEO_HEIGHT,
  DEMO_VIDEO_WIDTH,
  drawDemoLandscapeFrame,
} from '../utils/demoScene';

export type PreviewViewMode = 'split' | 'vertical' | 'source';

interface VideoPreviewStageProps {
  media: VideoMediaMeta;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isPlaying: boolean;
  onTogglePlay: () => void;
  currentTime: number;
  onSeek: (time: number) => void;
  aspectRatio: AspectRatioPreset;
  cropMode: CropMode;
  manualCrop: { centerX: number; centerY: number; zoom: number };
  onManualDragCrop: (centerX: number, centerY: number) => void;
  keyframes: CropKeyframe[];
  smoothing: number;
  subtitles: SubtitleWord[];
  subtitleStyle: SubtitleStyle;
  subtitlesEnabled: boolean;
  onImportFile: (file: File) => void;
  onLoadDemo: () => void;
  onMarkIn: () => void;
  onMarkOut: () => void;
  clipIn: number;
  clipOut: number;
  leftInset?: number;
  rightInset?: number;
}

export const VideoPreviewStage: React.FC<VideoPreviewStageProps> = ({
  media,
  videoRef,
  isPlaying,
  onTogglePlay,
  currentTime,
  onSeek,
  aspectRatio,
  cropMode,
  manualCrop,
  onManualDragCrop,
  keyframes,
  smoothing,
  subtitles,
  subtitleStyle,
  subtitlesEnabled,
  onImportFile,
  onLoadDemo,
  onMarkIn,
  onMarkOut,
  clipIn,
  clipOut,
  leftInset = 16,
  rightInset = 16,
}) => {
  const [viewMode, setViewMode] = useState<PreviewViewMode>('split');
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Preview audio control (applies to the hidden <video> element of imported files).
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
  }, [volume, muted, media.url, videoRef]);

  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const verticalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const demoBufferRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingCropRef = useRef(false);

  const chunks = React.useMemo(
    () => groupWordsIntoChunks(subtitles, subtitleStyle.wordsPerLine),
    [subtitles, subtitleStyle.wordsPerLine]
  );

  // Render preview canvases whenever time, crop, subtitles, or view mode updates
  useEffect(() => {
    const drawFrame = () => {
      const srcW = media.isDemo ? DEMO_VIDEO_WIDTH : media.width;
      const srcH = media.isDemo ? DEMO_VIDEO_HEIGHT : media.height;

      // Ensure offscreen buffer for demo frame
      if (media.isDemo) {
        if (!demoBufferRef.current) {
          demoBufferRef.current = document.createElement('canvas');
        }
        if (
          demoBufferRef.current.width !== DEMO_VIDEO_WIDTH ||
          demoBufferRef.current.height !== DEMO_VIDEO_HEIGHT
        ) {
          demoBufferRef.current.width = DEMO_VIDEO_WIDTH;
          demoBufferRef.current.height = DEMO_VIDEO_HEIGHT;
        }
        const dCtx = demoBufferRef.current.getContext('2d');
        if (dCtx) {
          drawDemoLandscapeFrame(dCtx, DEMO_VIDEO_WIDTH, DEMO_VIDEO_HEIGHT, currentTime);
        }
      }

      const activeCrop =
        cropMode === 'auto' && keyframes.length > 0
          ? interpolateCropAtTime(keyframes, currentTime, smoothing, manualCrop)
          : manualCrop;

      const rect = computeCropRect(
        srcW,
        srcH,
        aspectRatio,
        activeCrop.centerX,
        activeCrop.centerY,
        activeCrop.zoom
      );

      const imageSource: CanvasImageSource | null = media.isDemo
        ? demoBufferRef.current
        : videoRef.current && videoRef.current.readyState >= 2
        ? videoRef.current
        : null;

      // 1. Draw Source Landscape Canvas with Crop Frame Overlay
      const srcCanvas = sourceCanvasRef.current;
      if (srcCanvas && (viewMode === 'split' || viewMode === 'source')) {
        const sCtx = srcCanvas.getContext('2d');
        if (sCtx) {
          sCtx.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
          if (imageSource) {
            sCtx.drawImage(imageSource, 0, 0, srcCanvas.width, srcCanvas.height);
          } else {
            sCtx.fillStyle = '#11161d';
            sCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
          }

          // Map crop rect onto preview canvas coordinates
          const scaleX = srcCanvas.width / srcW;
          const scaleY = srcCanvas.height / srcH;
          const rx = rect.sx * scaleX;
          const ry = rect.sy * scaleY;
          const rw = rect.sw * scaleX;
          const rh = rect.sh * scaleY;

          // Dim outside-crop areas
          sCtx.fillStyle = 'rgba(10, 14, 20, 0.56)';
          sCtx.fillRect(0, 0, srcCanvas.width, ry);
          sCtx.fillRect(0, ry + rh, srcCanvas.width, srcCanvas.height - (ry + rh));
          sCtx.fillRect(0, ry, rx, rh);
          sCtx.fillRect(rx + rw, ry, srcCanvas.width - (rx + rw), rh);

          // Crisp crop guide frame
          sCtx.strokeStyle = cropMode === 'auto' ? '#4fb3ba' : '#f59e0b';
          sCtx.lineWidth = 2.5;
          sCtx.strokeRect(rx, ry, rw, rh);

          // Rule-of-thirds subtle lines inside crop box
          sCtx.strokeStyle = 'rgba(255,255,255,0.22)';
          sCtx.lineWidth = 1;
          sCtx.beginPath();
          sCtx.moveTo(rx + rw / 3, ry);
          sCtx.lineTo(rx + rw / 3, ry + rh);
          sCtx.moveTo(rx + (2 * rw) / 3, ry);
          sCtx.lineTo(rx + (2 * rw) / 3, ry + rh);
          sCtx.stroke();

          // Center focal crosshair
          const cx = rx + rw / 2;
          const cy = ry + rh / 2;
          sCtx.fillStyle = cropMode === 'auto' ? '#4fb3ba' : '#f59e0b';
          sCtx.beginPath();
          sCtx.arc(cx, cy, 5, 0, Math.PI * 2);
          sCtx.fill();
        }
      }

      // 2. Draw Vertical Output Preview Canvas with Subtitles
      const vCanvas = verticalCanvasRef.current;
      if (vCanvas && (viewMode === 'split' || viewMode === 'vertical')) {
        const vCtx = vCanvas.getContext('2d');
        if (vCtx) {
          vCtx.clearRect(0, 0, vCanvas.width, vCanvas.height);
          if (imageSource) {
            vCtx.drawImage(
              imageSource,
              rect.sx,
              rect.sy,
              rect.sw,
              rect.sh,
              0,
              0,
              vCanvas.width,
              vCanvas.height
            );
          } else {
            vCtx.fillStyle = '#11161d';
            vCtx.fillRect(0, 0, vCanvas.width, vCanvas.height);
          }

          if (subtitlesEnabled) {
            const subState = getActiveSubtitleState(chunks, currentTime);
            drawSubtitleOnCanvas(
              vCtx,
              vCanvas.width,
              vCanvas.height,
              subState,
              subtitleStyle
            );
          }

          // Optional TikTok / Reels Safe Zone guide
          if (showSafeZone) {
            vCtx.save();
            vCtx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
            vCtx.setLineDash([5, 5]);
            vCtx.lineWidth = 1.5;
            // Top UI margin (~12%), Bottom caption/nav (~18%), Right icons (~14%)
            const topM = vCanvas.height * 0.11;
            const bottomM = vCanvas.height * 0.82;
            const rightM = vCanvas.width * 0.85;
            vCtx.strokeRect(14, topM, rightM - 14, bottomM - topM);
            vCtx.restore();
          }
        }
      }
    };

    drawFrame();
  }, [
    media,
    currentTime,
    aspectRatio,
    cropMode,
    manualCrop,
    keyframes,
    smoothing,
    chunks,
    subtitleStyle,
    subtitlesEnabled,
    viewMode,
    showSafeZone,
    videoRef,
  ]);

  const updateCropFromPointer = (clientX: number, clientY: number) => {
    const canvas = sourceCanvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
    const ny = Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height));
    onManualDragCrop(Number(nx.toFixed(3)), Number(ny.toFixed(3)));
  };

  const handleSourcePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDraggingCropRef.current = true;
    updateCropFromPointer(e.clientX, e.clientY);

    const onMove = (ev: PointerEvent) => {
      if (isDraggingCropRef.current) {
        updateCropFromPointer(ev.clientX, ev.clientY);
      }
    };
    const onUp = () => {
      isDraggingCropRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onImportFile(file);
    }
  };

  const ratioNumber = aspectRatioToNumber(aspectRatio);
  const vCanvasWidth = 540;
  const vCanvasHeight = Math.round(vCanvasWidth / ratioNumber);

  const formatTime = (t: number) => {
    const mins = Math.floor(t / 60);
    const secs = (t % 60).toFixed(1).padStart(4, '0');
    return `${String(mins).padStart(2, '0')}:${secs}`;
  };

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
      style={{
        paddingLeft: `${leftInset}px`,
        paddingRight: `${rightInset}px`,
      }}
      className="relative flex-1 h-full flex flex-col items-center justify-between pt-16 pb-4 overflow-hidden select-none transition-[padding] duration-200"
    >
      {/* Hidden video element for real uploaded files */}
      {!media.isDemo && media.url && (
        <video
          ref={videoRef}
          src={media.url}
          playsInline
          crossOrigin="anonymous"
          className="hidden"
        />
      )}

      {/* Drag & drop overlay */}
      {isDraggingFile && (
        <div className="absolute inset-4 z-40 rounded-2xl border-2 border-dashed border-[#2f6f75] bg-[#2f6f75]/10 backdrop-blur-xs flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-8 h-8 text-[#2f6f75]" />
          <p className="font-display text-base font-semibold text-slate-800 dark:text-slate-100">
            Lepaskan video landscape untuk diimpor
          </p>
        </div>
      )}

      {/* Stage Sub-toolbar */}
      <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-2 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <Film className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-[160px]">
            {media.name}
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {media.width}×{media.height}
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
            {cropMode === 'auto' ? 'Auto AI Crop' : 'Manual Crop'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'split'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('vertical')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'vertical'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Vertikal
            </button>
            <button
              type="button"
              onClick={() => setViewMode('source')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'source'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Sumber
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSafeZone((v) => !v)}
            aria-pressed={showSafeZone}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              showSafeZone
                ? 'border-[#2f6f75]/40 bg-[#2f6f75]/10 text-[#265c61] dark:border-[#45939a]/40 dark:bg-[#45939a]/15 dark:text-[#7bc4cb]'
                : 'border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-400'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Safe Zone
          </button>

          {!media.isDemo && (
            <button
              type="button"
              onClick={onLoadDemo}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Video Demo
            </button>
          )}
        </div>
      </div>

      {/* Central Preview Stage */}
      <div className="flex-1 w-full max-w-5xl flex items-center justify-center gap-5 min-h-0 py-2">
        {(viewMode === 'split' || viewMode === 'source') && (
          <div className="flex flex-col items-center gap-2 min-w-0 flex-1 max-w-[540px]">
            <div className="relative w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 shadow-md">
              <canvas
                ref={sourceCanvasRef}
                data-testid="source-preview-canvas"
                width={640}
                height={360}
                onPointerDown={handleSourcePointerDown}
                className="block w-full h-auto max-h-[48vh] object-contain cursor-crosshair"
              />
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
              Sumber Landscape · Klik & geser frame untuk atur posisi crop
            </span>
          </div>
        )}

        {(viewMode === 'split' || viewMode === 'vertical') && (
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div className="relative rounded-2xl overflow-hidden border-2 border-slate-300/80 dark:border-slate-700 bg-black shadow-xl">
              <canvas
                ref={verticalCanvasRef}
                data-testid="vertical-preview-canvas"
                width={vCanvasWidth}
                height={vCanvasHeight}
                className="block h-[50vh] max-h-[480px] w-auto"
              />
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              Hasil {aspectRatio} · TikTok & Reels
            </span>
          </div>
        )}
      </div>

      {/* Playback & Interactive Timeline Scrubber */}
      <div className="w-full max-w-4xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#161b22]/90 backdrop-blur-md px-4 py-3 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSeek(Math.max(0, currentTime - 2))}
              aria-label="Mundur 2 detik"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Jeda video' : 'Putar video'}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] transition-colors"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Jeda
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Putar
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSeek(Math.min(media.duration, currentTime + 2))}
              aria-label="Maju 2 detik"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            <span className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />

            <button
              type="button"
              onClick={onMarkIn}
              aria-label="Tandai awal klip (Mark In)"
              title="Mark In (pintasan: I)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#2f6f75]/40 text-[#265c61] bg-[#2f6f75]/10 hover:bg-[#2f6f75]/20 dark:border-[#45939a]/40 dark:text-[#86cfd6] dark:bg-[#45939a]/15 dark:hover:bg-[#45939a]/25 transition-colors"
            >
              <Scissors className="w-3.5 h-3.5" />
              In
            </button>
            <button
              type="button"
              onClick={onMarkOut}
              aria-label="Tandai akhir klip (Mark Out)"
              title="Mark Out (pintasan: O)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-amber-400/50 text-amber-700 bg-amber-500/10 hover:bg-amber-500/20 dark:border-amber-500/40 dark:text-amber-300 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Out
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Volume control (enabled for imported videos with audio) */}
            <div className="flex items-center gap-1.5" title={media.isDemo ? 'Video demo tidak memiliki audio' : 'Volume pratinjau'}>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                disabled={media.isDemo}
                aria-label={muted ? 'Bunyikan audio' : 'Bisukan audio'}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                aria-label="Volume pratinjau"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                disabled={media.isDemo}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  setMuted(val === 0);
                }}
                className="w-16 accent-[#2f6f75] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              />
            </div>

            <div className="font-mono-tabular text-xs font-medium text-slate-700 dark:text-slate-200">
              {formatTime(currentTime)} <span className="text-slate-400">/</span>{' '}
              {formatTime(media.duration)}
            </div>
          </div>
        </div>

        {/* Timeline Track with Keyframes & Subtitles */}
        <div className="relative pt-1">
          <input
            type="range"
            aria-label="Timeline Video"
            min={0}
            max={Math.max(0.1, media.duration)}
            step={0.05}
            value={currentTime}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="w-full accent-[#2f6f75] cursor-pointer relative z-10"
          />

          {/* Visual tracks below scrubber */}
          <div className="relative h-6 mt-1 rounded bg-slate-100 dark:bg-slate-900 overflow-hidden border border-slate-200/70 dark:border-slate-800">
            {/* Mark In / Mark Out selection band */}
            <div
              className="absolute top-0 bottom-0 bg-[#2f6f75]/15 dark:bg-[#45939a]/20 pointer-events-none"
              style={{
                left: `${(clipIn / Math.max(0.1, media.duration)) * 100}%`,
                width: `${(Math.max(0, clipOut - clipIn) / Math.max(0.1, media.duration)) * 100}%`,
              }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#2f6f75] dark:bg-[#45939a] pointer-events-none"
              style={{ left: `${(clipIn / Math.max(0.1, media.duration)) * 100}%` }}
              title={`In ${clipIn.toFixed(1)}s`}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-amber-500 pointer-events-none"
              style={{ left: `${(clipOut / Math.max(0.1, media.duration)) * 100}%` }}
              title={`Out ${clipOut.toFixed(1)}s`}
            />

            {/* Subtitle word blocks */}
            {subtitles.map((w) => {
              const leftPct = (w.start / Math.max(0.1, media.duration)) * 100;
              const widthPct = Math.max(
                0.8,
                ((w.end - w.start) / Math.max(0.1, media.duration)) * 100
              );
              return (
                <div
                  key={w.id}
                  title={w.word}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className="absolute top-2.5 bottom-0.5 rounded-xs bg-[#2f6f75]/45 dark:bg-[#45939a]/45"
                />
              );
            })}

            {/* Crop Keyframe diamonds */}
            {keyframes.map((kf) => {
              const leftPct = (kf.time / Math.max(0.1, media.duration)) * 100;
              return (
                <button
                  key={kf.id}
                  type="button"
                  onClick={() => onSeek(kf.time)}
                  title={`Keyframe ${kf.time.toFixed(1)}s`}
                  aria-label={`Lompat ke keyframe ${kf.time.toFixed(1)} detik`}
                  style={{ left: `calc(${leftPct}% - 5px)` }}
                  className="absolute top-1 z-20 w-2.5 h-2.5 rotate-45 rounded-[2px] bg-violet-500 border border-white/80 shadow-sm hover:scale-125 hover:bg-violet-400 transition-transform dark:border-slate-900"
                />
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
};
