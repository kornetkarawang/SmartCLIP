import React, { useEffect, useRef } from 'react';
import {
  Scissors,
  Film,
  X,
  Trash2,
  Play,
  Loader2,
  Sparkles,
  ArrowLeftToLine,
  ArrowRightToLine,
  Layers,
} from 'lucide-react';
import type { CropKeyframe, SubtitleWord } from '../types/studio';

interface VideoTrackPanelProps {
  mediaName: string;
  duration: number;
  currentTime: number;
  isDemo: boolean;
  clipIn: number;
  clipOut: number;
  cutPoints: number[];
  keyframes: CropKeyframe[];
  subtitles: SubtitleWord[];
  onSeek: (t: number) => void;
  onTrimIn: (t: number) => void;
  onTrimOut: (t: number) => void;
  onMarkIn: () => void;
  onMarkOut: () => void;
  onAddCutAtPlayhead: () => void;
  onRemoveCut: (t: number) => void;
  onClearCuts: () => void;
  onClipSegment: (start: number, end: number) => void;
  onDetectActiveSpeaker: () => void;
  isDetectingSpeaker: boolean;
  speakerError: string | null;
  speakerNotice: string | null;
  isClipping: boolean;
  clipNotice: string | null;
}

const formatTime = (t: number) => {
  const c = Math.max(0, t);
  const mins = Math.floor(c / 60);
  const secs = (c % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${secs}`;
};

export const VideoTrackPanel: React.FC<VideoTrackPanelProps> = ({
  mediaName,
  duration,
  currentTime,
  isDemo,
  clipIn,
  clipOut,
  cutPoints,
  keyframes,
  subtitles,
  onSeek,
  onTrimIn,
  onTrimOut,
  onMarkIn,
  onMarkOut,
  onAddCutAtPlayhead,
  onRemoveCut,
  onClearCuts,
  onClipSegment,
  onDetectActiveSpeaker,
  isDetectingSpeaker,
  speakerError,
  speakerNotice,
  isClipping,
  clipNotice,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragModeRef = useRef<null | 'in' | 'out' | 'play'>(null);
  const actionsRef = useRef({ onSeek, onTrimIn, onTrimOut });
  actionsRef.current = { onSeek, onTrimIn, onTrimOut };

  const safeDuration = Math.max(0.1, duration);
  const pct = (t: number) => `${Math.max(0, Math.min(100, (t / safeDuration) * 100))}%`;

  const timeFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    return Number((frac * safeDuration).toFixed(2));
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const mode = dragModeRef.current;
      if (!mode) return;
      const t = timeFromClientX(e.clientX);
      if (mode === 'in') actionsRef.current.onTrimIn(t);
      else if (mode === 'out') actionsRef.current.onTrimOut(t);
      else actionsRef.current.onSeek(t);
    };
    const onUp = () => {
      dragModeRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  // Derived segments from In/Out + cut points within the region.
  const cutsInRange = cutPoints
    .filter((c) => c > clipIn + 0.2 && c < clipOut - 0.2)
    .sort((a, b) => a - b);
  const boundaries = [clipIn, ...cutsInRange, clipOut];
  const segments = boundaries
    .slice(0, -1)
    .map((start, i) => ({ start, end: boundaries[i + 1], index: i }));

  return (
    <div className="space-y-4">
      {/* Source header */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate" title={mediaName}>
          {mediaName}
        </span>
        <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
          {formatTime(duration)}
        </span>
      </div>

      {/* Track */}
      <div>
        <div
          ref={trackRef}
          onPointerDown={(e) => {
            dragModeRef.current = 'play';
            onSeek(timeFromClientX(e.clientX));
          }}
          className="relative h-12 w-full rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 overflow-hidden cursor-pointer touch-none select-none"
        >
          {/* Subtitle blocks (bottom strip) */}
          {subtitles.map((w) => (
            <div
              key={w.id}
              title={w.word}
              style={{ left: pct(w.start), width: `${Math.max(0.6, ((w.end - w.start) / safeDuration) * 100)}%` }}
              className="absolute bottom-1 h-2 rounded-sm bg-slate-400/50 dark:bg-slate-500/50 pointer-events-none"
            />
          ))}

          {/* Selected In/Out region */}
          <div
            className="absolute top-0 bottom-0 bg-[#2f6f75]/15 dark:bg-[#45939a]/20 pointer-events-none"
            style={{ left: pct(clipIn), width: `${Math.max(0, ((clipOut - clipIn) / safeDuration) * 100)}%` }}
          />

          {/* Out-of-region dim */}
          <div className="absolute top-0 bottom-0 left-0 bg-slate-300/40 dark:bg-black/40 pointer-events-none" style={{ width: pct(clipIn) }} />
          <div className="absolute top-0 bottom-0 right-0 bg-slate-300/40 dark:bg-black/40 pointer-events-none" style={{ width: `${Math.max(0, ((safeDuration - clipOut) / safeDuration) * 100)}%` }} />

          {/* Keyframe diamonds */}
          {keyframes.map((kf) => (
            <button
              key={kf.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSeek(kf.time);
              }}
              title={`Keyframe ${kf.time.toFixed(1)}s`}
              style={{ left: `calc(${pct(kf.time)} - 4px)` }}
              className="absolute top-1 z-20 w-2 h-2 rotate-45 rounded-[1px] bg-violet-500 border border-white/80 dark:border-slate-900 hover:scale-125 transition-transform"
            />
          ))}

          {/* Cut point ticks */}
          {cutsInRange.map((c) => (
            <button
              key={`cut-${c}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveCut(c);
              }}
              title={`Hapus cut di ${c.toFixed(1)}s`}
              style={{ left: `calc(${pct(c)} - 5px)` }}
              className="absolute top-0 bottom-0 z-30 w-2.5 flex items-center justify-center group"
            >
              <span className="w-px h-full bg-rose-500 group-hover:bg-rose-400" />
              <X className="w-2.5 h-2.5 text-rose-500 absolute -top-0 opacity-0 group-hover:opacity-100" />
            </button>
          ))}

          {/* Playhead */}
          <div className="absolute top-0 bottom-0 z-40 w-0.5 bg-amber-500 pointer-events-none" style={{ left: pct(currentTime) }} />

          {/* In handle */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              dragModeRef.current = 'in';
              onTrimIn(timeFromClientX(e.clientX));
            }}
            style={{ left: `calc(${pct(clipIn)} - 6px)` }}
            className="absolute top-0 bottom-0 z-50 w-3 cursor-ew-resize flex flex-col items-center"
            title="Tarik untuk Trim In"
          >
            <span className="flex-1 w-1 bg-[#2f6f75] dark:bg-[#45939a]" />
            <span className="w-3 h-3 rounded-sm bg-[#2f6f75] dark:bg-[#45939a]" />
          </div>

          {/* Out handle */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              dragModeRef.current = 'out';
              onTrimOut(timeFromClientX(e.clientX));
            }}
            style={{ left: `calc(${pct(clipOut)} - 6px)` }}
            className="absolute top-0 bottom-0 z-50 w-3 cursor-ew-resize flex flex-col items-center"
            title="Tarik untuk Trim Out"
          >
            <span className="flex-1 w-1 bg-amber-500" />
            <span className="w-3 h-3 rounded-sm bg-amber-500" />
          </div>
        </div>

        <div className="flex items-center justify-between mt-1 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
          <span>In {formatTime(clipIn)}</span>
          <span>{segments.length} segmen</span>
          <span>Out {formatTime(clipOut)}</span>
        </div>
      </div>

      {/* Cut / Trim actions */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onMarkIn}
          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeftToLine className="w-3.5 h-3.5" />
          Trim In
        </button>
        <button
          type="button"
          onClick={onMarkOut}
          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowRightToLine className="w-3.5 h-3.5" />
          Trim Out
        </button>
        <button
          type="button"
          onClick={onAddCutAtPlayhead}
          disabled={isDemo}
          title={isDemo ? 'Impor video nyata untuk Cut' : 'Potong di posisi playhead'}
          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] disabled:opacity-40"
        >
          <Scissors className="w-3.5 h-3.5" />
          Cut di Playhead
        </button>
        <button
          type="button"
          onClick={onClearCuts}
          disabled={cutPoints.length === 0}
          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Bersihkan Cut
        </button>
      </div>

      {/* Active Speaker detection */}
      <div className="pt-1 space-y-2 border-t border-slate-200/80 dark:border-slate-800">
        <button
          type="button"
          onClick={onDetectActiveSpeaker}
          disabled={isDemo || isDetectingSpeaker}
          title={isDemo ? 'Impor video nyata untuk deteksi pembicara' : 'Deteksi pembicara aktif & auto-reframe pada rentang In–Out'}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] disabled:opacity-50 transition-colors"
        >
          {isDetectingSpeaker ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Mendeteksi Pembicara Aktif...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Deteksi Pembicara Aktif (Auto-Reframe)
            </>
          )}
        </button>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Memotong & membingkai layar potrait mengikuti orang yang sedang berbicara,
          hanya pada rentang In–Out terpilih.
        </p>
        {speakerError && <p className="text-xs text-rose-600 dark:text-rose-400">{speakerError}</p>}
        {speakerNotice && !speakerError && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">{speakerNotice}</p>
        )}
      </div>

      {/* Segments */}
      <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Layers className="w-3.5 h-3.5 text-[#2f6f75] dark:text-[#45939a]" />
            Segmen (hasil Cut)
          </span>
          <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
            {segments.length}
          </span>
        </div>

        {isClipping && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin text-[#2f6f75]" />
            Merender klip ke Koleksi...
          </p>
        )}
        {clipNotice && !isClipping && (
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{clipNotice}</p>
        )}

        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {segments.map((seg) => (
            <div
              key={`seg-${seg.index}`}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80"
            >
              <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                #{seg.index + 1}
              </span>
              <span className="text-[11px] font-mono-tabular text-slate-700 dark:text-slate-200 shrink-0">
                {formatTime(seg.start)}–{formatTime(seg.end)}
              </span>
              <span className="text-[10px] text-slate-400 shrink-0">
                {(seg.end - seg.start).toFixed(1)}s
              </span>
              <div className="flex items-center gap-1 ml-auto">
                <button
                  type="button"
                  onClick={() => onSeek(seg.start)}
                  aria-label="Pratinjau segmen"
                  className="p-1 rounded text-slate-500 hover:text-[#2f6f75] dark:hover:text-[#5fb3ba]"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onClipSegment(seg.start, seg.end)}
                  disabled={isDemo || isClipping}
                  title="Render segmen ini ke Koleksi Clip"
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  <Film className="w-3 h-3" />
                  Ke Koleksi
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
