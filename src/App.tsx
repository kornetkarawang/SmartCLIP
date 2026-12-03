import React, { useEffect, useRef, useState } from 'react';
import {
  Crop,
  Captions,
  Film,
  Bot,
  FolderKanban,
  Upload,
  Sun,
  Moon,
  RotateCcw,
  Scissors,
} from 'lucide-react';
import type {
  AiProviderConfig,
  AspectRatioPreset,
  ClipRecord,
  CloudProjectRecord,
  CropKeyframe,
  CropMode,
  ExportPresetId,
  ExportSettings,
  FloatingWindowState,
  SubtitleStyle,
  SubtitleWord,
  VideoMediaMeta,
  WindowId,
  WorkspaceUser,
} from './types/studio';
import { applyDeadzoneFilter } from './utils/cropEngine';
import { sortProjectsByRecent, validateProjectTitle } from './utils/cloudProjects';
import {
  loadUserProjectsLocalMirror,
  parseProjectBackup,
  saveUserProjectsLocalMirror,
  serializeProjectBackup,
} from './utils/localProjectBackup';
import { EXPORT_PRESETS } from './components/ExportRenderPanel';
import {
  DEMO_INITIAL_KEYFRAMES,
  DEMO_INITIAL_SUBTITLES,
  DEMO_VIDEO_DURATION,
  DEMO_VIDEO_HEIGHT,
  DEMO_VIDEO_WIDTH,
} from './utils/demoScene';
import {
  extractAudioWavBase64,
  renderVerticalVideo,
  sampleFramesForTracking,
} from './utils/mediaProcessor';
import { FloatingWindow } from './components/FloatingWindow';
import { VideoPreviewStage } from './components/VideoPreviewStage';
import { SmartCropPanel } from './components/SmartCropPanel';
import { SubtitleStudioPanel } from './components/SubtitleStudioPanel';
import { ExportRenderPanel } from './components/ExportRenderPanel';
import { AiSettingsPanel } from './components/AiSettingsPanel';
import { CloudProjectsPanel } from './components/CloudProjectsPanel';
import { ClipStudioPanel } from './components/ClipStudioPanel';
import { VideoTrackPanel } from './components/VideoTrackPanel';

