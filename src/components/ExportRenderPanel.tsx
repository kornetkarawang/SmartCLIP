import React from 'react';
import { Download, Film, Loader2, Square } from 'lucide-react';
import type { ExportPreset, ExportPresetId, ExportSettings } from '../types/studio';

export const EXPORT_PRESETS: ExportPreset[] = [
  {
    id: 'tiktok-1080',
    name: 'TikTok Optimal',
    platform: 'TikTok',
    width: 1080,
    height: 1920,
    fps: 60,
    bitrateMbps: 12,
    aspect: '9:16',
    note: '1080×1920 · 60fps · Bitrate tinggi anti-kompresi',
  },
  {
    id: 'reels-1080',
    name: 'Instagram Reels',
    platform: 'Instagram',
    width: 1080,
    height: 1920,
    fps: 30,
    bitrateMbps: 10,
    aspect: '9:16',
    note: '1080×1920 · 30fps · Standar tajam IG Reels',
  },
  {
    id: 'shorts-1080',
    name: 'YouTube Shorts',
    platform: 'YouTube',
    width: 1080,
    height: 1920,
    fps: 60,
    bitrateMbps: 14,
    aspect: '9:16',
    note: '1080×1920 · 60fps · Maksimal kejernihan Shorts',
  },
  {
    id: 'ultra-2k',
    name: 'Master 2K Vertikal',
    platform: 'Multi-Platform',
    width: 1440,
    height: 2560,
    fps: 60,
    bitrateMbps: 18,
    aspect: '9:16',
    note: '1440×2560 · 60fps · Arsip kualitas studio',
  },
  {
    id: 'hd-720',
    name: 'Ringan & Cepat',
    platform: 'Draft / WA',
    width: 720,
    height: 1280,
    fps: 30,
    bitrateMbps: 5,
    aspect: '9:16',
    note: '720×1280 · 30fps · Ukuran file ringkas',
  },
];

interface ExportRenderPanelProps {
  settings: ExportSettings;
  onChangeSettings: (next: ExportSettings) => void;
  isRendering: boolean;
  renderProgress: number;
  renderError: string | null;
  renderedVideoUrl: string | null;
  renderedExtension: 'mp4' | 'webm';
  renderedFileSizeMb: number | null;
  onStartRender: () => void;
  onCancelRender: () => void;
}

export const ExportRenderPanel: React.FC<ExportRenderPanelProps> = ({
  settings,
  onChangeSettings,
  isRendering,
  renderProgress,
  renderError,
  renderedVideoUrl,
  renderedExtension,
  renderedFileSizeMb,
  onStartRender,
  onCancelRender,
}) => {
  const handleSelectPreset = (presetId: ExportPresetId) => {
    const p = EXPORT_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    onChangeSettings({
      ...settings,
      preset: p.id,
      width: p.width,
      height: p.height,
      fps: p.fps,
      bitrateMbps: p.bitrateMbps,
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
          Preset Platform Media Sosial
        </span>
        <div className="space-y-1.5">
          {EXPORT_PRESETS.map((p) => {
            const active = settings.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p.id)}
                className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                  active
                    ? 'border-[#2f6f75] bg-[#2f6f75]/10 dark:border-[#45939a] dark:bg-[#45939a]/15'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {p.name}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                    {p.width}×{p.height}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {p.note}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fine Export Parameters */}
      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
        <div>
          <label
            htmlFor="export-fps-select"
            className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Frame Rate
          </label>
          <select
            id="export-fps-select"
            value={settings.fps}
            onChange={(e) =>
              onChangeSettings({
                ...settings,
                fps: Number(e.target.value) as 30 | 60,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value={30}>30 FPS</option>
            <option value={60}>60 FPS</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="export-bitrate-select"
            className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Bitrate Video
          </label>
          <select
            id="export-bitrate-select"
            value={settings.bitrateMbps}
            onChange={(e) =>
              onChangeSettings({
                ...settings,
                bitrateMbps: Number(e.target.value),
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value={5}>5 Mbps</option>
            <option value={10}>10 Mbps</option>
            <option value={12}>12 Mbps</option>
            <option value={14}>14 Mbps</option>
            <option value={18}>18 Mbps</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
          <span className="text-slate-700 dark:text-slate-200">
            Tanam Subtitle ke Video (Burn-in)
          </span>
          <input
            type="checkbox"
            checked={settings.burnSubtitles}
            onChange={(e) =>
              onChangeSettings({ ...settings, burnSubtitles: e.target.checked })
            }
            className="accent-[#2f6f75] w-4 h-4"
          />
        </label>

        <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
          <span className="text-slate-700 dark:text-slate-200">
            Sertakan Audio Asli
          </span>
          <input
            type="checkbox"
            checked={settings.includeAudio}
            onChange={(e) =>
              onChangeSettings({ ...settings, includeAudio: e.target.checked })
            }
            className="accent-[#2f6f75] w-4 h-4"
          />
        </label>
      </div>

      {/* Render Action */}
      {isRendering ? (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2f6f75]" />
              Merender Video...
            </span>
            <span className="font-mono-tabular font-semibold">{renderProgress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#2f6f75] dark:bg-[#45939a] transition-all duration-150"
              style={{ width: `${renderProgress}%` }}
            />
          </div>
          <button
            type="button"
            onClick={onCancelRender}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
          >
            <Square className="w-3.5 h-3.5" />
            Batalkan Render
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onStartRender}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] transition-colors"
        >
          <Film className="w-4 h-4" />
          Render & Ekspor Video
        </button>
      )}

      {renderError && (
        <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
          {renderError}
        </p>
      )}

      {renderedVideoUrl && !isRendering && (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
              Video Siap Diunduh
            </span>
            {renderedFileSizeMb !== null && (
              <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                {renderedFileSizeMb.toFixed(2)} MB
              </span>
            )}
          </div>
          <a
            href={renderedVideoUrl}
            download={`SmartCLIP-${settings.preset}.${renderedExtension}`}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
          >
            <Download className="w-4 h-4" />
            Unduh Video (.{renderedExtension.toUpperCase()})
          </a>
        </div>
      )}
    </div>
  );
};
