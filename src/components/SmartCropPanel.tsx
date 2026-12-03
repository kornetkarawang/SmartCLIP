import React, { useState } from 'react';
import {
  Crosshair,
  Move,
  Plus,
  Sparkles,
  Trash2,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { AspectRatioPreset, CropKeyframe, CropMode } from '../types/studio';

interface SmartCropPanelProps {
  cropMode: CropMode;
  onChangeCropMode: (mode: CropMode) => void;
  aspectRatio: AspectRatioPreset;
  onChangeAspectRatio: (aspect: AspectRatioPreset) => void;
  manualCrop: { centerX: number; centerY: number; zoom: number };
  onChangeManualCrop: (next: { centerX: number; centerY: number; zoom: number }) => void;
  smoothing: number;
  onChangeSmoothing: (val: number) => void;
  deadzone: number;
  onChangeDeadzone: (val: number) => void;
  keyframes: CropKeyframe[];
  currentTime: number;
  isTracking: boolean;
  trackingError: string | null;
  onRunAutoTrack: (subjectHint: string) => void;
  onAddKeyframeAtCurrent: () => void;
  onDeleteKeyframe: (id: string) => void;
  onSeekTo: (time: number) => void;
  onResetCrop: () => void;
}

export const SmartCropPanel: React.FC<SmartCropPanelProps> = ({
  cropMode,
  onChangeCropMode,
  aspectRatio,
  onChangeAspectRatio,
  manualCrop,
  onChangeManualCrop,
  smoothing,
  onChangeSmoothing,
  deadzone,
  onChangeDeadzone,
  keyframes,
  currentTime,
  isTracking,
  trackingError,
  onRunAutoTrack,
  onAddKeyframeAtCurrent,
  onDeleteKeyframe,
  onSeekTo,
  onResetCrop,
}) => {
  const [subjectHint, setSubjectHint] = useState('');

  return (
    <div className="space-y-4">
      {/* Mode Selector: Auto AI vs Manual */}
      <div>
        <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
          Mode Framing
        </span>
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onChangeCropMode('auto')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              cropMode === 'auto'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Otomatis AI
          </button>
          <button
            type="button"
            onClick={() => onChangeCropMode('manual')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              cropMode === 'manual'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Move className="w-3.5 h-3.5" />
            Manual Crop
          </button>
        </div>
      </div>

      {/* Aspect Ratio */}
      <div>
        <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
          Rasio Output
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {(['9:16', '4:5', '1:1', '16:9'] as AspectRatioPreset[]).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => onChangeAspectRatio(ratio)}
              className={`py-1.5 px-2 rounded-md text-xs font-mono-tabular font-medium border transition-colors ${
                aspectRatio === ratio
                  ? 'border-[#2f6f75] bg-[#2f6f75]/10 text-[#265c61] dark:border-[#45939a] dark:bg-[#45939a]/15 dark:text-[#7bc4cb]'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              {ratio}
            </button>
          ))}
        </div>
      </div>

      {/* Auto AI Subject Detection Controls */}
      {cropMode === 'auto' && (
        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
          <div>
            <label
              htmlFor="subject-hint-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Target Subjek (Opsional)
            </label>
            <input
              id="subject-hint-input"
              type="text"
              value={subjectHint}
              onChange={(e) => setSubjectHint(e.target.value)}
              placeholder="Misal: pembicara berkacamata, produk, bola"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
            />
          </div>

          <button
            type="button"
            onClick={() => onRunAutoTrack(subjectHint)}
            disabled={isTracking}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] disabled:opacity-60 transition-colors"
          >
            {isTracking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Menganalisis Subjek Frame...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Deteksi & Lacak Subjek AI
              </>
            )}
          </button>

          {trackingError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
              {trackingError}
            </p>
          )}

          {/* Stabilization Sliders */}
          <div className="space-y-2.5 pt-1">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-400">Kehalusan Pan</span>
                <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
                  {Math.round(smoothing * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Kehalusan Pan"
                min={0}
                max={1}
                step={0.05}
                value={smoothing}
                onChange={(e) => onChangeSmoothing(Number(e.target.value))}
                className="w-full accent-[#2f6f75]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-400">Deadzone Stabilizer</span>
                <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
                  {Math.round(deadzone * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Deadzone Stabilizer"
                min={0}
                max={0.12}
                step={0.01}
                value={deadzone}
                onChange={(e) => onChangeDeadzone(Number(e.target.value))}
                className="w-full accent-[#2f6f75]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Manual Framing Sliders */}
      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {cropMode === 'manual' ? 'Komposisi Frame Manual' : 'Koreksi Posisi & Zoom'}
          </span>
          <button
            type="button"
            onClick={onResetCrop}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-600 dark:text-slate-400">Posisi Horizontal (X)</span>
            <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
              {Math.round(manualCrop.centerX * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Posisi Horizontal"
            min={0}
            max={1}
            step={0.01}
            value={manualCrop.centerX}
            onChange={(e) =>
              onChangeManualCrop({ ...manualCrop, centerX: Number(e.target.value) })
            }
            className="w-full accent-[#2f6f75]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-600 dark:text-slate-400">Posisi Vertikal (Y)</span>
            <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
              {Math.round(manualCrop.centerY * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Posisi Vertikal"
            min={0}
            max={1}
            step={0.01}
            value={manualCrop.centerY}
            onChange={(e) =>
              onChangeManualCrop({ ...manualCrop, centerY: Number(e.target.value) })
            }
            className="w-full accent-[#2f6f75]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-600 dark:text-slate-400">Zoom Frame</span>
            <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
              {manualCrop.zoom.toFixed(2)}x
            </span>
          </div>
          <input
            type="range"
            aria-label="Zoom Frame"
            min={1}
            max={2.4}
            step={0.05}
            value={manualCrop.zoom}
            onChange={(e) =>
              onChangeManualCrop({ ...manualCrop, zoom: Number(e.target.value) })
            }
            className="w-full accent-[#2f6f75]"
          />
        </div>

        <button
          type="button"
          onClick={onAddKeyframeAtCurrent}
          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Simpan Keyframe di {currentTime.toFixed(1)}s
        </button>
      </div>

      {/* Keyframes List */}
      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Keyframe Tracking ({keyframes.length})
          </span>
        </div>

        {keyframes.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Belum ada keyframe. Jalankan Deteksi AI atau tambah keyframe manual.
          </p>
        ) : (
          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {keyframes.map((kf) => (
              <div
                key={kf.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onSeekTo(kf.time)}
                  className="flex items-center gap-2 text-left min-w-0 flex-1 hover:text-[#2f6f75] dark:hover:text-[#5fb3ba]"
                >
                  <span className="font-mono-tabular font-medium shrink-0">
                    {kf.time.toFixed(1)}s
                  </span>
                  <span className="text-slate-400 shrink-0">·</span>
                  <span className="truncate text-slate-600 dark:text-slate-300">
                    {kf.label || (kf.source === 'ai' ? 'AI Track' : 'Manual')} ({Math.round(kf.centerX * 100)}%)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteKeyframe(kf.id)}
                  aria-label={`Hapus keyframe ${kf.time.toFixed(1)} detik`}
                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
