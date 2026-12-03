import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CloudProjectRecord } from '../types/studio';
import { buildClipProjectPayload, type ProjectDraftInput, validateProjectTitle } from '../utils/cloudProjects';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: number;
}

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  created_at: number;
}

interface ProjectRow {
  id: string;
  owner_id: string;
  title: string;
  payload_json: string;
  created_at: number;
  updated_at: number;
}

interface TokenPayload {
  sub: string;
  email: string;
  exp: number;
}

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FALLBACK_RUNTIME_SECRET = crypto.randomBytes(32).toString('hex');

export function resolveSessionSecret(override?: string): string {
  const fromArg = override?.trim();
  if (fromArg) return fromArg;
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  return FALLBACK_RUNTIME_SECRET;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signSessionToken(user: { id: string; email: string }, secret: string, nowMs = Date.now()): string {
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    exp: nowMs + TOKEN_TTL_MS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySessionToken(token: string, secret: string, nowMs = Date.now()): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  try {
    const expectedSig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as Partial<TokenPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowMs
    ) {
      return null;
    }
    return { sub: parsed.sub, email: parsed.email, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function resolveSafeDatabasePath(customPath?: string): string {
  if (customPath === ':memory:') return ':memory:';
  const baseDir = path.resolve(process.cwd(), '.data');
  fs.mkdirSync(baseDir, { recursive: true });
  const targetName = path.basename(customPath || 'smartclip.db');
  const resolved = path.resolve(baseDir, targetName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid database file path.');
  }
  return resolved;
}

export function createProjectStore(dbPath?: string, secretOverride?: string) {
  const safePath = resolveSafeDatabasePath(dbPath);
  const secret = resolveSessionSecret(secretOverride);
  const db = new DatabaseSync(safePath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_projects_owner_updated
      ON projects(owner_id, updated_at DESC);
  `);

  const stmtInsertUser = db.prepare(
    'INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const stmtFindUserByEmail = db.prepare(
    'SELECT id, email, display_name, password_hash, created_at FROM users WHERE email = ?'
  );
  const stmtFindUserById = db.prepare(
    'SELECT id, email, display_name, password_hash, created_at FROM users WHERE id = ?'
  );

  const stmtListProjectsByOwner = db.prepare(
    'SELECT id, owner_id, title, payload_json, created_at, updated_at FROM projects WHERE owner_id = ? ORDER BY updated_at DESC'
  );
  const stmtFindProjectByIdAndOwner = db.prepare(
    'SELECT id, owner_id, title, payload_json, created_at, updated_at FROM projects WHERE id = ? AND owner_id = ?'
  );
  const stmtInsertProject = db.prepare(
    'INSERT INTO projects (id, owner_id, title, payload_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const stmtUpdateProject = db.prepare(
    'UPDATE projects SET title = ?, payload_json = ?, updated_at = ? WHERE id = ? AND owner_id = ?'
  );
  const stmtDeleteProject = db.prepare(
    'DELETE FROM projects WHERE id = ? AND owner_id = ?'
  );

  function toPublicUser(row: UserRow): AuthUser {
    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      createdAt: row.created_at,
    };
  }

  function toProjectRecord(row: ProjectRow): CloudProjectRecord | null {
    try {
      const parsed = JSON.parse(row.payload_json) as CloudProjectRecord;
      return {
        ...parsed,
        id: row.id,
        ownerId: row.owner_id,
        title: row.title,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch {
      return null;
    }
  }

  return {
    registerUser(input: { email: string; displayName?: string; password: string }) {
      const email = normalizeEmail(String(input.email || ''));
      if (!email || email.length > 160 || !EMAIL_REGEX.test(email)) {
        return { ok: false as const, status: 400, error: 'Format email tidak valid.' };
      }
      const password = String(input.password || '');
      if (password.length < 6 || password.length > 128) {
        return {
          ok: false as const,
          status: 400,
          error: 'Kata sandi harus terdiri dari 6 hingga 128 karakter.',
        };
      }
      const rawName = String(input.displayName || '').trim() || email.split('@')[0] || 'Kreator';
      const displayName = rawName.slice(0, 80);

      const existing = stmtFindUserByEmail.get(email) as UserRow | undefined;
      if (existing) {
        return {
          ok: false as const,
          status: 409,
          error: 'Email ini sudah terdaftar. Silakan masuk dengan akun Anda.',
        };
      }

      const id = `usr-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      const now = Date.now();
      const passwordHash = hashPassword(password);
      stmtInsertUser.run(id, email, displayName, passwordHash, now);

      const user: AuthUser = { id, email, displayName, createdAt: now };
      const token = signSessionToken({ id: user.id, email: user.email }, secret, now);
      return { ok: true as const, user, token };
    },

    loginUser(input: { email: string; password: string }) {
      const email = normalizeEmail(String(input.email || ''));
      const password = String(input.password || '');
      if (!email || !password) {
        return { ok: false as const, status: 400, error: 'Email dan kata sandi wajib diisi.' };
      }

      const row = stmtFindUserByEmail.get(email) as UserRow | undefined;
      if (!row || !verifyPassword(password, row.password_hash)) {
        return { ok: false as const, status: 401, error: 'Email atau kata sandi tidak sesuai.' };
      }

      const user = toPublicUser(row);
      const token = signSessionToken({ id: user.id, email: user.email }, secret);
      return { ok: true as const, user, token };
    },

    authenticateToken(token: string): AuthUser | null {
      const payload = verifySessionToken(token, secret);
      if (!payload) return null;
      const row = stmtFindUserById.get(payload.sub) as UserRow | undefined;
      if (!row) return null;
      return toPublicUser(row);
    },

    listProjectsForUser(userId: string): CloudProjectRecord[] {
      const rows = stmtListProjectsByOwner.all(userId) as unknown as ProjectRow[];
      return rows
        .map(toProjectRecord)
        .filter((item): item is CloudProjectRecord => item !== null);
    },

    createProjectForUser(userId: string, draft: Omit<ProjectDraftInput, 'ownerId' | 'id'>) {
      const titleCheck = validateProjectTitle(String(draft.title || ''));
      if (!titleCheck.valid) {
        return { ok: false as const, status: 400, error: titleCheck.error || 'Judul proyek wajib diisi.' };
      }

      const payload = buildClipProjectPayload({
        ...draft,
        id: undefined,
        ownerId: userId,
        title: titleCheck.title,
      });
      const now = Date.now();
      const serialized = JSON.stringify(payload);
      stmtInsertProject.run(payload.id, userId, payload.title, serialized, now, now);

      return {
        ok: true as const,
        project: {
          ...payload,
          createdAt: now,
          updatedAt: now,
        } satisfies CloudProjectRecord,
      };
    },

    updateProjectForUser(
      userId: string,
      projectId: string,
      draft: Omit<ProjectDraftInput, 'ownerId' | 'id'>
    ) {
      const existing = stmtFindProjectByIdAndOwner.get(projectId, userId) as ProjectRow | undefined;
      if (!existing) {
        return {
          ok: false as const,
          status: 404,
          error: 'Proyek tidak ditemukan pada akun Anda.',
        };
      }

      const titleCheck = validateProjectTitle(String(draft.title || ''));
      if (!titleCheck.valid) {
        return { ok: false as const, status: 400, error: titleCheck.error || 'Judul proyek wajib diisi.' };
      }

      const payload = buildClipProjectPayload({
        ...draft,
        id: existing.id,
        ownerId: userId,
        title: titleCheck.title,
      });
      const now = Date.now();
      const serialized = JSON.stringify(payload);
      stmtUpdateProject.run(payload.title, serialized, now, existing.id, userId);

      return {
        ok: true as const,
        project: {
          ...payload,
          createdAt: existing.created_at,
          updatedAt: now,
        } satisfies CloudProjectRecord,
      };
    },

    deleteProjectForUser(userId: string, projectId: string) {
      const result = stmtDeleteProject.run(projectId, userId);
      if (result.changes === 0) {
        return {
          ok: false as const,
          status: 404,
          error: 'Proyek tidak ditemukan pada akun Anda.',
        };
      }
      return { ok: true as const };
    },

    close() {
      db.close();
    },
  };
}
