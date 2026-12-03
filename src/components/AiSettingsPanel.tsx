import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Server,
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import type { AiProviderConfig } from '../types/studio';

interface AiSettingsPanelProps {
  config: AiProviderConfig;
  onChangeConfig: (next: AiProviderConfig) => void;
  geminiServerConfigured: boolean;
  lastAiRun?: { provider: string; model: string; fallbackUsed: boolean } | null;
}

export const AiSettingsPanel: React.FC<AiSettingsPanelProps> = ({
  config,
  onChangeConfig,
  geminiServerConfigured,
  lastAiRun,
}) => {
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchResult, setFetchResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [modelSearch, setModelSearch] = useState('');
  const [newVisionFallback, setNewVisionFallback] = useState('');
  const [newAudioFallback, setNewAudioFallback] = useState('');

  const handleFetchModels = async () => {
    if (!config.openaiBaseUrl.trim()) {
      setFetchResult({
        ok: false,
        message: 'Base URL endpoint wajib diisi terlebih dahulu.',
      });
      return;
    }
    if (!config.openaiApiKey.trim()) {
      setFetchResult({
        ok: false,
        message: 'API Key wajib diisi sebelum mengambil daftar model.',
      });
      return;
    }

    setFetchingModels(true);
    setFetchResult(null);
    try {
      const res = await fetch('/api/ai/fetch-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: config.openaiBaseUrl,
          apiKey: config.openaiApiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFetchResult({
          ok: false,
          message: data.error || 'Gagal mengambil daftar model dari endpoint.',
        });
      } else {
        const models: string[] = Array.isArray(data.models) ? data.models : [];
        onChangeConfig({
          ...config,
          fetchedModels: models,
        });
        setFetchResult({
          ok: true,
          message:
            models.length > 0
              ? `Berhasil mengambil ${models.length} model dari endpoint.`
              : 'Endpoint merespons sukses, namun daftar model kosong.',
        });
      }
    } catch {
      setFetchResult({
        ok: false,
        message: 'Tidak dapat menghubungi server proxy.',
      });
    } finally {
      setFetchingModels(false);
    }
  };

  const addVisionFallback = (modelName: string) => {
    const clean = modelName.trim();
    if (!clean) return;
    if (config.openaiVisionFallbacks.includes(clean)) return;
    onChangeConfig({
      ...config,
      openaiVisionFallbacks: [...config.openaiVisionFallbacks, clean],
    });
    setNewVisionFallback('');
  };

  const removeVisionFallback = (idx: number) => {
    onChangeConfig({
      ...config,
      openaiVisionFallbacks: config.openaiVisionFallbacks.filter((_, i) => i !== idx),
    });
  };

  const moveVisionFallback = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.openaiVisionFallbacks.length) return;
    const copy = [...config.openaiVisionFallbacks];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    onChangeConfig({ ...config, openaiVisionFallbacks: copy });
  };

  const addAudioFallback = (modelName: string) => {
    const clean = modelName.trim();
    if (!clean) return;
    if (config.openaiTranscriptionFallbacks.includes(clean)) return;
    onChangeConfig({
      ...config,
      openaiTranscriptionFallbacks: [...config.openaiTranscriptionFallbacks, clean],
    });
    setNewAudioFallback('');
  };

  const removeAudioFallback = (idx: number) => {
    onChangeConfig({
      ...config,
      openaiTranscriptionFallbacks: config.openaiTranscriptionFallbacks.filter((_, i) => i !== idx),
    });
  };

  const filteredFetchedModels = config.fetchedModels.filter((m) =>
    m.toLowerCase().includes(modelSearch.trim().toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div>
        <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
          Provider AI Aktif
        </span>
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, provider: 'gemini' })}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              config.provider === 'gemini'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Gemini Bawaan
          </button>
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, provider: 'openai' })}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              config.provider === 'openai'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            Generic OpenAI
          </button>
        </div>
      </div>

      {/* Language selector */}
      <div>
        <label
          htmlFor="ai-language-select"
          className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
        >
          Bahasa Transkripsi Default
        </label>
        <select
          id="ai-language-select"
          value={config.language}
          onChange={(e) =>
            onChangeConfig({
              ...config,
              language: e.target.value as AiProviderConfig['language'],
            })
          }
          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
        >
          <option value="id">Bahasa Indonesia</option>
          <option value="en">English</option>
          <option value="auto">Deteksi Otomatis</option>
        </select>
      </div>

      {config.provider === 'gemini' ? (
        <div className="space-y-3 pt-1">
          <div>
            <label
              htmlFor="gemini-vision-model"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Prioritas Model Gemini Vision
            </label>
            <select
              id="gemini-vision-model"
              value={config.geminiVisionModel}
              onChange={(e) =>
                onChangeConfig({ ...config, geminiVisionModel: e.target.value })
              }
              className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen (Akurasi Tinggi)</option>
              <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Cepat & Ringan)</option>
            </select>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
              {geminiServerConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <span>
                {geminiServerConfigured
                  ? 'Gemini Server AI Siap Digunakan'
                  : 'Menunggu konfigurasi GEMINI_API_KEY di panel Secrets'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Otomatis fallback berantai ke model cadangan jika model utama mengalami gangguan atau batas kuota.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
          <div>
            <label
              htmlFor="openai-base-url"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Base URL (OpenAI Compatible)
            </label>
            <input
              id="openai-base-url"
              type="url"
              value={config.openaiBaseUrl}
              onChange={(e) => onChangeConfig({ ...config, openaiBaseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
              className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
            />
          </div>

          <div>
            <label
              htmlFor="openai-api-key"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              API Key LLM Sendiri
            </label>
            <input
              id="openai-api-key"
              type="password"
              value={config.openaiApiKey}
              onChange={(e) => onChangeConfig({ ...config, openaiApiKey: e.target.value })}
              placeholder="sk-..."
              autoComplete="off"
              className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
            />
          </div>

          {/* Fetch Model Button */}
          <button
            type="button"
            onClick={handleFetchModels}
            disabled={fetchingModels}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {fetchingModels ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Mengambil Daftar Model...
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Fetch Model dari Endpoint
              </>
            )}
          </button>

          {fetchResult && (
            <div
              className={`flex items-start gap-2 p-2.5 rounded-lg text-xs ${
                fetchResult.ok
                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
              }`}
            >
              {fetchResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{fetchResult.message}</span>
            </div>
          )}

          {/* Fetched Model Browser / Quick Assign */}
          {config.fetchedModels.length > 0 && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                  Model Tersedia ({config.fetchedModels.length})
                </span>
                <input
                  type="text"
                  aria-label="Cari model hasil fetch"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Filter model..."
                  className="w-32 px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none"
                />
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                {filteredFetchedModels.slice(0, 60).map((m) => (
                  <div
                    key={m}
                    className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-[11px]"
                  >
                    <span className="font-mono-tabular truncate text-slate-800 dark:text-slate-200">
                      {m}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onChangeConfig({ ...config, openaiVisionModel: m })}
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium text-[#265c61] dark:text-[#86cfd6] hover:bg-[#2f6f75]/10"
                        title="Jadikan Vision Utama"
                      >
                        Vision
                      </button>
                      <button
                        type="button"
                        onClick={() => addVisionFallback(m)}
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                        title="Tambah ke Fallback Vision"
                      >
                        +FB
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig({ ...config, openaiTranscriptionModel: m })
                        }
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                        title="Jadikan Audio Utama"
                      >
                        Audio
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Datalist for fetched models */}
          <datalist id="smartclip-fetched-models">
            {config.fetchedModels.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>

          {/* Vision Model + Flexible Fallback Chain */}
          <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
            <div>
              <label
                htmlFor="openai-vision-model"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Model Vision Utama
              </label>
              <input
                id="openai-vision-model"
                type="text"
                list="smartclip-fetched-models"
                value={config.openaiVisionModel}
                onChange={(e) =>
                  onChangeConfig({ ...config, openaiVisionModel: e.target.value })
                }
                placeholder="gpt-4o-mini"
                className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
              />
            </div>

            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Rantai Model Fallback Vision ({config.openaiVisionFallbacks.length})
              </span>
              {config.openaiVisionFallbacks.length > 0 && (
                <div className="space-y-1 mb-1.5">
                  {config.openaiVisionFallbacks.map((fb, idx) => (
                    <div
                      key={`${fb}-${idx}`}
                      className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 text-xs"
                    >
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-800 dark:text-slate-200 truncate flex-1">
                        {fb}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveVisionFallback(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Naikkan fallback ${fb}`}
                          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveVisionFallback(idx, 1)}
                          disabled={idx === config.openaiVisionFallbacks.length - 1}
                          aria-label={`Turunkan fallback ${fb}`}
                          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeVisionFallback(idx)}
                          aria-label={`Hapus fallback ${fb}`}
                          className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  list="smartclip-fetched-models"
                  aria-label="Tambah model fallback vision"
                  value={newVisionFallback}
                  onChange={(e) => setNewVisionFallback(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addVisionFallback(newVisionFallback);
                    }
                  }}
                  placeholder="Tambah fallback (misal: gpt-4o)"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
                />
                <button
                  type="button"
                  onClick={() => addVisionFallback(newVisionFallback)}
                  aria-label="Tambah model fallback vision"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Audio Model + Fallback Chain */}
          <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div>
              <label
                htmlFor="openai-whisper-model"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Model Audio / Transkripsi Utama
              </label>
              <input
                id="openai-whisper-model"
                type="text"
                list="smartclip-fetched-models"
                value={config.openaiTranscriptionModel}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    openaiTranscriptionModel: e.target.value,
                  })
                }
                placeholder="whisper-1"
                className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
              />
            </div>

            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Fallback Model Audio ({config.openaiTranscriptionFallbacks.length})
              </span>
              {config.openaiTranscriptionFallbacks.length > 0 && (
                <div className="space-y-1 mb-1.5">
                  {config.openaiTranscriptionFallbacks.map((fb, idx) => (
                    <div
                      key={`${fb}-${idx}`}
                      className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 text-xs"
                    >
                      <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-800 dark:text-slate-200 truncate flex-1">
                        {fb}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAudioFallback(idx)}
                        aria-label={`Hapus fallback audio ${fb}`}
                        className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  list="smartclip-fetched-models"
                  aria-label="Tambah model fallback audio"
                  value={newAudioFallback}
                  onChange={(e) => setNewAudioFallback(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addAudioFallback(newAudioFallback);
                    }
                  }}
                  placeholder="Tambah fallback (misal: gpt-4o-transcribe)"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
                />
                <button
                  type="button"
                  onClick={() => addAudioFallback(newAudioFallback)}
                  aria-label="Tambah model fallback audio"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Cross-provider fallback to Gemini */}
          <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer bg-slate-50/70 dark:bg-slate-900/40">
            <input
              type="checkbox"
              checked={config.fallbackToGemini}
              onChange={(e) =>
                onChangeConfig({ ...config, fallbackToGemini: e.target.checked })
              }
              className="accent-[#2f6f75] w-4 h-4 mt-0.5 shrink-0"
            />
            <span className="text-slate-700 dark:text-slate-200 leading-snug">
              Fallback otomatis ke Gemini Bawaan jika semua model Generic OpenAI gagal
            </span>
          </label>
        </div>
      )}

      {lastAiRun && (
        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
          Eksekusi terakhir: {lastAiRun.provider} · {lastAiRun.model}
          {lastAiRun.fallbackUsed ? ' · Fallback aktif' : ''}
        </div>
      )}
    </div>
  );
};
