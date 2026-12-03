import dotenv from 'dotenv';
dotenv.config();

import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { buildModelChain, executeWithModelFallback } from './src/utils/aiFallback';
import { type AuthUser, createProjectStore } from './src/server/projectStore';

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Lazy/shared Gemini client on the server
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Validate external OpenAI-compatible Base URL to prevent SSRF against internal/metadata endpoints
export function validateExternalBaseUrl(rawUrl: string): { valid: true; url: URL } | { valid: false; error: string } {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Base URL wajib diisi.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'Format Base URL tidak valid.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Base URL harus menggunakan protokol https:// atau http://.' };
  }

  const host = parsed.hostname.toLowerCase();
  const blockedHosts = new Set([
    'localhost',
    'metadata.google.internal',
    'metadata.goog',
    '0.0.0.0',
  ]);
  if (blockedHosts.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return { valid: false, error: 'Hostname internal atau loopback tidak diizinkan untuk proxy server.' };
  }

  if (net.isIP(host)) {
    if (isPrivateOrLoopbackIp(host)) {
      return { valid: false, error: 'Alamat IP privat atau loopback tidak diizinkan.' };
    }
  }

  return { valid: true, url: parsed };
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) {
    return true;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const [a, b] = parts;
  if (a === 127) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  if (a === 0) return true;
  return false;
}

function normalizeOpenAiBaseUrl(url: URL): string {
  return url.toString().replace(/\/+$/, '');
}

function stripDataUrlPrefix(input: string): string {
  const commaIdx = input.indexOf(',');
  if (input.startsWith('data:') && commaIdx !== -1) {
    return input.slice(commaIdx + 1);
  }
  return input;
}

function clamp01(val: unknown, fallback = 0.5): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

