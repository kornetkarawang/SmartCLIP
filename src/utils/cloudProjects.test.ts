import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClipProjectPayload,
  sanitizeProjectId,
  sortProjectsByRecent,
  validateProjectTitle,
} from './cloudProjects';

test('validateProjectTitle rejects blank titles and trims long strings', () => {
  assert.equal(validateProjectTitle('   ').valid, false);
  const ok = validateProjectTitle('  Podcast Shorts #1  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.title, 'Podcast Shorts #1');
  assert.equal(validateProjectTitle('a'.repeat(150)).title.length, 120);
});

test('sanitizeProjectId enforces Firestore safe ID pattern', () => {
  assert.equal(sanitizeProjectId('proj_01-abc'), 'proj_01-abc');
  assert.match(sanitizeProjectId('proj with spaces!'), /^[a-zA-Z0-9_-]+$/);
  assert.match(sanitizeProjectId(''), /^clip-\d+-[a-z0-9]+$/);
});

test('buildClipProjectPayload strips invalid bounds and matches schema caps', () => {
  const manyKeyframes = Array.from({ length: 80 }, (_, idx) => ({
    id: `kf ${idx}`,
    time: idx * 0.5,
    centerX: 1.5,
    centerY: -0.2,
    zoom: 5,
    source: 'ai' as const,
  }));

  const manySubtitles = Array.from({ length: 450 }, (_, idx) => ({
    id: `w-${idx}`,
    word: 'kata'.repeat(30),
    start: idx * 0.2,
    end: idx * 0.2 + 0.15,
  }));

  const payload = buildClipProjectPayload({
    id: 'my-proj-1',
    ownerId: 'user_123',
    title: 'Klip Vertikal Test',
    mediaName: 'interview.mp4',
    mediaWidth: 1920,
    mediaHeight: 1080,
    mediaDuration: 45,
    isDemo: false,
    aspectRatio: '9:16',
    cropMode: 'auto',
    manualCenterX: 2,
    manualCenterY: -1,
    manualZoom: 9,
    smoothing: 0.8,
    deadzone: 0.9,
    keyframes: manyKeyframes,
    subtitles: manySubtitles,
    subtitlesEnabled: true,
    subtitleStyle: {
      template: 'word-highlight',
      wordsPerLine: 15,
      fontSize: 200,
      yPosition: 120,
      primaryColor: '#FFFFFF',
      accentColor: '#2A9D8F',
      bgColor: 'rgba(0,0,0,0.7)',
      uppercase: true,
      strokeWidth: 30,
    },
    exportPreset: 'tiktok-1080',
  });

  assert.equal(payload.keyframes.length, 60);
  assert.equal(payload.keyframes[0].centerX, 1);
  assert.equal(payload.keyframes[0].centerY, 0);
  assert.equal(payload.keyframes[0].zoom, 3);
  assert.equal(payload.subtitles.length, 400);
  assert.equal(payload.subtitles[0].word.length, 80);
  assert.equal(payload.manualCenterX, 1);
  assert.equal(payload.manualCenterY, 0);
  assert.equal(payload.manualZoom, 3);
  assert.equal(payload.deadzone, 0.5);
  assert.equal(payload.subtitleStyle.wordsPerLine, 8);
  assert.equal(payload.subtitleStyle.fontSize, 120);
  assert.equal(payload.subtitleStyle.yPosition, 95);
  assert.equal(payload.subtitleStyle.strokeWidth, 10);
});

test('sortProjectsByRecent orders descending by updatedAt millis/seconds', () => {
  const base = buildClipProjectPayload({
    ownerId: 'u1',
    title: 'P1',
    mediaName: 'a.mp4',
    mediaWidth: 1280,
    mediaHeight: 720,
    mediaDuration: 10,
    isDemo: true,
    aspectRatio: '9:16',
    cropMode: 'auto',
    manualCenterX: 0.5,
    manualCenterY: 0.5,
    manualZoom: 1,
    smoothing: 0.5,
    deadzone: 0.04,
    keyframes: [],
    subtitles: [],
    subtitlesEnabled: true,
    subtitleStyle: {
      template: 'word-highlight',
      wordsPerLine: 3,
      fontSize: 40,
      yPosition: 75,
      primaryColor: '#fff',
      accentColor: '#2f6f75',
      bgColor: '#000',
      uppercase: false,
      strokeWidth: 2,
    },
    exportPreset: 'tiktok-1080',
  });

  const sorted = sortProjectsByRecent([
    { ...base, id: 'old', updatedAt: { seconds: 100 } },
    { ...base, id: 'newest', updatedAt: { toMillis: () => 500000 } },
    { ...base, id: 'mid', updatedAt: { seconds: 200 } },
  ]);

  assert.deepEqual(
    sorted.map((p) => p.id),
    ['newest', 'mid', 'old']
  );
});
