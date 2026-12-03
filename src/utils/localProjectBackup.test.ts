import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProjectBackup, serializeProjectBackup } from './localProjectBackup';
import { buildClipProjectPayload } from './cloudProjects';

test('serializeProjectBackup and parseProjectBackup round-trip safely', () => {
  const sample = buildClipProjectPayload({
    id: 'clip-abc',
    ownerId: 'usr-1',
    title: 'Video Promo Vertikal',
    mediaName: 'promo.mp4',
    mediaWidth: 1920,
    mediaHeight: 1080,
    mediaDuration: 18,
    isDemo: false,
    aspectRatio: '9:16',
    cropMode: 'auto',
    manualCenterX: 0.5,
    manualCenterY: 0.5,
    manualZoom: 1,
    smoothing: 0.75,
    deadzone: 0.04,
    keyframes: [],
    subtitles: [],
    subtitlesEnabled: true,
    subtitleStyle: {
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
    exportPreset: 'tiktok-1080',
  });

  const json = serializeProjectBackup(sample);
  const restored = parseProjectBackup(json, 'usr-2');
  assert.ok(restored);
  assert.equal(restored.title, 'Video Promo Vertikal');
  assert.equal(restored.ownerId, 'usr-2');
  assert.equal(restored.mediaName, 'promo.mp4');
});

test('parseProjectBackup rejects invalid payloads', () => {
  assert.equal(parseProjectBackup('not json'), null);
  assert.equal(parseProjectBackup('{"foo": 123}'), null);
});
