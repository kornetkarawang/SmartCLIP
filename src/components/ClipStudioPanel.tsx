import React from 'react';
import {
  Scissors,
  Download,
  Trash2,
  Loader2,
  Square,
  Clock,
  Play,
  RotateCcw,
  Film,
  Layers,
} from 'lucide-react';
import type { ClipRecord } from '../types/studio';

interface ClipStudioPanelProps {
  mediaName: string;
  duration: number;
  currentTime: number;
  isDemo: boolean;
  clipStart: number;
  clipDuration: number;
  onChangeClipStart: (v: number) => void;
  onChangeClipDuration: (v: number) => void;
  onMarkIn: () => void;
  onMarkOut: () => void;
  onSeek: (t: number) => void;
  isClipping: boolean;
  clipProgress: number;
  clipError: string | null;
  clipNotice: string | null;
  onCreateClip: () => void;
  onCancelClip: () => void;
  clips: ClipRecord[];
  onDeleteClip: (id: string) => void;
  onLoadClipToEditor: (clip: ClipRecord) => void;
}

const formatTime = (t: number) => {
  const clamped = Math.max(0, t);
  const mins = Math.floor(clamped / 60);
  const secs = (clamped % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${secs}`;
};

export const ClipStudioPanel: React.FC<ClipStudioPanelProps> = ({
  mediaName,
  duration,
  currentTime,
  isDemo,
  clipStart,
  clipDuration,
  onChangeClipStart,
  onChangeClipDuration,
  onMarkIn,
  onMarkOut,
  onSeek,
  isClipping,
  clipProgress,
  clipError,
  clipNotice,
  onCreateClip,
  onCancelClip,
  clips,
  onDeleteClip,
  onLoadClipToEditor,
}) => {
  const clipEnd = Math.min(duration, clipStart + clipDuration);
  const spanPct = (v: number) => `${(v / Math.max(0.1, duration)) * 100}%`;

  return (
    <div className="space-y-4">
      {/* ---- Clip range selection ---- */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Scissors className="w-3.5 h-3.5 text-[#2f6f75] dark:text-[#45939a]" />
          Rentang Klip
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed truncate" title={mediaName}>
          Sumber: {mediaName}
        </p>

        {/* Visual window over the full timeline */}
        <div className="relative h-6 mt-1 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 overflow-hidden">
          <div
            className="absolute top-0 bottom-0 bg-[#2f6f75]/35 dark:bg-[#45939a]/35 border-x border-[#2f6f75] dark:border-[#45939a]"
            style={{ left: spanPct(clipStart), width: spanPct(clipEnd - clipStart) }}
          />
          <div
            className="absolute top-0 bottom-0 w-px bg-amber-500"
            style={{ left: spanPct(currentTime) }}
            title="Playhead"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="clip-start" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Mulai (detik)
            </label>
            <input
              id="clip-start"
              type="number"
              min={0}
              max={Math.max(0, duration - 0.5)}
              step={0.1}
              value={Number(clipStart.toFixed(2))}
              onChange={(e) => onChangeClipStart(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="clip-duration" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Durasi (detik)
            </label>
            <input
              id="clip-duration"
              type="number"
              min={0.5}
              max={Math.max(0.5, duration - clipStart)}
              step={0.5}
              value={Number(clipDuration.toFixed(2))}
              onChange={(e) => onChangeClipDuration(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
          <span>
            {formatTime(clipStart)} → {formatTime(clipEnd)}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {clipDuration.toFixed(1)}s
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onMarkIn}
            title="Tandai titik awal (In) di playhead — pintasan: I"
            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Scissors className="w-3 h-3" />
            Mark In
          </button>
          <button
            type="button"
            onClick={onMarkOut}
            title="Tandai titik akhir (Out) di playhead — pintasan: O"
            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Film className="w-3 h-3" />
            Mark Out
          </button>
          <button
            type="button"
            onClick={() => onSeek(clipStart)}
            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Play className="w-3 h-3" />
            Pratinjau
          </button>
        </div>
      </div>

      {/* ---- Create clip action ---- */}
      <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
        {isClipping ? (
          <>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2f6f75]" />
                Membuat klip...
              </span>
              <span className="font-mono-tabular font-semibold">{clipProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#2f6f75] dark:bg-[#45939a] transition-all duration-150"
                style={{ width: `${clipProgress}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onCancelClip}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
            >
              <Square className="w-3.5 h-3.5" />
              Batalkan
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onCreateClip}
            disabled={isDemo}
            title={isDemo ? 'Impor video nyata untuk membuat klip' : undefined}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Scissors className="w-4 h-4" />
            Clip & Simpan ke Koleksi
          </button>
        )}

        {isDemo && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-relaxed">
            Impor video nyata terlebih dahulu untuk membuat klip (video demo tidak dapat di-clip).
          </p>
        )}
        {clipError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">{clipError}</p>
        )}
        {clipNotice && !clipError && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed">{clipNotice}</p>
        )}
      </div>

      {/* ---- Collection ---- */}
      <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Layers className="w-3.5 h-3.5 text-[#2f6f75] dark:text-[#45939a]" />
            Koleksi Klip
          </span>
          <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
            {clips.length} klip
          </span>
        </div>

        {clips.length === 0 ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed px-1 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-200 dark:border-slate-800">
            Belum ada klip. Atur rentang lalu klik “Clip & Simpan”. Hasilnya muncul di sini untuk
            dipratinjau, diunduh, atau dilanjutkan pengeditannya.
          </p>
        ) : (
          <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
            {clips.map((clip) => (
              <div
                key={clip.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate" title={clip.title}>
                    {clip.title}
                  </span>
                  <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {clip.duration.toFixed(1)}s · {clip.sizeMb.toFixed(2)}MB
                  </span>
                </div>

                {/* Feature 3: preview the clip before downloading */}
                <video
                  src={clip.videoUrl}
                  controls
                  preload="metadata"
                  className="w-full rounded-md bg-black aspect-[9/16] object-contain"
                />

                <div className="flex items-center gap-1.5">
                  <a
                    href={clip.videoUrl}
                    download={`${clip.title.replace(/[^\w.-]+/g, '_')}.${clip.extension}`}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh
                  </a>
                  <button
                    type="button"
                    onClick={() => onLoadClipToEditor(clip)}
                    title="Muat setting klip ini ke editor untuk pengeditan lanjutan"
                    className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteClip(clip.id)}
                    aria-label="Hapus klip"
                    className="flex items-center justify-center px-2 py-1.5 rounded-lg text-[11px] font-medium border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[10px] font-mono-tabular text-slate-400 dark:text-slate-500">
                  {formatTime(clip.clipStart)} → {formatTime(clip.clipEnd)} · .{clip.extension.toUpperCase()}
                </p>
              </div>
            ))}
          </div>
        )}

        {clips.length > 0 && (
          <p className="text-[10px] text-slate-400 dark:text-slate-500">
            Klip disimpan selama sesi browser ini. Unduh untuk menyimpan permanen.
          </p>
        )}
      </div>
    </div>
  );
};