function createInitialWindows(vw: number): Record<WindowId, FloatingWindowState> {
  const isCompact = vw < 1024;
  return {
    crop: {
      id: 'crop',
      title: 'Smart Crop',
      open: !isCompact,
      minimized: false,
      x: 16,
      y: 72,
      width: 280,
      zIndex: 20,
      dockEdge: 'left',
      movedByUser: false,
    },
    subtitles: {
      id: 'subtitles',
      title: 'Subtitle Studio',
      open: !isCompact,
      minimized: false,
      x: Math.max(16, vw - 316),
      y: 72,
      width: 300,
      zIndex: 21,
      dockEdge: 'right',
      movedByUser: false,
    },
    export: {
      id: 'export',
      title: 'Ekspor & Render',
      open: false,
      minimized: false,
      x: Math.max(16, vw - 650),
      y: 88,
      width: 316,
      zIndex: 22,
      movedByUser: false,
    },
    'ai-settings': {
      id: 'ai-settings',
      title: 'Pengaturan AI',
      open: false,
      minimized: false,
      x: Math.min(316, Math.max(16, Math.round(vw / 2 - 170))),
      y: 88,
      width: 344,
      zIndex: 23,
      movedByUser: false,
    },
    projects: {
      id: 'projects',
      title: 'Proyek & Akun',
      open: false,
      minimized: false,
      x: Math.min(324, Math.max(16, Math.round(vw / 2 - 172))),
      y: 88,
      width: 344,
      zIndex: 24,
      movedByUser: false,
    },
    clips: {
      id: 'clips',
      title: 'Koleksi Clip',
      open: false,
      minimized: false,
      x: Math.max(16, vw - 360),
      y: 72,
      width: 344,
      zIndex: 25,
      dockEdge: 'right',
      movedByUser: false,
    },
    track: {
      id: 'track',
      title: 'Video Track',
      open: false,
      minimized: false,
      x: Math.min(360, Math.max(16, Math.round(vw / 2 - 200))),
      y: 88,
      width: 400,
      zIndex: 26,
      movedByUser: false,
    },
  };
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('smartclip-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('smartclip-theme', theme);
  }, [theme]);

  // Server health check
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setGeminiConfigured(Boolean(d?.geminiConfigured)))
      .catch(() => setGeminiConfigured(false));
  }, []);

  // Media & playback state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [media, setMedia] = useState<VideoMediaMeta>({
    name: 'Demo Studio Landscape.mp4',
    url: '',
    duration: DEMO_VIDEO_DURATION,
    width: DEMO_VIDEO_WIDTH,
    height: DEMO_VIDEO_HEIGHT,
    isDemo: true,
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(1.2);

  // Crop state
  const [cropMode, setCropMode] = useState<CropMode>('auto');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>('9:16');
  const [manualCrop, setManualCrop] = useState({ centerX: 0.5, centerY: 0.46, zoom: 1.05 });
  const [smoothing, setSmoothing] = useState(0.75);
  const [deadzone, setDeadzone] = useState(0.04);
  const [keyframes, setKeyframes] = useState<CropKeyframe[]>(DEMO_INITIAL_KEYFRAMES);
  const [isTracking, setIsTracking] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);

  // Active Speaker detection state
  const [isDetectingSpeaker, setIsDetectingSpeaker] = useState(false);
  const [speakerError, setSpeakerError] = useState<string | null>(null);
  const [speakerNotice, setSpeakerNotice] = useState<string | null>(null);

  // Video Track cut points (absolute seconds within the In/Out region)
  const [cutPoints, setCutPoints] = useState<number[]>([]);

  // Subtitle state
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [subtitles, setSubtitles] = useState<SubtitleWord[]>(DEMO_INITIAL_SUBTITLES);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>({
    template: 'word-highlight',
    wordsPerLine: 3,
    fontSize: 42,
    yPosition: 76,
    primaryColor: '#FFFFFF',
    accentColor: '#2A9D8F',
    bgColor: 'rgba(15, 23, 42, 0.72)',
    uppercase: false,
    strokeWidth: 2,
  });
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  // AI provider config (with flexible fallback chain)
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>({
    provider: 'gemini',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiApiKey: '',
    openaiVisionModel: 'gpt-4o-mini',
    openaiVisionFallbacks: ['gpt-4o'],
    openaiTranscriptionModel: 'whisper-1',
    openaiTranscriptionFallbacks: [],
    fetchedModels: [],
    fallbackToGemini: true,
    geminiVisionModel: 'gemini-4-hydrogen',
    language: 'id',
  });
  const [lastAiRun, setLastAiRun] = useState<{
    provider: string;
    model: string;
    fallbackUsed: boolean;
  } | null>(null);

  // Workspace Auth (in-memory Bearer token) & Per-User Projects State
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [workspaceProjects, setWorkspaceProjects] = useState<CloudProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeProjectTitle, setActiveProjectTitle] = useState('Proyek Klip #1');
  const [savingProject, setSavingProject] = useState(false);
  const [projectNotice, setProjectNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const fetchAndSyncUserProjects = async (nextUser: WorkspaceUser, token: string) => {
    const res = await fetch('/api/projects', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error('Gagal memuat daftar proyek.');
    }
    const data = await res.json();
    let list: CloudProjectRecord[] = Array.isArray(data?.projects) ? data.projects : [];

    // If server storage is empty after a container restart, restore cached local mirror for this user
    if (list.length === 0) {
      const mirrored = await loadUserProjectsLocalMirror(nextUser.email);
      if (mirrored.length > 0) {
        const restored: CloudProjectRecord[] = [];
        for (const item of mirrored) {
          const syncRes = await fetch('/api/projects', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(item),
          });
          if (syncRes.ok) {
            const syncData = await syncRes.json();
            if (syncData?.project) restored.push(syncData.project);
          }
        }
        if (restored.length > 0) {
          list = sortProjectsByRecent(restored);
        }
      }
    }

    const sorted = sortProjectsByRecent(list);
    setWorkspaceProjects(sorted);
    await saveUserProjectsLocalMirror(nextUser.email, sorted);
  };

  // Export & render state
  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    preset: 'tiktok-1080',
    width: 1080,
    height: 1920,
    fps: 60,
    bitrateMbps: 12,
    burnSubtitles: true,
    includeAudio: true,
  });
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderedVideoUrl, setRenderedVideoUrl] = useState<string | null>(null);
  const [renderedExtension, setRenderedExtension] = useState<'mp4' | 'webm'>('webm');
  const [renderedFileSizeMb, setRenderedFileSizeMb] = useState<number | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);

  // Clip & Save state (Koleksi Clip)
  const [clips, setClips] = useState<ClipRecord[]>([]);
  const [clipStart, setClipStart] = useState(0);
  const [clipDuration, setClipDuration] = useState(5);
  const [isClipping, setIsClipping] = useState(false);
  const [clipProgress, setClipProgress] = useState(0);
  const [clipError, setClipError] = useState<string | null>(null);
  const [clipNotice, setClipNotice] = useState<string | null>(null);
  const clipAbortRef = useRef<AbortController | null>(null);

  // Floating workspace windows & responsive viewport tracking
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [windows, setWindows] = useState<Record<WindowId, FloatingWindowState>>(() =>
    createInitialWindows(typeof window !== 'undefined' ? window.innerWidth : 1440)
  );
  const topZRef = useRef(30);

  useEffect(() => {
    const onResize = () => {
      const nextVw = window.innerWidth;
      setViewportWidth(nextVw);
      setWindows((prev) => {
        const updated = { ...prev };
        (Object.keys(updated) as WindowId[]).forEach((id) => {
          const w = updated[id];
          if (!w.movedByUser && w.dockEdge === 'right') {
            updated[id] = { ...w, x: Math.max(16, nextVw - w.width - 16) };
          } else {
            const maxX = Math.max(16, nextVw - w.width - 12);
            if (w.x > maxX) {
              updated[id] = { ...w, x: maxX };
            }
          }
        });
        return updated;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const focusWindow = (id: WindowId) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], zIndex: nextZ },
    }));
  };

  const toggleWindow = (id: WindowId) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setWindows((prev) => {
      const target = prev[id];
      const willOpen = !target.open;
      return {
        ...prev,
        [id]: {
          ...target,
          open: willOpen,
          minimized: willOpen ? false : target.minimized,
          zIndex: nextZ,
        },
      };
    });
  };

  const moveWindow = (id: WindowId, x: number, y: number) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], x, y, movedByUser: true },
    }));
  };

  const toggleMinimizeWindow = (id: WindowId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], minimized: !prev[id].minimized },
    }));
  };

  const closeWindow = (id: WindowId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], open: false },
    }));
  };

  const resetWorkspaceLayout = () => {
    setWindows(createInitialWindows(window.innerWidth));
  };

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;

    if (media.isDemo) {
      let lastMs = performance.now();
      let rafId = 0;
      const tick = (now: number) => {
        const dt = (now - lastMs) / 1000;
        lastMs = now;
        setCurrentTime((prev) => {
          const next = prev + dt;
          return next >= media.duration ? 0 : next;
        });
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    }

    const v = videoRef.current;
    if (!v) return;
    v.play().catch(() => setIsPlaying(false));

    let rafId = 0;
    const syncTime = () => {
      if (v.ended) {
        v.currentTime = 0;
        setCurrentTime(0);
        setIsPlaying(false);
        return;
      }
      setCurrentTime(v.currentTime);
      rafId = requestAnimationFrame(syncTime);
    };
    rafId = requestAnimationFrame(syncTime);
    return () => {
      cancelAnimationFrame(rafId);
      v.pause();
    };
  }, [isPlaying, media.isDemo, media.duration]);

  const handleSeek = (time: number) => {
    const clamped = Math.max(0, Math.min(media.duration, time));
    setCurrentTime(clamped);
    if (!media.isDemo && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const handleImportFile = (file: File) => {
    if (media.url) URL.revokeObjectURL(media.url);
    if (renderedVideoUrl) URL.revokeObjectURL(renderedVideoUrl);
    setRenderedVideoUrl(null);
    setIsPlaying(false);
    setUploadedFile(file);
    setTrackingError(null);
    setTranscribeError(null);

    const objectUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = objectUrl;
    probe.onloadedmetadata = () => {
      const dur =
        Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 10;
      setMedia({
        name: file.name,
        url: objectUrl,
        duration: dur,
        width: probe.videoWidth || 1920,
        height: probe.videoHeight || 1080,
        isDemo: false,
      });
      setCurrentTime(0);
      setClipStart(0);
      setClipDuration(Math.min(5, dur));
      setClipError(null);
      setClipNotice(null);
      setCutPoints([]);
      setKeyframes([
        {
          id: `kf-init-${Date.now()}`,
          time: 0,
          centerX: 0.5,
          centerY: 0.5,
          zoom: 1,
          label: 'Tengah',
          source: 'manual',
        },
      ]);
      setSubtitles([]);
    };
  };

  const handleLoadDemo = () => {
    if (media.url) URL.revokeObjectURL(media.url);
    setUploadedFile(null);
    setIsPlaying(false);
    setMedia({
      name: 'Demo Studio Landscape.mp4',
      url: '',
      duration: DEMO_VIDEO_DURATION,
      width: DEMO_VIDEO_WIDTH,
      height: DEMO_VIDEO_HEIGHT,
      isDemo: true,
    });
    setCurrentTime(1.2);
    setClipStart(0);
    setClipDuration(Math.min(5, DEMO_VIDEO_DURATION));
    setClipError(null);
    setClipNotice(null);
    setCutPoints([]);
    setKeyframes(DEMO_INITIAL_KEYFRAMES);
    setSubtitles(DEMO_INITIAL_SUBTITLES);
    setTrackingError(null);
    setTranscribeError(null);
  };

  const handleManualDragCrop = (centerX: number, centerY: number) => {
    setManualCrop((prev) => ({ ...prev, centerX, centerY }));
    if (cropMode === 'auto') {
      setCropMode('manual');
    }
  };

  const handleAddKeyframeAtCurrent = () => {
    const newKf: CropKeyframe = {
      id: `kf-${Date.now()}`,
      time: Number(currentTime.toFixed(2)),
      centerX: manualCrop.centerX,
      centerY: manualCrop.centerY,
      zoom: manualCrop.zoom,
      label: 'Manual',
      source: 'manual',
    };
    setKeyframes((prev) =>
      [...prev.filter((k) => Math.abs(k.time - newKf.time) > 0.15), newKf].sort(
        (a, b) => a.time - b.time
      )
    );
  };

  const handleRunAutoTrack = async (subjectHint: string) => {
    setIsTracking(true);
    setTrackingError(null);
    try {
      const sampleCount = Math.min(10, Math.max(4, Math.round(media.duration / 2)));
      const frames = await sampleFramesForTracking(
        videoRef.current,
        media.isDemo,
        media.duration,
        sampleCount
      );

      const res = await fetch('/api/ai/detect-subject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frames,
          promptHint: subjectHint,
          provider: aiConfig.provider,
          geminiModel: aiConfig.geminiVisionModel,
          openaiConfig:
            aiConfig.provider === 'openai'
              ? {
                  baseUrl: aiConfig.openaiBaseUrl,
                  apiKey: aiConfig.openaiApiKey,
                  visionModel: aiConfig.openaiVisionModel,
                  visionFallbacks: aiConfig.openaiVisionFallbacks,
                  fallbackToGemini: aiConfig.fallbackToGemini,
                }
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menjalankan Smart Cropping AI.');
      }

      if (data.model) {
        setLastAiRun({
          provider: String(data.provider || aiConfig.provider),
          model: String(data.model),
          fallbackUsed: Boolean(data.fallbackUsed),
        });
      }

      const rawTracks: CropKeyframe[] = (data.tracks || []).map(
        (
          t: { time: number; centerX: number; centerY: number; label?: string },
          idx: number
        ) => ({
          id: `ai-kf-${Date.now()}-${idx}`,
          time: Number(t.time) || 0,
          centerX: Number(t.centerX) ?? 0.5,
          centerY: Number(t.centerY) ?? 0.5,
          zoom: 1.05,
          label: t.label || 'Subjek AI',
          source: 'ai' as const,
        })
      );

      const stabilized = applyDeadzoneFilter(rawTracks, deadzone);
      setKeyframes(stabilized);
      setCropMode('auto');
    } catch (err) {
      setTrackingError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat analisis AI.'
      );
    } finally {
      setIsTracking(false);
    }
  };

  const handleDetectActiveSpeaker = async () => {
    if (media.isDemo || !uploadedFile) {
      setSpeakerError('Impor video nyata terlebih dahulu untuk deteksi pembicara aktif.');
      return;
    }
    setIsDetectingSpeaker(true);
    setSpeakerError(null);
    setSpeakerNotice(null);
    try {
      const regionStart = clipStart;
      const regionEnd = Math.min(media.duration, clipStart + clipDuration);
      const span = Math.max(0.5, regionEnd - regionStart);
      const sampleCount = Math.min(16, Math.max(6, Math.round(span / 2)));

      const frames = await sampleFramesForTracking(
        videoRef.current,
        media.isDemo,
        media.duration,
        sampleCount,
        regionStart,
        regionEnd
      );

      const res = await fetch('/api/ai/active-speaker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frames,
          provider: aiConfig.provider,
          geminiModel: aiConfig.geminiVisionModel,
          openaiConfig:
            aiConfig.provider === 'openai'
              ? {
                  baseUrl: aiConfig.openaiBaseUrl,
                  apiKey: aiConfig.openaiApiKey,
                  visionModel: aiConfig.openaiVisionModel,
                  visionFallbacks: aiConfig.openaiVisionFallbacks,
                  fallbackToGemini: aiConfig.fallbackToGemini,
                }
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mendeteksi pembicara aktif.');
      }

      if (data.model) {
        setLastAiRun({
          provider: String(data.provider || aiConfig.provider),
          model: String(data.model),
          fallbackUsed: Boolean(data.fallbackUsed),
        });
      }

      // Build speaker-following crop keyframes with a hold-on-gap rule:
      // keep framing the current speaker while silent, switch only when a
      // different speaker is clearly talking. This avoids jitter between people.
      const sorted = [...(data.tracks || [])].sort(
        (a: { time: number }, b: { time: number }) => a.time - b.time
      );
      const built: CropKeyframe[] = [];
      let activeId = sorted.length ? Number(sorted[0].speakerId) || 0 : 0;
      let lastCx = 0.5;
      let lastCy = 0.4;
      sorted.forEach((t: {
        time: number; centerX: number; centerY: number; speakerId?: number;
        isSpeaking?: boolean; label?: string;
      }, idx: number) => {
        const speaking = t.isSpeaking !== false;
        const sid = Number.isFinite(Number(t.speakerId)) ? Math.round(Number(t.speakerId)) : activeId;
        let cx: number;
        let cy: number;
        if (!speaking) {
          cx = lastCx;
          cy = lastCy;
        } else if (sid !== activeId) {
          activeId = sid;
          cx = Number(t.centerX);
          cy = Number(t.centerY);
        } else {
          cx = Number(t.centerX);
          cy = Number(t.centerY);
        }
        if (!Number.isFinite(cx)) cx = lastCx;
        if (!Number.isFinite(cy)) cy = lastCy;
        lastCx = cx;
        lastCy = cy;
        built.push({
          id: `spk-kf-${Date.now()}-${idx}`,
          time: Number(t.time) || 0,
          centerX: cx,
          centerY: cy,
          zoom: 1.18,
          label: t.label || 'Pembicara Aktif',
          source: 'ai' as const,
        });
      });

      const stabilized = applyDeadzoneFilter(built, deadzone);
      setKeyframes(stabilized);
      setCropMode('auto');
      setSpeakerNotice(
        `Auto-reframe pembicara aktif diterapkan pada ${built.length} titik (${regionStart.toFixed(0)}s–${regionEnd.toFixed(0)}s).`
      );
    } catch (err) {
      setSpeakerError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat deteksi pembicara.'
      );
    } finally {
      setIsDetectingSpeaker(false);
    }
  };

  const handleRunTranscribe = async () => {
    setTranscribeError(null);
    if (media.isDemo || !uploadedFile) {
      setTranscribeError(
        'Video demo tidak memiliki audio ucapan. Impor file video MP4/WebM/MOV terlebih dahulu untuk transkripsi AI otomatis.'
      );
      return;
    }

    setIsTranscribing(true);
    try {
      const { audioBase64, mimeType } = await extractAudioWavBase64(uploadedFile);
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          duration: media.duration,
          language: aiConfig.language,
          provider: aiConfig.provider,
          openaiConfig:
            aiConfig.provider === 'openai'
              ? {
                  baseUrl: aiConfig.openaiBaseUrl,
                  apiKey: aiConfig.openaiApiKey,
                  transcriptionModel: aiConfig.openaiTranscriptionModel,
                  transcriptionFallbacks: aiConfig.openaiTranscriptionFallbacks,
                  fallbackToGemini: aiConfig.fallbackToGemini,
                }
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mentranskripsi audio.');
      }

      if (data.model) {
        setLastAiRun({
          provider: String(data.provider || aiConfig.provider),
          model: String(data.model),
          fallbackUsed: Boolean(data.fallbackUsed),
        });
      }

      const words: SubtitleWord[] = (data.words || []).map(
        (w: { word: string; start: number; end: number }, idx: number) => ({
          id: `sub-${Date.now()}-${idx}`,
          word: w.word,
          start: Number(w.start) || 0,
          end: Number(w.end) || 0.3,
        })
      );
      setSubtitles(words);
      setSubtitlesEnabled(true);
    } catch (err) {
      setTranscribeError(
        err instanceof Error ? err.message : 'Gagal memproses audio video.'
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleStartRender = async () => {
    if (renderedVideoUrl) {
      URL.revokeObjectURL(renderedVideoUrl);
      setRenderedVideoUrl(null);
    }
    setRenderError(null);
    setRenderProgress(0);
    setIsPlaying(false);
    setIsRendering(true);

    const controller = new AbortController();
    renderAbortRef.current = controller;

    try {
      const result = await renderVerticalVideo({
        videoEl: videoRef.current,
        isDemo: media.isDemo,
        duration: media.duration,
        sourceWidth: media.width,
        sourceHeight: media.height,
        aspectRatio,
        cropMode,
        manualCrop,
        keyframes,
        smoothing,
        subtitles: subtitlesEnabled ? subtitles : [],
        subtitleStyle,
        exportSettings,
        onProgress: setRenderProgress,
        signal: controller.signal,
      });

      const url = URL.createObjectURL(result.blob);
      setRenderedVideoUrl(url);
      setRenderedExtension(result.extension);
      setRenderedFileSizeMb(result.blob.size / (1024 * 1024));
    } catch (err) {
      setRenderError(
        err instanceof Error ? err.message : 'Gagal merender video.'
      );
    } finally {
      setIsRendering(false);
      renderAbortRef.current = null;
    }
  };

  const handleCancelRender = () => {
    renderAbortRef.current?.abort();
  };

  // ---- Clip & Save handlers ----
  const handleSetClipStart = (raw: number) => {
    const v = Number.isFinite(raw) ? raw : 0;
    setClipStart(Math.max(0, Math.min(media.duration - 0.5, v)));
  };

  const handleSetClipDuration = (raw: number) => {
    const v = Number.isFinite(raw) ? raw : 0.5;
    const maxDur = Math.max(0.5, media.duration - clipStart);
    setClipDuration(Math.max(0.5, Math.min(maxDur, v)));
  };

  const handleMarkIn = () => {
    // Keep the existing Out point; move In to the playhead and adjust duration.
    const currentOut = Math.min(media.duration, clipStart + clipDuration);
    const inT = Math.max(0, Math.min(media.duration - 0.5, Number(currentTime.toFixed(2))));
    setClipStart(inT);
    setClipDuration(Math.max(0.5, Number((currentOut - inT).toFixed(2))));
  };

  const handleMarkOut = () => {
    // Keep the existing In point; move Out to the playhead.
    const outT = Math.min(
      media.duration,
      Math.max(clipStart + 0.5, Number(currentTime.toFixed(2)))
    );
    setClipDuration(Number((outT - clipStart).toFixed(2)));
  };

  // Keyboard shortcuts: I = Mark In, O = Mark Out (ignored while busy or typing).
  const markHandlersRef = useRef<{ in: () => void; out: () => void; busy: boolean }>({
    in: () => {},
    out: () => {},
    busy: false,
  });
  useEffect(() => {
    markHandlersRef.current = {
      in: handleMarkIn,
      out: handleMarkOut,
      busy: isClipping || isRendering,
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'i') {
        e.preventDefault();
        markHandlersRef.current.in();
      } else if (key === 'o') {
        e.preventDefault();
        markHandlersRef.current.out();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const renderRegionToCollection = async (startRaw: number, endRaw: number) => {
    if (media.isDemo || !uploadedFile) {
      setClipError('Impor video nyata terlebih dahulu untuk membuat klip.');
      return;
    }
    const start = Math.max(0, Math.min(startRaw, media.duration - 0.2));
    const end = Math.min(media.duration, Math.max(start + 0.2, endRaw));
    if (end - start < 0.2) {
      setClipError('Rentang klip terlalu pendek (minimal 0,2 detik).');
      return;
    }

    setIsClipping(true);
    setClipError(null);
    setClipNotice(null);
    setClipProgress(0);
    const controller = new AbortController();
    clipAbortRef.current = controller;

    try {
      const result = await renderVerticalVideo({
        videoEl: videoRef.current,
        isDemo: media.isDemo,
        duration: media.duration,
        sourceWidth: media.width,
        sourceHeight: media.height,
        aspectRatio,
        cropMode,
        manualCrop,
        keyframes,
        smoothing,
        subtitles: subtitlesEnabled ? subtitles : [],
        subtitleStyle,
        exportSettings,
        clipStart: start,
        clipEnd: end,
        onProgress: setClipProgress,
        signal: controller.signal,
      });

      const url = URL.createObjectURL(result.blob);
      const clip: ClipRecord = {
        id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `Klip ${clips.length + 1} · ${start.toFixed(1)}–${end.toFixed(1)}s`,
        createdAt: Date.now(),
        sourceName: media.name,
        clipStart: Number(start.toFixed(2)),
        clipEnd: Number(end.toFixed(2)),
        duration: Number((end - start).toFixed(2)),
        videoUrl: url,
        mimeType: result.mimeType,
        extension: result.extension,
        sizeMb: result.blob.size / (1024 * 1024),
        snapshot: {
          aspectRatio,
          cropMode,
          manualCrop,
          smoothing,
          deadzone,
          keyframes,
          subtitles,
          subtitlesEnabled,
          subtitleStyle,
          exportSettings,
        },
      };
      setClips((prev) => [clip, ...prev]);
      setClipNotice(`Klip ${clip.duration.toFixed(1)}s ditambahkan ke Koleksi Clip.`);
    } catch (err) {
      setClipError(
        err instanceof Error ? err.message : 'Gagal membuat klip.'
      );
    } finally {
      setIsClipping(false);
      clipAbortRef.current = null;
    }
  };

  const handleCreateClip = () => {
    const start = clipStart;
    const end = Math.min(media.duration, clipStart + clipDuration);
    return renderRegionToCollection(start, end);
  };

  const handleClipSegment = (start: number, end: number) => {
    return renderRegionToCollection(start, end);
  };

  // ---- Video Track: Cut & Trim ----
  const handleAddCutAtPlayhead = () => {
    const inT = clipStart;
    const outT = Math.min(media.duration, clipStart + clipDuration);
    const t = Number(currentTime.toFixed(2));
    if (t <= inT + 0.2 || t >= outT - 0.2) {
      setClipNotice('Posisikan playhead di dalam rentang In–Out untuk melakukan Cut.');
      return;
    }
    setCutPoints((prev) => {
      if (prev.some((c) => Math.abs(c - t) < 0.2)) return prev;
      return [...prev, t].sort((a, b) => a - b);
    });
  };

  const handleRemoveCut = (time: number) => {
    setCutPoints((prev) => prev.filter((c) => Math.abs(c - time) > 0.05));
  };

  const handleClearCuts = () => setCutPoints([]);

  const handleTrimIn = (t: number) => {
    const outT = Math.min(media.duration, clipStart + clipDuration);
    const inT = Math.max(0, Math.min(t, outT - 0.5));
    setClipStart(Number(inT.toFixed(2)));
    setClipDuration(Number((outT - inT).toFixed(2)));
    setCutPoints((prev) => prev.filter((c) => c > inT + 0.2 && c < outT - 0.2));
  };

  const handleTrimOut = (t: number) => {
    const outT = Math.min(media.duration, Math.max(clipStart + 0.5, t));
    setClipDuration(Number((outT - clipStart).toFixed(2)));
    setCutPoints((prev) => prev.filter((c) => c > clipStart + 0.2 && c < outT - 0.2));
  };

  const handleCancelClip = () => {
    clipAbortRef.current?.abort();
  };

  const handleDeleteClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.videoUrl);
      return prev.filter((c) => c.id !== id);
    });
  };

  const handleLoadClipToEditor = (clip: ClipRecord) => {
    const s = clip.snapshot;
    setAspectRatio(s.aspectRatio);
    setCropMode(s.cropMode);
    setManualCrop(s.manualCrop);
    setSmoothing(s.smoothing);
    setDeadzone(s.deadzone);
    setKeyframes(s.keyframes);
    setSubtitles(s.subtitles);
    setSubtitlesEnabled(s.subtitlesEnabled);
    setSubtitleStyle(s.subtitleStyle);
    setExportSettings(s.exportSettings);
    setClipStart(clip.clipStart);
    setClipDuration(clip.duration);
    handleSeek(clip.clipStart);
    setClipNotice(`Setting "${clip.title}" dimuat ke editor untuk pengeditan lanjutan.`);
  };

  // Workspace Auth & Project Handlers (Server SQLite + Local Backup)
  const handleLoginWorkspace = async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    setProjectNotice(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok || !data?.token || !data?.user) {
        setAuthError(data?.error || 'Email atau kata sandi tidak sesuai.');
        return;
      }
      setUser(data.user);
      setAuthToken(data.token);
      await fetchAndSyncUserProjects(data.user, data.token);
    } catch {
      setAuthError('Tidak dapat terhubung ke server akun.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegisterWorkspace = async (
    email: string,
    displayName: string,
    password: string
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    setProjectNotice(null);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, displayName, password }),
      });
      const data = await res.json();
      if (!res.ok || !data?.token || !data?.user) {
        setAuthError(data?.error || 'Gagal membuat akun baru.');
        return;
      }
      setUser(data.user);
      setAuthToken(data.token);
      await fetchAndSyncUserProjects(data.user, data.token);
    } catch {
      setAuthError('Tidak dapat terhubung ke server akun.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOutWorkspace = () => {
    setUser(null);
    setAuthToken(null);
    setWorkspaceProjects([]);
    setActiveProjectId(null);
    setProjectNotice(null);
    setAuthError(null);
  };

  const buildCurrentDraft = (title: string) => ({
    title,
    mediaName: media.name,
    mediaWidth: media.width,
    mediaHeight: media.height,
    mediaDuration: media.duration,
    isDemo: media.isDemo,
    aspectRatio,
    cropMode,
    manualCenterX: manualCrop.centerX,
    manualCenterY: manualCrop.centerY,
    manualZoom: manualCrop.zoom,
    smoothing,
    deadzone,
    keyframes,
    subtitles,
    subtitlesEnabled,
    subtitleStyle,
    exportPreset: exportSettings.preset,
  });

  const handleSaveNewProject = async (rawTitle: string) => {
    if (!user || !authToken) return;
    const titleCheck = validateProjectTitle(rawTitle);
    if (!titleCheck.valid) {
      setProjectNotice({ ok: false, message: titleCheck.error || 'Judul wajib diisi.' });
      return;
    }
    setSavingProject(true);
    setProjectNotice(null);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(buildCurrentDraft(titleCheck.title)),
      });
      const data = await res.json();
      if (!res.ok || !data?.project) {
        setProjectNotice({ ok: false, message: data?.error || 'Gagal menyimpan proyek.' });
        return;
      }
      const nextList = sortProjectsByRecent([data.project, ...workspaceProjects]);
      setWorkspaceProjects(nextList);
      setActiveProjectId(data.project.id);
      await saveUserProjectsLocalMirror(user.email, nextList);
      setProjectNotice({ ok: true, message: `Proyek "${titleCheck.title}" disimpan ke akun.` });
    } catch {
      setProjectNotice({ ok: false, message: 'Gagal menyimpan proyek ke server.' });
    } finally {
      setSavingProject(false);
    }
  };

  const handleUpdateActiveProject = async (rawTitle: string) => {
    if (!user || !authToken || !activeProjectId) return;
    const titleCheck = validateProjectTitle(rawTitle);
    if (!titleCheck.valid) {
      setProjectNotice({ ok: false, message: titleCheck.error || 'Judul wajib diisi.' });
      return;
    }
    setSavingProject(true);
    setProjectNotice(null);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(activeProjectId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(buildCurrentDraft(titleCheck.title)),
      });
      const data = await res.json();
      if (!res.ok || !data?.project) {
        setProjectNotice({ ok: false, message: data?.error || 'Gagal memperbarui proyek.' });
        return;
      }
      const nextList = sortProjectsByRecent(
        workspaceProjects.map((p) => (p.id === activeProjectId ? data.project : p))
      );
      setWorkspaceProjects(nextList);
      await saveUserProjectsLocalMirror(user.email, nextList);
      setProjectNotice({ ok: true, message: `Proyek "${titleCheck.title}" diperbarui.` });
    } catch {
      setProjectNotice({ ok: false, message: 'Gagal memperbarui proyek.' });
    } finally {
      setSavingProject(false);
    }
  };

  const handleLoadProject = (proj: CloudProjectRecord) => {
    setActiveProjectId(proj.id);
    setActiveProjectTitle(proj.title);
    setCutPoints([]);
    setClipStart(0);
    setClipDuration(Math.min(5, proj.mediaDuration || 5));
    setAspectRatio(proj.aspectRatio);
    setCropMode(proj.cropMode);
    setManualCrop({
      centerX: proj.manualCenterX,
      centerY: proj.manualCenterY,
      zoom: proj.manualZoom,
    });
    setSmoothing(proj.smoothing);
    setDeadzone(proj.deadzone);
    setKeyframes(proj.keyframes || []);
    setSubtitles(proj.subtitles || []);
    setSubtitlesEnabled(proj.subtitlesEnabled);
    setSubtitleStyle(proj.subtitleStyle);

    const presetMeta = EXPORT_PRESETS.find((p) => p.id === (proj.exportPreset as ExportPresetId));
    if (presetMeta) {
      setExportSettings((prev) => ({
        ...prev,
        preset: presetMeta.id,
        width: presetMeta.width,
        height: presetMeta.height,
        fps: presetMeta.fps,
        bitrateMbps: presetMeta.bitrateMbps,
      }));
    }

    if (proj.isDemo) {
      if (media.url) URL.revokeObjectURL(media.url);
      setUploadedFile(null);
      setIsPlaying(false);
      setMedia({
        name: 'Demo Studio Landscape.mp4',
        url: '',
        duration: DEMO_VIDEO_DURATION,
        width: DEMO_VIDEO_WIDTH,
        height: DEMO_VIDEO_HEIGHT,
        isDemo: true,
      });
      setProjectNotice({ ok: true, message: `Proyek "${proj.title}" dimuat.` });
    } else if (media.name === proj.mediaName && !media.isDemo) {
      setProjectNotice({ ok: true, message: `Proyek "${proj.title}" dimuat.` });
    } else {
      setProjectNotice({
        ok: true,
        message: `Pengaturan "${proj.title}" dimuat. Klik Import Video untuk memuat ulang file lokal "${proj.mediaName}".`,
      });
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!user || !authToken) return;
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setProjectNotice({ ok: false, message: data?.error || 'Gagal menghapus proyek.' });
        return;
      }
      const nextList = workspaceProjects.filter((p) => p.id !== projectId);
      setWorkspaceProjects(nextList);
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
      await saveUserProjectsLocalMirror(user.email, nextList);
      setProjectNotice({ ok: true, message: 'Proyek dihapus dari akun Anda.' });
    } catch {
      setProjectNotice({ ok: false, message: 'Gagal menghapus proyek.' });
    }
  };

  const handleExportProjectJson = (proj: CloudProjectRecord) => {
    const json = serializeProjectBackup(proj);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = proj.title.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 48) || 'proyek';
    a.href = url;
    a.download = `${safeName}.smartclip.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProjectJson = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parseProjectBackup(raw, user?.id || 'local-user');
      if (!parsed) {
        setProjectNotice({ ok: false, message: 'Format file proyek .json tidak valid.' });
        return;
      }
      handleLoadProject(parsed);

      if (user && authToken) {
        const res = await fetch('/api/projects', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(parsed),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.project) {
            const nextList = sortProjectsByRecent([data.project, ...workspaceProjects]);
            setWorkspaceProjects(nextList);
            setActiveProjectId(data.project.id);
            await saveUserProjectsLocalMirror(user.email, nextList);
            setProjectNotice({
              ok: true,
              message: `Proyek "${data.project.title}" berhasil diimpor & disimpan ke akun.`,
            });
          }
        }
      }
    } catch {
      setProjectNotice({ ok: false, message: 'Gagal membaca file proyek .json.' });
    }
  };

  const windowNavItems: Array<{ id: WindowId; label: string; icon: React.ReactNode }> = [
    { id: 'crop', label: 'Smart Crop', icon: <Crop className="w-3.5 h-3.5" /> },
    { id: 'subtitles', label: 'Subtitle', icon: <Captions className="w-3.5 h-3.5" /> },
    { id: 'export', label: 'Ekspor', icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'ai-settings', label: 'Provider AI', icon: <Bot className="w-3.5 h-3.5" /> },
    {
      id: 'projects',
      label: user ? 'Proyek Saya' : 'Akun & Proyek',
      icon: <FolderKanban className="w-3.5 h-3.5" />,
    },
    { id: 'clips', label: 'Koleksi Clip', icon: <Scissors className="w-3.5 h-3.5" /> },
    { id: 'track', label: 'Video Track', icon: <Film className="w-3.5 h-3.5" /> },
  ];

  // Derived clip window (Mark In / Mark Out) for the preview timeline + panel.
  const clipIn = clipStart;
  const clipOut = Math.min(media.duration, clipStart + clipDuration);

  // Compute safe central stage insets on desktop so edge-docked windows never clip the preview
  let stageLeftInset = 20;
  let stageRightInset = 20;
  if (viewportWidth >= 1024) {
    Object.values(windows).forEach((w) => {
      if (!w.open || w.minimized) return;
      if (w.x <= 120) {
        stageLeftInset = Math.max(stageLeftInset, w.x + w.width + 18);
      } else if (w.x + w.width >= viewportWidth - 120) {
        stageRightInset = Math.max(stageRightInset, viewportWidth - w.x + 18);
      }
    });
  }

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden ${
        theme === 'dark' ? 'studio-grid-dark text-slate-100' : 'studio-grid-light text-slate-900'
      }`}
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportFile(f);
          e.target.value = '';
        }}
      />

      {/* Top Navigation Bar (3-zone contract) */}
      <header className="fixed top-0 inset-x-0 z-50 h-14 px-4 sm:px-6 flex items-center justify-between gap-8 border-b border-slate-200/80 dark:border-slate-800/90 bg-white/85 dark:bg-[#141920]/85 backdrop-blur-md">
        {/* Zone 1: Brand Title */}
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          SmartCLIP
        </span>

        {/* Zone 2: Flexible Window Switchers */}
        <nav aria-label="Jendela Studio" className="flex items-center gap-1.5 overflow-x-auto">
          {windowNavItems.map((item) => {
            const isOpen = windows[item.id].open;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleWindow(item.id)}
                aria-pressed={isOpen}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isOpen
                    ? 'bg-[#2f6f75]/12 text-[#265c61] dark:bg-[#45939a]/20 dark:text-[#86cfd6]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action & Studio Theme Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={resetWorkspaceLayout}
            title="Reset tata letak jendela"
            aria-label="Reset tata letak jendela"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Beralih ke Tema Terang' : 'Beralih ke Tema Gelap'}
            aria-label={theme === 'dark' ? 'Beralih ke Tema Terang' : 'Beralih ke Tema Gelap'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Video
          </button>
        </div>
      </header>

      {/* Spacious Central Video Preview Stage */}
      <VideoPreviewStage
        media={media}
        videoRef={videoRef}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        currentTime={currentTime}
        onSeek={handleSeek}
        aspectRatio={aspectRatio}
        cropMode={cropMode}
        manualCrop={manualCrop}
        onManualDragCrop={handleManualDragCrop}
        keyframes={keyframes}
        smoothing={smoothing}
        subtitles={subtitles}
        subtitleStyle={subtitleStyle}
        subtitlesEnabled={subtitlesEnabled}
        onImportFile={handleImportFile}
        onLoadDemo={handleLoadDemo}
        onMarkIn={handleMarkIn}
        onMarkOut={handleMarkOut}
        clipIn={clipIn}
        clipOut={clipOut}
        leftInset={stageLeftInset}
        rightInset={stageRightInset}
      />

      {/* Draggable, Collapsible, Closable Floating Windows */}
      <FloatingWindow
        win={windows.crop}
        onFocus={focusWindow}
        onMove={moveWindow}
        onToggleMinimize={toggleMinimizeWindow}
        onClose={closeWindow}
      >
        <SmartCropPanel
          cropMode={cropMode}
          onChangeCropMode={setCropMode}
          aspectRatio={aspectRatio}
          onChangeAspectRatio={setAspectRatio}
          manualCrop={manualCrop}
          onChangeManualCrop={setManualCrop}
          smoothing={smoothing}
          onChangeSmoothing={setSmoothing}
          deadzone={deadzone}
          onChangeDeadzone={setDeadzone}
          keyframes={keyframes}
          currentTime={currentTime}
          isTracking={isTracking}
          trackingError={trackingError}
          onRunAutoTrack={handleRunAutoTrack}
          onAddKeyframeAtCurrent={handleAddKeyframeAtCurrent}
          onDeleteKeyframe={(id) =>
            setKeyframes((prev) => prev.filter((k) => k.id !== id))
          }
          onSeekTo={handleSeek}
          onResetCrop={() => {
            setManualCrop({ centerX: 0.5, centerY: 0.5, zoom: 1 });
          }}
        />
      </FloatingWindow>

      <FloatingWindow
        win={windows.subtitles}
        onFocus={focusWindow}
        onMove={moveWindow}
        onToggleMinimize={toggleMinimizeWindow}
        onClose={closeWindow}
      >
        <SubtitleStudioPanel
          subtitles={subtitles}
          onChangeSubtitles={setSubtitles}
          style={subtitleStyle}
          onChangeStyle={setSubtitleStyle}
          currentTime={currentTime}
          isTranscribing={isTranscribing}
          transcribeError={transcribeError}
          onRunTranscribe={handleRunTranscribe}
          onSeekTo={handleSeek}
          subtitlesEnabled={subtitlesEnabled}
          onToggleSubtitlesEnabled={setSubtitlesEnabled}
        />
      </FloatingWindow>

      <FloatingWindow
        win={windows.export}
        onFocus={focusWindow}
        onMove={moveWindow}
        onToggleMinimize={toggleMinimizeWindow}
        onClose={closeWindow}
      >
        <ExportRenderPanel
          settings={exportSettings}
          onChangeSettings={setExportSettings}
          isRendering={isRendering}
          renderProgress={renderProgress}
          renderError={renderError}
          renderedVideoUrl={renderedVideoUrl}
          renderedExtension={renderedExtension}
          renderedFileSizeMb={renderedFileSizeMb}
          onStartRender={handleStartRender}
          onCancelRender={handleCancelRender}
        />
      </FloatingWindow>

      <FloatingWindow
        win={windows['ai-settings']}
        onFocus={focusWindow}
        onMove={moveWindow}
        onToggleMinimize={toggleMinimizeWindow}
        onClose={closeWindow}
      >
        <AiSettingsPanel
          config={aiConfig}
          onChangeConfig={setAiConfig}
          geminiServerConfigured={geminiConfigured}
          lastAiRun={lastAiRun}
        />
      </FloatingWindow>

      <FloatingWindow
        win={windows.projects}
        onFocus={focusWindow}
        onMove={moveWindow}
        onToggleMinimize={toggleMinimizeWindow}
        onClose={closeWindow}
      >
        <CloudProjectsPanel
          user={user}
          authLoading={authLoading}
          authError={authError}
          onLogin={handleLoginWorkspace}
          onRegister={handleRegisterWorkspace}
          onSignOut={handleSignOutWorkspace}
          projects={workspaceProjects}
          activeProjectId={activeProjectId}
          activeProjectTitle={activeProjectTitle}
          onChangeActiveTitle={setActiveProjectTitle}
          onSaveNewProject={handleSaveNewProject}
          onUpdateActiveProject={handleUpdateActiveProject}
          onLoadProject={handleLoadProject}
          onDeleteProject={handleDeleteProject}
          onExportProjectJson={handleExportProjectJson}
          onImportProjectJson={handleImportProjectJson}
          saving={savingProject}
          projectNotice={projectNotice}
        />
      </FloatingWindow>

      <FloatingWindow
        win={windows.clips}
        onFocus={focusWindow}
        onMove={moveWindow}
        onToggleMinimize={toggleMinimizeWindow}
        onClose={closeWindow}
      >
        <ClipStudioPanel
          mediaName={media.name}
          duration={media.duration}
          currentTime={currentTime}
          isDemo={media.isDemo}
          clipStart={clipStart}
          clipDuration={clipDuration}
          onChangeClipStart={handleSetClipStart}
          onChangeClipDuration={handleSetClipDuration}
          onMarkIn={handleMarkIn}
          onMarkOut={handleMarkOut}
          onSeek={handleSeek}
          isClipping={isClipping}
          clipProgress={clipProgress}
          clipError={clipError}
          clipNotice={clipNotice}
          onCreateClip={handleCreateClip}
          onCancelClip={handleCancelClip}
          clips={clips}
          onDeleteClip={handleDeleteClip}
          onLoadClipToEditor={handleLoadClipToEditor}
        />
      </FloatingWindow>

      <FloatingWindow
        win={windows.track}
        onFocus={focusWindow}
        onMove={moveWindow}
        onToggleMinimize={toggleMinimizeWindow}
        onClose={closeWindow}
      >
        <VideoTrackPanel
          mediaName={media.name}
          duration={media.duration}
          currentTime={currentTime}
          isDemo={media.isDemo}
          clipIn={clipIn}
          clipOut={clipOut}
          cutPoints={cutPoints}
          keyframes={keyframes}
          subtitles={subtitlesEnabled ? subtitles : []}
          onSeek={handleSeek}
          onTrimIn={handleTrimIn}
          onTrimOut={handleTrimOut}
          onMarkIn={handleMarkIn}
          onMarkOut={handleMarkOut}
          onAddCutAtPlayhead={handleAddCutAtPlayhead}
          onRemoveCut={handleRemoveCut}
          onClearCuts={handleClearCuts}
          onClipSegment={handleClipSegment}
          onDetectActiveSpeaker={handleDetectActiveSpeaker}
          isDetectingSpeaker={isDetectingSpeaker}
          speakerError={speakerError}
          speakerNotice={speakerNotice}
          isClipping={isClipping}
          clipNotice={clipNotice}
        />
      </FloatingWindow>
    </div>
  );
}
