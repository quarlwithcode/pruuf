/**
 * Pruuf Hooks — Type definitions for shell lifecycle hooks
 */

export type HookEvent = 'prompt' | 'post-tool' | 'stop';

export type Platform = 'claude' | 'codex' | 'gemini' | 'cursor' | 'cline' | 'windsurf' | 'openclaw' | 'openrouter' | 'unknown';

export interface HookContext {
  session_id: string;
  platform: Platform;
  event: HookEvent;
  prompt?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  files_changed?: string[];
  cwd?: string;
  model?: string;
  agent?: string;
  raw: unknown;
}

export type EvidenceSignal = 'high' | 'medium' | 'noise';

export interface SessionEvent {
  timestamp: string;
  tool_name: string;
  signal: EvidenceSignal;
  files_changed: string[];
  tool_input?: Record<string, unknown>;
}

export interface SessionState {
  session_id: string;
  platform: Platform;
  prompt?: string;
  cwd?: string;
  started_at: string;
  events: SessionEvent[];
  outcome_id?: string;
}
