/**
 * Pruuf Hooks — Session file management
 * Adapted from clawck's session implementation.
 */

import fs from 'fs';
import path from 'path';
import { SessionState, SessionEvent } from './types.js';

function sessionsDir(dataDir: string): string {
  return path.join(dataDir, 'hooks', 'sessions');
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function sessionPath(dataDir: string, sessionId: string): string {
  return path.join(sessionsDir(dataDir), `${sanitizeId(sessionId)}.json`);
}

function ensureDir(dataDir: string): void {
  const dir = sessionsDir(dataDir);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function saveSession(dataDir: string, state: SessionState): void {
  ensureDir(dataDir);
  fs.writeFileSync(sessionPath(dataDir, state.session_id), JSON.stringify(state, null, 2));
}

export function loadSession(dataDir: string, sessionId: string): SessionState | null {
  const p = sessionPath(dataDir, sessionId);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {
    return null;
  }
}

export function appendEvent(dataDir: string, sessionId: string, event: SessionEvent): SessionState | null {
  const state = loadSession(dataDir, sessionId);
  if (!state) return null;
  state.events.push(event);
  saveSession(dataDir, state);
  return state;
}

export function clearSession(dataDir: string, sessionId: string): void {
  const p = sessionPath(dataDir, sessionId);
  if (fs.existsSync(p)) {
    fs.unlinkSync(p);
  }
}

export function cleanStaleSessions(dataDir: string, maxAgeMs = 86400000): number {
  const dir = sessionsDir(dataDir);
  if (!fs.existsSync(dir)) return 0;

  let cleaned = 0;
  const now = Date.now();

  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json')) continue;
    const filePath = path.join(dir, file);
    try {
      const stat = fs.statSync(filePath);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(filePath);
        cleaned++;
      }
    } catch {
      // skip
    }
  }

  return cleaned;
}

export function listActiveSessions(dataDir: string): SessionState[] {
  const dir = sessionsDir(dataDir);
  if (!fs.existsSync(dir)) return [];

  const sessions: SessionState[] = [];
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json')) continue;
    try {
      const content = fs.readFileSync(path.join(dir, file), 'utf-8');
      sessions.push(JSON.parse(content));
    } catch {
      // skip
    }
  }
  return sessions;
}
