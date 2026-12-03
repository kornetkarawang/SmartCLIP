import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProjectStore,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './projectStore';

const sampleDraft = {
  title: 'Podcast Klip #1',
  mediaName: 'podcast.mp4',
  mediaWidth: 1920,
  mediaHeight: 1080,
  mediaDuration: 30,
  isDemo: false,
  aspectRatio: '9:16' as const,
  cropMode: 'auto' as const,
  manualCenterX: 0.5,
  manualCenterY: 0.48,
  manualZoom: 1.1,
  smoothing: 0.75,
  deadzone: 0.04,
  keyframes: [
    { id: 'kf-1', time: 0, centerX: 0.3, centerY: 0.5, zoom: 1.05, source: 'ai' as const },
  ],
  subtitles: [
    { id: 'w-1', word: 'Halo', start: 0.1, end: 0.5 },
  ],
  subtitlesEnabled: true,
  subtitleStyle: {
    template: 'word-highlight' as const,
    wordsPerLine: 3,
    fontSize: 42,
    yPosition: 76,
    primaryColor: '#FFFFFF',
    accentColor: '#2A9D8F',
    bgColor: 'rgba(15, 23, 42, 0.72)',
    uppercase: false,
    strokeWidth: 2,
  },
  exportPreset: 'tiktok-1080' as const,
};

test('password hashing uses unique random salts and verifies accurately', () => {
  const h1 = hashPassword('rahasia123');
  const h2 = hashPassword('rahasia123');
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('rahasia123', h1), true);
  assert.equal(verifyPassword('salah', h1), false);
});

test('session token signing rejects tampered or expired tokens', () => {
  const secret = 'test-secret-key-123456';
  const now = 1_700_000_000_000;
  const token = signSessionToken({ id: 'usr-1', email: 'a@example.com' }, secret, now);
  const valid = verifySessionToken(token, secret, now + 1000);
  assert.equal(valid?.sub, 'usr-1');

  const tampered = `${token.slice(0, -4)}abcd`;
  assert.equal(verifySessionToken(tampered, secret, now + 1000), null);
  assert.equal(verifySessionToken(token, secret, now + 8 * 24 * 60 * 60 * 1000), null);
});

test('createProjectStore isolates projects strictly per registered user', () => {
  const store = createProjectStore(':memory:', 'unit-test-secret');

  try {
    const regA = store.registerUser({
      email: 'CreatorA@Example.com',
      displayName: 'Creator A',
      password: 'passwordA',
    });
    assert.equal(regA.ok, true);
    if (!regA.ok) return;

    const dupA = store.registerUser({
      email: 'creatora@example.com',
      displayName: 'Duplicate',
      password: 'passwordA',
    });
    assert.equal(dupA.ok, false);
    if (!dupA.ok) assert.equal(dupA.status, 409);

    const regB = store.registerUser({
      email: 'creatorb@example.com',
      displayName: 'Creator B',
      password: 'passwordB',
    });
    assert.equal(regB.ok, true);
    if (!regB.ok) return;

    // Creator A saves a project
    const createdA = store.createProjectForUser(regA.user.id, sampleDraft);
    assert.equal(createdA.ok, true);
    if (!createdA.ok) return;

    // Creator A sees 1 project, Creator B sees 0
    assert.equal(store.listProjectsForUser(regA.user.id).length, 1);
    assert.equal(store.listProjectsForUser(regB.user.id).length, 0);

    // Creator B cannot update or delete Creator A's project
    const hijackUpdate = store.updateProjectForUser(regB.user.id, createdA.project.id, {
      ...sampleDraft,
      title: 'Diambil Alih',
    });
    assert.equal(hijackUpdate.ok, false);
    if (!hijackUpdate.ok) assert.equal(hijackUpdate.status, 404);

    const hijackDelete = store.deleteProjectForUser(regB.user.id, createdA.project.id);
    assert.equal(hijackDelete.ok, false);
    if (!hijackDelete.ok) assert.equal(hijackDelete.status, 404);

    // Creator A updates & deletes own project cleanly
    const updatedA = store.updateProjectForUser(regA.user.id, createdA.project.id, {
      ...sampleDraft,
      title: 'Podcast Klip Revisi',
    });
    assert.equal(updatedA.ok, true);
    if (updatedA.ok) assert.equal(updatedA.project.title, 'Podcast Klip Revisi');

    // Login verifies credentials and issues usable Bearer token
    const loginA = store.loginUser({ email: 'creatora@example.com', password: 'passwordA' });
    assert.equal(loginA.ok, true);
    if (loginA.ok) {
      const authed = store.authenticateToken(loginA.token);
      assert.equal(authed?.id, regA.user.id);
    }

    const deletedA = store.deleteProjectForUser(regA.user.id, createdA.project.id);
    assert.equal(deletedA.ok, true);
    assert.equal(store.listProjectsForUser(regA.user.id).length, 0);
  } finally {
    store.close();
  }
});