async function fetchOpenAiModelsFromEndpoint(baseUrl: string, apiKey: string) {
  const check = validateExternalBaseUrl(baseUrl);
  if (!check.valid) {
    return { status: 400, ok: false as const, error: check.error };
  }
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    return { status: 400, ok: false as const, error: 'API Key wajib diisi.' };
  }

  const target = `${normalizeOpenAiBaseUrl(check.url)}/models`;
  const upstream = await fetch(target, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => '');
    return {
      status: upstream.status,
      ok: false as const,
      error: `Endpoint merespons ${upstream.status}: ${text.slice(0, 180) || upstream.statusText}`,
    };
  }

  const data = await upstream.json().catch(() => ({}));
  const rawList: Array<{ id?: string }> = Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data?.models)
    ? data.models
    : Array.isArray(data)
    ? data
    : [];

  const models = Array.from(
    new Set(
      rawList
        .map((m) => (typeof m === 'string' ? m : m?.id))
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    )
  )
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 200);

  return { status: 200, ok: true as const, models };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  const projectStore = createProjectStore();

  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
    }
    const user = projectStore.authenticateToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Sesi login tidak valid atau telah kedaluwarsa.' });
    }
    req.authUser = user;
    return next();
  };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Per-user Authentication (SQLite + scrypt + HMAC Bearer token)
  app.post('/api/auth/register', (req: Request, res: Response) => {
    try {
      const { email, displayName, password } = req.body ?? {};
      const result = projectStore.registerUser({ email, displayName, password });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.status(201).json({ user: result.user, token: result.token });
    } catch {
      return res.status(500).json({ error: 'Gagal mendaftarkan akun baru.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    try {
      const { email, password } = req.body ?? {};
      const result = projectStore.loginUser({ email, password });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.json({ user: result.user, token: result.token });
    } catch {
      return res.status(500).json({ error: 'Gagal memproses login.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    return res.json({ user: req.authUser });
  });

  // Per-user Isolated Project Persistence
  app.get('/api/projects', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const projects = projectStore.listProjectsForUser(req.authUser!.id);
    return res.json({ projects });
  });

  app.post('/api/projects', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const result = projectStore.createProjectForUser(req.authUser!.id, req.body ?? {});
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(201).json({ project: result.project });
  });

  app.put('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const projectId = String(req.params.id || '').trim();
    const result = projectStore.updateProjectForUser(req.authUser!.id, projectId, req.body ?? {});
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({ project: result.project });
  });

  app.delete('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const projectId = String(req.params.id || '').trim();
    const result = projectStore.deleteProjectForUser(req.authUser!.id, projectId);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({ ok: true });
  });

  // Fetch models / test Generic OpenAI-compatible endpoint
  const handleFetchModels = async (req: Request, res: Response) => {
    try {
      const { baseUrl, apiKey } = req.body ?? {};
      const result = await fetchOpenAiModelsFromEndpoint(baseUrl, apiKey);
      if (!result.ok) {
        return res.status(result.status).json({ ok: false, error: result.error });
      }
      return res.json({ ok: true, models: result.models, total: result.models.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi endpoint.';
      return res.status(502).json({ ok: false, error: msg });
    }
  };

  app.post('/api/ai/test-openai', handleFetchModels);
  app.post('/api/ai/fetch-models', handleFetchModels);

  // Smart Subject Detection across sampled frames (with flexible fallback chain)
  app.post('/api/ai/detect-subject', async (req: Request, res: Response) => {
    try {
      const {
        frames,
        promptHint,
        provider = 'gemini',
        geminiModel = 'gemini-4-hydrogen',
        openaiConfig,
      } = req.body ?? {};

      if (!Array.isArray(frames) || frames.length === 0 || frames.length > 24) {
        return res.status(400).json({ error: 'Kirim antara 1 hingga 24 frame video untuk dianalisis.' });
      }

      const cleanFrames = frames.map((f: { time?: number; imageBase64?: string; mimeType?: string }) => ({
        time: Number(f.time) || 0,
        imageBase64: stripDataUrlPrefix(String(f.imageBase64 || '')),
        mimeType: f.mimeType || 'image/jpeg',
      }));

      if (cleanFrames.some((f) => !f.imageBase64)) {
        return res.status(400).json({ error: 'Data gambar frame tidak valid.' });
      }

      const subjectInstruction =
        promptHint && typeof promptHint === 'string' && promptHint.trim()
          ? `Prioritaskan subjek berikut: "${promptHint.trim()}".`
          : 'Deteksi pembicara utama, wajah manusia, atau objek aksi utama yang paling menonjol.';

      const runGeminiVision = async () => {
        const ai = getGeminiClient();
        if (!ai) {
          throw new Error(
            'GEMINI_API_KEY belum dikonfigurasi di server. Atur di panel Secrets atau gunakan provider Generic OpenAI.'
          );
        }

        const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
        cleanFrames.forEach((frame, idx) => {
          parts.push({ text: `Frame #${idx + 1} pada detik ${frame.time.toFixed(2)}:` });
          parts.push({
            inlineData: {
              mimeType: frame.mimeType,
              data: frame.imageBase64,
            },
          });
        });

        parts.push({
          text: `Analisis semua ${cleanFrames.length} frame di atas secara berurutan untuk Smart Cropping 9:16. ${subjectInstruction} Untuk setiap frame, tentukan koordinat pusat subjek utama (centerX, centerY dari 0.0 hingga 1.0), perkiraan ukuran bounding box (boxWidth, boxHeight dari 0.0 hingga 1.0), tingkat keyakinan (0.0-1.0), dan label singkat subjek dalam Bahasa Indonesia.`,
        });

        const allowedGeminiModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
        const primaryGemini = allowedGeminiModels.includes(geminiModel)
          ? geminiModel
          : 'gemini-4-hydrogen';
        const geminiChain = buildModelChain(primaryGemini, allowedGeminiModels);

        return executeWithModelFallback(geminiChain, async (model) => {
          const response = await ai.models.generateContent({
            model,
            contents: { parts },
            config: {
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  tracks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        time: { type: Type.NUMBER },
                        centerX: { type: Type.NUMBER },
                        centerY: { type: Type.NUMBER },
                        boxWidth: { type: Type.NUMBER },
                        boxHeight: { type: Type.NUMBER },
                        confidence: { type: Type.NUMBER },
                        label: { type: Type.STRING },
                      },
                      required: ['time', 'centerX', 'centerY', 'label'],
                    },
                  },
                },
                required: ['tracks'],
              },
            },
          });

          const rawText = (response.text ?? '{}').trim();
          const parsed = JSON.parse(rawText);
          const rawTracks = Array.isArray(parsed?.tracks) ? parsed.tracks : [];
          return cleanFrames.map((frame, idx) => {
            const item = rawTracks[idx] ?? rawTracks[0] ?? {};
            return {
              time: frame.time,
              centerX: clamp01(item.centerX, 0.5),
              centerY: clamp01(item.centerY, 0.5),
              boxWidth: clamp01(item.boxWidth, 0.28),
              boxHeight: clamp01(item.boxHeight, 0.5),
              confidence: clamp01(item.confidence, 0.9),
              label: typeof item.label === 'string' && item.label ? item.label : 'Subjek Utama',
            };
          });
        });
      };

      if (provider === 'openai') {
        const check = validateExternalBaseUrl(openaiConfig?.baseUrl);
        if (!check.valid) {
          return res.status(400).json({ error: check.error });
        }
        const apiKey = String(openaiConfig?.apiKey || '').trim();
        if (!apiKey) {
          return res.status(400).json({ error: 'API Key untuk provider Generic OpenAI belum diisi.' });
        }

        const primaryVision = String(openaiConfig?.visionModel || openaiConfig?.model || 'gpt-4o-mini').trim();
        const fallbackList = Array.isArray(openaiConfig?.visionFallbacks)
          ? openaiConfig.visionFallbacks.map(String)
          : [];
        const visionChain = buildModelChain(primaryVision, fallbackList, 'gpt-4o-mini');
        const endpoint = `${normalizeOpenAiBaseUrl(check.url)}/chat/completions`;

        const contentParts: Array<Record<string, unknown>> = [
          {
            type: 'text',
            text: `Analisis urutan ${cleanFrames.length} frame video landscape ini (timestamp dalam detik: ${cleanFrames.map((f) => f.time.toFixed(2)).join(', ')}). ${subjectInstruction} Kembalikan JSON valid dengan format {"tracks": [{"time": number, "centerX": number, "centerY": number, "boxWidth": number, "boxHeight": number, "confidence": number, "label": string}]} dimana centerX, centerY, boxWidth, boxHeight bernilai antara 0.0 sampai 1.0 relatif terhadap dimensi gambar.`,
          },
        ];

        for (const frame of cleanFrames) {
          contentParts.push({
            type: 'image_url',
            image_url: {
              url: `data:${frame.mimeType};base64,${frame.imageBase64}`,
            },
          });
        }

        try {
          const exec = await executeWithModelFallback(visionChain, async (model) => {
            const upstream = await fetch(endpoint, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model,
                response_format: { type: 'json_object' },
                messages: [
                  {
                    role: 'system',
                    content: 'Kamu adalah AI Video Framing Tracker presisi tinggi. Selalu kembalikan JSON murni tanpa markdown.',
                  },
                  {
                    role: 'user',
                    content: contentParts,
                  },
                ],
              }),
              signal: AbortSignal.timeout(45000),
            });

            if (!upstream.ok) {
              const errText = await upstream.text().catch(() => '');
              throw new Error(`HTTP ${upstream.status}: ${errText.slice(0, 140) || upstream.statusText}`);
            }

            const json = await upstream.json();
            const rawContent = json?.choices?.[0]?.message?.content ?? '{}';
            const parsed = JSON.parse(rawContent);
            const tracks = Array.isArray(parsed?.tracks) ? parsed.tracks : [];
            return cleanFrames.map((frame, idx) => {
              const item = tracks[idx] ?? tracks[0] ?? {};
              return {
                time: frame.time,
                centerX: clamp01(item.centerX, 0.5),
                centerY: clamp01(item.centerY, 0.5),
                boxWidth: clamp01(item.boxWidth, 0.28),
                boxHeight: clamp01(item.boxHeight, 0.5),
                confidence: clamp01(item.confidence, 0.85),
                label: typeof item.label === 'string' && item.label ? item.label : 'Subjek Utama',
              };
            });
          });

          return res.json({
            tracks: exec.result,
            provider: 'openai',
            model: exec.modelUsed,
            fallbackUsed: exec.fallbackUsed,
            attemptedModels: exec.attemptedModels,
          });
        } catch (openaiErr) {
          // Cross-provider fallback to Gemini if enabled & configured
          if (openaiConfig?.fallbackToGemini && getGeminiClient()) {
            const geminiExec = await runGeminiVision();
            return res.json({
              tracks: geminiExec.result,
              provider: 'gemini',
              model: geminiExec.modelUsed,
              fallbackUsed: true,
              attemptedModels: [...visionChain, ...geminiExec.attemptedModels],
            });
          }
          throw openaiErr;
        }
      }

      const geminiExec = await runGeminiVision();
      return res.json({
        tracks: geminiExec.result,
        provider: 'gemini',
        model: geminiExec.modelUsed,
        fallbackUsed: geminiExec.fallbackUsed,
        attemptedModels: geminiExec.attemptedModels,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menganalisis subjek video.';
      return res.status(500).json({ error: msg });
    }
  });

  // Active Speaker detection across sampled frames (for speaker-tracking auto reframe)
  app.post('/api/ai/active-speaker', async (req: Request, res: Response) => {
    try {
      const {
        frames,
        provider = 'gemini',
        geminiModel = 'gemini-4-hydrogen',
        openaiConfig,
      } = req.body ?? {};

      if (!Array.isArray(frames) || frames.length === 0 || frames.length > 24) {
        return res.status(400).json({ error: 'Kirim antara 1 hingga 24 frame video untuk dianalisis.' });
      }

      const cleanFrames = frames.map((f: { time?: number; imageBase64?: string; mimeType?: string }) => ({
        time: Number(f.time) || 0,
        imageBase64: stripDataUrlPrefix(String(f.imageBase64 || '')),
        mimeType: f.mimeType || 'image/jpeg',
      }));

      if (cleanFrames.some((f) => !f.imageBase64)) {
        return res.status(400).json({ error: 'Data gambar frame tidak valid.' });
      }

      const speakerInstruction =
        'Identifikasi PEMBICARA AKTIF pada setiap frame — orang yang paling mungkin sedang berbicara ' +
        '(mulut terbuka/bergerak, gestur, orientasi kepala ke kamera, atau satu-satunya orang di frame). ' +
        'Tetapkan speakerId integer yang KONSISTEN untuk orang yang sama antar frame. ' +
        'Untuk setiap frame kembalikan koordinat pusat wajah/kepala pembicara aktif (centerX, centerY 0.0-1.0), ' +
        'perkiraan boxWidth/boxHeight (0.0-1.0), isSpeaking (boolean), confidence (0.0-1.0), dan label singkat ' +
        'pembicara dalam Bahasa Indonesia (mis. "Pembicara 1", "Wanita kiri").';

      const mapSpeakerTracks = (rawTracks: any[]): Array<{
        time: number; centerX: number; centerY: number; boxWidth: number; boxHeight: number;
        speakerId: number; isSpeaking: boolean; confidence: number; label: string;
      }> =>
        cleanFrames.map((frame, idx) => {
          const item = rawTracks[idx] ?? rawTracks[0] ?? {};
          const sid = Number(item.speakerId);
          return {
            time: frame.time,
            centerX: clamp01(item.centerX, 0.5),
            centerY: clamp01(item.centerY, 0.4),
            boxWidth: clamp01(item.boxWidth, 0.3),
            boxHeight: clamp01(item.boxHeight, 0.5),
            speakerId: Number.isFinite(sid) ? Math.max(0, Math.round(sid)) : 0,
            isSpeaking: item.isSpeaking === undefined ? true : Boolean(item.isSpeaking),
            confidence: clamp01(item.confidence, 0.8),
            label: typeof item.label === 'string' && item.label ? item.label : 'Pembicara',
          };
        });

      const runGeminiSpeaker = async () => {
        const ai = getGeminiClient();
        if (!ai) {
          throw new Error(
            'GEMINI_API_KEY belum dikonfigurasi di server. Atur di panel Secrets atau gunakan provider Generic OpenAI.'
          );
        }

        const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
        cleanFrames.forEach((frame, idx) => {
          parts.push({ text: `Frame #${idx + 1} pada detik ${frame.time.toFixed(2)}:` });
          parts.push({ inlineData: { mimeType: frame.mimeType, data: frame.imageBase64 } });
        });
        parts.push({
          text: `Analisis ${cleanFrames.length} frame berurutan ini untuk pelacakan pembicara aktif (auto reframe 9:16). ${speakerInstruction}`,
        });

        const allowedGeminiModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
        const primaryGemini = allowedGeminiModels.includes(geminiModel) ? geminiModel : 'gemini-4-hydrogen';
        const geminiChain = buildModelChain(primaryGemini, allowedGeminiModels);

        return executeWithModelFallback(geminiChain, async (model) => {
          const response = await ai.models.generateContent({
            model,
            contents: { parts },
            config: {
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  tracks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        time: { type: Type.NUMBER },
                        centerX: { type: Type.NUMBER },
                        centerY: { type: Type.NUMBER },
                        boxWidth: { type: Type.NUMBER },
                        boxHeight: { type: Type.NUMBER },
                        speakerId: { type: Type.INTEGER },
                        isSpeaking: { type: Type.BOOLEAN },
                        confidence: { type: Type.NUMBER },
                        label: { type: Type.STRING },
                      },
                      required: ['time', 'centerX', 'centerY', 'speakerId', 'isSpeaking'],
                    },
                  },
                },
                required: ['tracks'],
              },
            },
          });

          const parsed = JSON.parse((response.text ?? '{}').trim());
          return mapSpeakerTracks(Array.isArray(parsed?.tracks) ? parsed.tracks : []);
        });
      };

      if (provider === 'openai') {
        const check = validateExternalBaseUrl(openaiConfig?.baseUrl);
        if (!check.valid) {
          return res.status(400).json({ error: check.error });
        }
        const apiKey = String(openaiConfig?.apiKey || '').trim();
        if (!apiKey) {
          return res.status(400).json({ error: 'API Key untuk provider Generic OpenAI belum diisi.' });
        }

        const primaryVision = String(openaiConfig?.visionModel || openaiConfig?.model || 'gpt-4o-mini').trim();
        const fallbackList = Array.isArray(openaiConfig?.visionFallbacks)
          ? openaiConfig.visionFallbacks.map(String)
          : [];
        const visionChain = buildModelChain(primaryVision, fallbackList, 'gpt-4o-mini');
        const endpoint = `${normalizeOpenAiBaseUrl(check.url)}/chat/completions`;

        const contentParts: Array<Record<string, unknown>> = [
          {
            type: 'text',
            text:
              `Analisis urutan ${cleanFrames.length} frame video landscape ini (timestamp detik: ` +
              `${cleanFrames.map((f) => f.time.toFixed(2)).join(', ')}). ${speakerInstruction} ` +
              'Kembalikan JSON murni {"tracks":[{"time":number,"centerX":number,"centerY":number,' +
              '"boxWidth":number,"boxHeight":number,"speakerId":integer,"isSpeaking":boolean,' +
              '"confidence":number,"label":string}]}.',
          },
        ];
        for (const frame of cleanFrames) {
          contentParts.push({ type: 'image_url', image_url: { url: `data:${frame.mimeType};base64,${frame.imageBase64}` } });
        }

        try {
          const exec = await executeWithModelFallback(visionChain, async (model) => {
            const upstream = await fetch(endpoint, {
              method: 'POST',
              headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model,
                response_format: { type: 'json_object' },
                messages: [
                  { role: 'system', content: 'Kamu adalah AI Active Speaker Tracker presisi tinggi. Selalu kembalikan JSON murni tanpa markdown.' },
                  { role: 'user', content: contentParts },
                ],
              }),
              signal: AbortSignal.timeout(45000),
            });
            if (!upstream.ok) {
              const errText = await upstream.text().catch(() => '');
              throw new Error(`HTTP ${upstream.status}: ${errText.slice(0, 140) || upstream.statusText}`);
            }
            const json = await upstream.json();
            const rawContent = json?.choices?.[0]?.message?.content ?? '{}';
            const parsed = JSON.parse(rawContent);
            return mapSpeakerTracks(Array.isArray(parsed?.tracks) ? parsed.tracks : []);
          });

          return res.json({
            tracks: exec.result,
            provider: 'openai',
            model: exec.modelUsed,
            fallbackUsed: exec.fallbackUsed,
            attemptedModels: exec.attemptedModels,
          });
        } catch (openaiErr) {
          if (openaiConfig?.fallbackToGemini && getGeminiClient()) {
            const geminiExec = await runGeminiSpeaker();
            return res.json({
              tracks: geminiExec.result,
              provider: 'gemini',
              model: geminiExec.modelUsed,
              fallbackUsed: true,
              attemptedModels: [...visionChain, ...geminiExec.attemptedModels],
            });
          }
          throw openaiErr;
        }
      }

      const geminiExec = await runGeminiSpeaker();
      return res.json({
        tracks: geminiExec.result,
        provider: 'gemini',
        model: geminiExec.modelUsed,
        fallbackUsed: geminiExec.fallbackUsed,
        attemptedModels: geminiExec.attemptedModels,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mendeteksi pembicara aktif.';
      return res.status(500).json({ error: msg });
    }
  });

  // Automatic Transcription with word-level timestamps & flexible model fallback
  app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
    try {
      const {
        audioBase64,
        mimeType = 'audio/webm',
        duration = 10,
        language = 'id',
        provider = 'gemini',
        openaiConfig,
      } = req.body ?? {};

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ error: 'Data audio tidak ditemukan untuk ditranskripsi.' });
      }
      const cleanAudio = stripDataUrlPrefix(audioBase64);

      const runGeminiTranscribe = async () => {
        const ai = getGeminiClient();
        if (!ai) {
          throw new Error(
            'GEMINI_API_KEY belum dikonfigurasi di server. Atur di panel Secrets atau gunakan provider Generic OpenAI.'
          );
        }

        const audioPart = {
          inlineData: {
            mimeType,
            data: cleanAudio,
          },
        };

        let verbatimText = '';
        try {
          const transcribeRes = await ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                audioPart,
                {
                  text: `Transkripsikan audio ini secara akurat kata demi kata (${language === 'auto' ? 'deteksi bahasa otomatis' : `bahasa utama: ${language}`}).`,
                },
              ],
            },
          });
          verbatimText = (transcribeRes.text ?? '').trim();
        } catch {
          verbatimText = '';
        }

        const alignChain = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
        return executeWithModelFallback(alignChain, async (model) => {
          const alignResponse = await ai.models.generateContent({
            model,
            contents: {
              parts: [
                audioPart,
                {
                  text: `Dengarkan audio berdurasi sekitar ${Number(duration).toFixed(1)} detik ini.${verbatimText ? ` Referensi transkrip verbatim: "${verbatimText}".` : ''} Pecah ucapan menjadi daftar kata dengan timestamp awal (start) dan akhir (end) dalam detik secara akurat untuk subtitle TikTok/Reels. Jika tidak ada ucapan terdengar, kembalikan array words kosong.`,
                },
              ],
            },
            config: {
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  fullText: { type: Type.STRING },
                  words: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        word: { type: Type.STRING },
                        start: { type: Type.NUMBER },
                        end: { type: Type.NUMBER },
                      },
                      required: ['word', 'start', 'end'],
                    },
                  },
                },
                required: ['fullText', 'words'],
              },
            },
          });

          const parsed = JSON.parse((alignResponse.text ?? '{}').trim());
          const words = Array.isArray(parsed?.words)
            ? parsed.words
                .map((w: { word?: string; start?: number; end?: number }) => ({
                  word: String(w.word || '').trim(),
                  start: Math.max(0, Number(w.start) || 0),
                  end: Math.max(0.05, Number(w.end) || 0.25),
                }))
                .filter((w: { word: string }) => w.word.length > 0)
            : [];

          return {
            text: parsed?.fullText || verbatimText || words.map((w: { word: string }) => w.word).join(' '),
            words,
          };
        });
      };

      if (provider === 'openai') {
        const check = validateExternalBaseUrl(openaiConfig?.baseUrl);
        if (!check.valid) {
          return res.status(400).json({ error: check.error });
        }
        const apiKey = String(openaiConfig?.apiKey || '').trim();
        if (!apiKey) {
          return res.status(400).json({ error: 'API Key untuk provider Generic OpenAI belum diisi.' });
        }

        const primaryAudio = String(openaiConfig?.transcriptionModel || 'whisper-1').trim();
        const fallbackAudio = Array.isArray(openaiConfig?.transcriptionFallbacks)
          ? openaiConfig.transcriptionFallbacks.map(String)
          : [];
        const audioChain = buildModelChain(primaryAudio, fallbackAudio, 'whisper-1');
        const endpoint = `${normalizeOpenAiBaseUrl(check.url)}/audio/transcriptions`;
        const audioBuffer = Buffer.from(cleanAudio, 'base64');
        const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp3') ? 'mp3' : 'webm';

        try {
          const exec = await executeWithModelFallback(audioChain, async (whisperModel) => {
            const formData = new FormData();
            formData.append('file', new Blob([audioBuffer], { type: mimeType }), `audio.${ext}`);
            formData.append('model', whisperModel);
            formData.append('response_format', 'verbose_json');
            formData.append('timestamp_granularities[]', 'word');
            if (language && language !== 'auto') {
              formData.append('language', language);
            }

            const upstream = await fetch(endpoint, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
              },
              body: formData,
              signal: AbortSignal.timeout(60000),
            });

            if (!upstream.ok) {
              const errText = await upstream.text().catch(() => '');
              throw new Error(`HTTP ${upstream.status}: ${errText.slice(0, 140) || upstream.statusText}`);
            }

            const data = await upstream.json();
            let words: Array<{ word: string; start: number; end: number }> = [];

            if (Array.isArray(data?.words) && data.words.length > 0) {
              words = data.words
                .map((w: { word?: string; start?: number; end?: number }) => ({
                  word: String(w.word || '').trim(),
                  start: Number(w.start) || 0,
                  end: Number(w.end) || 0.3,
                }))
                .filter((w: { word: string }) => w.word.length > 0);
            } else if (Array.isArray(data?.segments) && data.segments.length > 0) {
              for (const seg of data.segments) {
                const segWords = String(seg.text || '').trim().split(/\s+/).filter(Boolean);
                const segStart = Number(seg.start) || 0;
                const segEnd = Number(seg.end) || segStart + 1;
                const step = (segEnd - segStart) / Math.max(1, segWords.length);
                segWords.forEach((w: string, i: number) => {
                  words.push({
                    word: w,
                    start: Number((segStart + i * step).toFixed(2)),
                    end: Number((segStart + (i + 1) * step).toFixed(2)),
                  });
                });
              }
            } else if (typeof data?.text === 'string' && data.text.trim()) {
              const allWords = data.text.trim().split(/\s+/);
              const step = Math.max(0.25, Number(duration) / Math.max(1, allWords.length));
              words = allWords.map((w: string, i: number) => ({
                word: w,
                start: Number((i * step).toFixed(2)),
                end: Number(((i + 1) * step).toFixed(2)),
              }));
            }

            return {
              text: data?.text || words.map((w) => w.word).join(' '),
              words,
            };
          });

          return res.json({
            text: exec.result.text,
            words: exec.result.words,
            provider: 'openai',
            model: exec.modelUsed,
            fallbackUsed: exec.fallbackUsed,
            attemptedModels: exec.attemptedModels,
          });
        } catch (openaiErr) {
          if (openaiConfig?.fallbackToGemini && getGeminiClient()) {
            const geminiExec = await runGeminiTranscribe();
            return res.json({
              text: geminiExec.result.text,
              words: geminiExec.result.words,
              provider: 'gemini',
              model: `gemini-3.5-transcribe + ${geminiExec.modelUsed}`,
              fallbackUsed: true,
              attemptedModels: [...audioChain, ...geminiExec.attemptedModels],
            });
          }
          throw openaiErr;
        }
      }

      const geminiExec = await runGeminiTranscribe();
      return res.json({
        text: geminiExec.result.text,
        words: geminiExec.result.words,
        provider: 'gemini',
        model: `gemini-3.5-transcribe + ${geminiExec.modelUsed}`,
        fallbackUsed: geminiExec.fallbackUsed,
        attemptedModels: geminiExec.attemptedModels,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mentranskripsi audio.';
      return res.status(500).json({ error: msg });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    // Express 4 wildcard fallback (serves index.html for any non-API, non-asset path)
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartCLIP server listening on http://localhost:${PORT}`);
  });
}

startServer();
