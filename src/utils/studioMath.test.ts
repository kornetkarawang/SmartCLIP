import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeadzoneFilter,
  computeCropRect,
  interpolateCropAtTime,
} from './cropEngine';
import {
  exportToSRT,
  getActiveSubtitleState,
  groupWordsIntoChunks,
} from './subtitleEngine';
import type { CropKeyframe, SubtitleWord } from '../types/studio';

test('computeCropRect converts 1920x1080 landscape to centered 9:16 crop', () => {
  const rect = computeCropRect(1920, 1080, '9:16', 0.5, 0.5, 1);
  assert.equal(rect.sh, 1080);
  assert.equal(rect.sw, 607.5);
  assert.equal(rect.sy, 0);
  assert.equal(rect.sx, 656.25);
});

test('computeCropRect clamps crop rectangle at left and right frame edges', () => {
  const leftEdge = computeCropRect(1920, 1080, '9:16', 0.0, 0.5, 1);
  assert.equal(leftEdge.sx, 0);

  const rightEdge = computeCropRect(1920, 1080, '9:16', 1.0, 0.5, 1);
  assert.equal(rightEdge.sx + rightEdge.sw, 1920);
});

test('interpolateCropAtTime smoothly interpolates between keyframes', () => {
  const keyframes: CropKeyframe[] = [
    { id: '1', time: 0, centerX: 0.2, centerY: 0.5, zoom: 1, source: 'manual' },
    { id: '2', time: 4, centerX: 0.8, centerY: 0.5, zoom: 1.4, source: 'manual' },
  ];
  const mid = interpolateCropAtTime(keyframes, 2, 0.75);
  assert.ok(Math.abs(mid.centerX - 0.5) < 0.001);
  assert.ok(Math.abs(mid.zoom - 1.2) < 0.001);

  const before = interpolateCropAtTime(keyframes, -1, 0.75);
  assert.equal(before.centerX, 0.2);

  const after = interpolateCropAtTime(keyframes, 10, 0.75);
  assert.equal(after.centerX, 0.8);
});

test('applyDeadzoneFilter suppresses sub-threshold AI tracking jitter', () => {
  const raw: CropKeyframe[] = [
    { id: '1', time: 0, centerX: 0.5, centerY: 0.5, zoom: 1, source: 'ai' },
    { id: '2', time: 1, centerX: 0.515, centerY: 0.51, zoom: 1, source: 'ai' },
    { id: '3', time: 2, centerX: 0.75, centerY: 0.5, zoom: 1, source: 'ai' },
  ];
  const filtered = applyDeadzoneFilter(raw, 0.04);
  assert.equal(filtered[1].centerX, 0.5);
  assert.equal(filtered[2].centerX, 0.75);
});

test('groupWordsIntoChunks and getActiveSubtitleState track word progress', () => {
  const words: SubtitleWord[] = [
    { id: 'w1', word: 'Halo', start: 0.2, end: 0.6 },
    { id: 'w2', word: 'kreator', start: 0.65, end: 1.1 },
    { id: 'w3', word: 'hebat!', start: 1.15, end: 1.7 },
    { id: 'w4', word: 'Ayo', start: 2.5, end: 2.8 },
    { id: 'w5', word: 'mulai', start: 2.85, end: 3.3 },
  ];

  const chunks = groupWordsIntoChunks(words, 3, 0.65);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].words.length, 3);
  assert.equal(chunks[1].words.length, 2);

  const state = getActiveSubtitleState(chunks, 0.875);
  assert.ok(state.chunk);
  assert.equal(state.activeWordIndex, 1);
  assert.ok(Math.abs(state.wordProgress - 0.5) < 0.01);
});

test('exportToSRT formats valid SRT blocks', () => {
  const words: SubtitleWord[] = [
    { id: 'w1', word: 'Smart', start: 0, end: 0.5 },
    { id: 'w2', word: 'CLIP', start: 0.5, end: 1.2 },
  ];
  const srt = exportToSRT(words, 4);
  assert.ok(srt.includes('00:00:00,000 --> 00:00:01,200'));
  assert.ok(srt.includes('Smart CLIP'));
});
