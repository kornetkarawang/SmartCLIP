import React, { useState } from 'react';
import {
  Captions,
  Download,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SubtitleStyle, SubtitleTemplateId, SubtitleWord } from '../types/studio';
import { exportToSRT, SUBTITLE_TEMPLATES } from '../utils/subtitleEngine';

interface SubtitleStudioPanelProps {
  subtitles: SubtitleWord[];
  onChangeSubtitles: (next: SubtitleWord[]) => void;
  style: SubtitleStyle;
  onChangeStyle: (next: SubtitleStyle) => void;
  currentTime: number;
  isTranscribing: boolean;
  transcribeError: string | null;
  onRunTranscribe: () => void;
  onSeekTo: (time: number) => void;
  subtitlesEnabled: boolean;
  onToggleSubtitlesEnabled: (enabled: boolean) => void;
}

export const SubtitleStudioPanel: React.FC<SubtitleStudioPanelProps> = ({
  subtitles,
  onChangeSubtitles,
  style,
  onChangeStyle,
  currentTime,
  isTranscribing,
  transcribeError,
  onRunTranscribe,
  onSeekTo,
  subtitlesEnabled,
  onToggleSubtitlesEnabled,
}) => {
  const [activeTab, setActiveTab] = useState<'templates' | 'style' | 'transcript'>('templates');

  const handleSelectTemplate = (templateId: SubtitleTemplateId) => {
    const meta = SUBTITLE_TEMPLATES.find((t) => t.id === templateId);
    if (!meta) return;
    onChangeStyle({
      ...style,
      template: meta.id,
      primaryColor: meta.defaultPrimary,
      accentColor: meta.defaultAccent,
      bgColor: meta.defaultBg,
      uppercase: meta.defaultUppercase,
      wordsPerLine: meta.defaultWordsPerLine,
    });
  };

  const handleDownloadSrt = () => {
    const srt = exportToSRT(subtitles, style.wordsPerLine);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smartclip-subtitles.srt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleWordChange = (id: string, field: 'word' | 'start' | 'end', value: string) => {
    onChangeSubtitles(
      subtitles.map((w) => {
        if (w.id !== id) return w;
        if (field === 'word') return { ...w, word: value };
        const num = Math.max(0, Number(value) || 0);
        return { ...w, [field]: num };
      })
    );
  };

  const handleAddWord = () => {
    const lastEnd = subtitles.length > 0 ? subtitles[subtitles.length - 1].end : currentTime;
    const start = Number(lastEnd.toFixed(2));
    const end = Number((start + 0.5).toFixed(2));
    onChangeSubtitles([
      ...subtitles,
      {
        id: `word-${Date.now()}`,
        word: 'kata',
        start,
        end,
      },
    ]);
  };

  return (
    <div className="space-y-3.5">
      {/* Auto Transcribe Action + Visibility Toggle */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onRunTranscribe}
          disabled={isTranscribing}
          className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          {isTranscribing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Mentranskripsi...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Transkripsi AI
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onToggleSubtitlesEnabled(!subtitlesEnabled)}
          aria-pressed={subtitlesEnabled}
          aria-label={subtitlesEnabled ? 'Sembunyikan subtitle' : 'Tampilkan subtitle'}
          className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
            subtitlesEnabled
              ? 'border-[#2f6f75]/40 bg-[#2f6f75]/10 text-[#265c61] dark:border-[#45939a]/40 dark:bg-[#45939a]/15 dark:text-[#7bc4cb]'
              : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
          }`}
        >
          {subtitlesEnabled ? 'Aktif' : 'Nonaktif'}
        </button>
      </div>

      {transcribeError && (
        <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
          {transcribeError}
        </p>
      )}

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
        {(
          [
            { id: 'templates', label: 'Template' },
            { id: 'style', label: 'Gaya' },
            { id: 'transcript', label: `Teks (${subtitles.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: 8 Dynamic Subtitle Templates */}
      {activeTab === 'templates' && (
        <div className="grid grid-cols-2 gap-2">
          {SUBTITLE_TEMPLATES.map((tpl) => {
            const active = style.template === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSelectTemplate(tpl.id)}
                className={`text-left p-2.5 rounded-lg border transition-colors ${
                  active
                    ? 'border-[#2f6f75] bg-[#2f6f75]/10 dark:border-[#45939a] dark:bg-[#45939a]/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {tpl.name}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: tpl.defaultAccent }}
                  />
                </div>
                <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 line-clamp-2">
                  {tpl.description}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Tab 2: Style Customizer */}
      {activeTab === 'style' && (
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600 dark:text-slate-400">Kata per Baris</span>
              <span className="font-mono-tabular">{style.wordsPerLine} kata</span>
            </div>
            <input
              type="range"
              aria-label="Kata per Baris"
              min={1}
              max={6}
              step={1}
              value={style.wordsPerLine}
              onChange={(e) =>
                onChangeStyle({ ...style, wordsPerLine: Number(e.target.value) })
              }
              className="w-full accent-[#2f6f75]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600 dark:text-slate-400">Ukuran Teks</span>
              <span className="font-mono-tabular">{style.fontSize}px</span>
            </div>
            <input
              type="range"
              aria-label="Ukuran Teks"
              min={22}
              max={64}
              step={2}
              value={style.fontSize}
              onChange={(e) =>
                onChangeStyle({ ...style, fontSize: Number(e.target.value) })
              }
              className="w-full accent-[#2f6f75]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600 dark:text-slate-400">Posisi Vertikal</span>
              <span className="font-mono-tabular">{style.yPosition}%</span>
            </div>
            <input
              type="range"
              aria-label="Posisi Vertikal Subtitle"
              min={15}
              max={88}
              step={1}
              value={style.yPosition}
              onChange={(e) =>
                onChangeStyle({ ...style, yPosition: Number(e.target.value) })
              }
              className="w-full accent-[#2f6f75]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600 dark:text-slate-400">Ketebalan Garis Tepi</span>
              <span className="font-mono-tabular">{style.strokeWidth}px</span>
            </div>
            <input
              type="range"
              aria-label="Ketebalan Garis Tepi"
              min={0}
              max={5}
              step={0.5}
              value={style.strokeWidth}
              onChange={(e) =>
                onChangeStyle({ ...style, strokeWidth: Number(e.target.value) })
              }
              className="w-full accent-[#2f6f75]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex items-center justify-between px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-600 dark:text-slate-300">Aksen</span>
              <input
                type="color"
                value={style.accentColor}
                onChange={(e) =>
                  onChangeStyle({ ...style, accentColor: e.target.value })
                }
                className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
              />
            </label>

            <label className="flex items-center justify-between px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-600 dark:text-slate-300">Teks</span>
              <input
                type="color"
                value={style.primaryColor}
                onChange={(e) =>
                  onChangeStyle({ ...style, primaryColor: e.target.value })
                }
                className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
              />
            </label>
          </div>

          <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
            <span className="text-slate-700 dark:text-slate-200">Huruf Kapital Semua (UPPERCASE)</span>
            <input
              type="checkbox"
              checked={style.uppercase}
              onChange={(e) =>
                onChangeStyle({ ...style, uppercase: e.target.checked })
              }
              className="accent-[#2f6f75] w-4 h-4"
            />
          </label>
        </div>
      )}

      {/* Tab 3: Word-level Transcript Editor */}
      {activeTab === 'transcript' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAddWord}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Kata
            </button>
            <button
              type="button"
              onClick={handleDownloadSrt}
              disabled={subtitles.length === 0}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh .SRT
            </button>
          </div>

          {subtitles.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              <Captions className="w-6 h-6 mx-auto mb-1.5 opacity-50" />
              Belum ada subtitle. Klik Transkripsi AI atau Tambah Kata.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {subtitles.map((w) => {
                const isActive = currentTime >= w.start && currentTime <= w.end;
                return (
                  <div
                    key={w.id}
                    className={`flex items-center gap-1.5 p-1.5 rounded-lg border text-xs ${
                      isActive
                        ? 'border-[#2f6f75] bg-[#2f6f75]/10 dark:border-[#45939a] dark:bg-[#45939a]/15'
                        : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSeekTo(w.start)}
                      title="Lompat ke kata ini"
                      className="px-1.5 py-1 rounded font-mono-tabular text-[11px] text-slate-500 hover:text-[#2f6f75] dark:text-slate-400 shrink-0"
                    >
                      {w.start.toFixed(1)}s
                    </button>
                    <input
                      type="text"
                      aria-label={`Edit kata ${w.word}`}
                      value={w.word}
                      onChange={(e) => handleWordChange(w.id, 'word', e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 rounded border border-transparent focus:border-slate-300 dark:focus:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                    <input
                      type="number"
                      aria-label={`Waktu akhir ${w.word}`}
                      step="0.1"
                      value={w.end}
                      onChange={(e) => handleWordChange(w.id, 'end', e.target.value)}
                      className="w-14 px-1.5 py-1 rounded font-mono-tabular text-[11px] text-right bg-white/60 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangeSubtitles(subtitles.filter((item) => item.id !== w.id))
                      }
                      aria-label={`Hapus kata ${w.word}`}
                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
