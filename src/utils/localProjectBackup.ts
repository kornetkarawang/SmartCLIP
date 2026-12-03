import type { CloudProjectRecord } from '../types/studio';
import { buildClipProjectPayload } from './cloudProjects';

const DB_NAME = 'smartclip_workspace_cache';
const STORE_NAME = 'user_projects';

export function serializeProjectBackup(project: CloudProjectRecord): string {
  return JSON.stringify(
    {
      format: 'smartclip-project-v1',
      exportedAt: new Date().toISOString(),
      project,
    },
    null,
    2
  );
}

export function parseProjectBackup(rawJson: string, ownerId = 'local-user'): CloudProjectRecord | null {
  try {
    const parsed = JSON.parse(rawJson) as { format?: string; project?: Partial<CloudProjectRecord> } | Partial<CloudProjectRecord>;
    const candidate =
      parsed && typeof parsed === 'object' && 'project' in parsed && parsed.project
        ? parsed.project
        : (parsed as Partial<CloudProjectRecord>);

    if (!candidate || typeof candidate !== 'object' || typeof candidate.title !== 'string') {
      return null;
    }

    return buildClipProjectPayload({
      id: candidate.id,
      ownerId,
      title: candidate.title,
      mediaName: candidate.mediaName || 'Video.mp4',
      mediaWidth: candidate.mediaWidth || 1280,
      mediaHeight: candidate.mediaHeight || 720,
      mediaDuration: candidate.mediaDuration || 10,
      isDemo: Boolean(candidate.isDemo),
      aspectRatio: candidate.aspectRatio || '9:16',
      cropMode: candidate.cropMode || 'auto',
      manualCenterX: candidate.manualCenterX ?? 0.5,
      manualCenterY: candidate.manualCenterY ?? 0.5,
      manualZoom: candidate.manualZoom ?? 1,
      smoothing: candidate.smoothing ?? 0.75,
      deadzone: candidate.deadzone ?? 0.04,
      keyframes: Array.isArray(candidate.keyframes) ? candidate.keyframes : [],
      subtitles: Array.isArray(candidate.subtitles) ? candidate.subtitles : [],
      subtitlesEnabled: candidate.subtitlesEnabled ?? true,
      subtitleStyle: candidate.subtitleStyle || {
        template: 'word-highlight',
        wordsPerLine: 3,
        fontSize: 42,
        yPosition: 76,
        primaryColor: '#FFFFFF',
        accentColor: '#2A9D8F',
        bgColor: 'rgba(15, 23, 42, 0.72)',
        uppercase: false,
        strokeWidth: 2,
      },
      exportPreset: candidate.exportPreset || 'tiktok-1080',
    });
  } catch {
    return null;
  }
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveUserProjectsLocalMirror(
  userEmail: string,
  projects: CloudProjectRecord[]
): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        cacheKey: userEmail.trim().toLowerCase(),
        projects,
        savedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Best-effort browser cache
  }
}

export async function loadUserProjectsLocalMirror(
  userEmail: string
): Promise<CloudProjectRecord[]> {
  try {
    const db = await openCacheDb();
    const record = await new Promise<{ projects?: CloudProjectRecord[] } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(userEmail.trim().toLowerCase());
      req.onsuccess = () => resolve(req.result as { projects?: CloudProjectRecord[] } | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return Array.isArray(record?.projects) ? record.projects : [];
  } catch {
    return [];
  }
}
