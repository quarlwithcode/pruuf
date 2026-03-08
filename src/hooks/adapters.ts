/**
 * Pruuf Hooks — Platform detection and normalization
 * Adapted from clawck's adapters with Pruuf-specific fields.
 */

import { Platform, HookContext, HookEvent } from './types.js';

export function detectPlatform(raw: Record<string, unknown>): Platform {
  // Claude Code: has hook_event_name, session_id, transcript_path
  if (raw.hook_event_name || raw.session_id && raw.transcript_path) return 'claude';
  if (raw.session_id && typeof raw.session_id === 'string' && raw.session_id.startsWith('session_')) return 'claude';

  // Codex CLI: has turn_id, thread_id
  if (raw.turn_id || raw.thread_id) return 'codex';

  // Gemini CLI: has GEMINI_SESSION_ID or context
  if (raw.GEMINI_SESSION_ID || (raw.context && typeof raw.context === 'object')) return 'gemini';

  // Cursor: has conversation_id, generation_id
  if (raw.conversation_id || raw.generation_id) return 'cursor';

  // Cline: has clineVersion, taskId
  if (raw.clineVersion || raw.taskId) return 'cline';

  // Windsurf: has agent_action_name
  if (raw.agent_action_name) return 'windsurf';

  return 'unknown';
}

export function normalizeHookContext(raw: Record<string, unknown>, event: HookEvent): HookContext {
  const platform = detectPlatform(raw);

  const base: HookContext = {
    session_id: '',
    platform,
    event,
    raw,
  };

  switch (platform) {
    case 'claude':
      return normalizeClaude(raw, base);
    case 'codex':
      return normalizeCodex(raw, base);
    case 'gemini':
      return normalizeGemini(raw, base);
    case 'cursor':
      return normalizeCursor(raw, base);
    case 'cline':
      return normalizeCline(raw, base);
    case 'windsurf':
      return normalizeWindsurf(raw, base);
    default:
      return normalizeGeneric(raw, base);
  }
}

function normalizeClaude(raw: Record<string, unknown>, base: HookContext): HookContext {
  base.session_id = str(raw.session_id) || 'unknown';
  base.cwd = str(raw.cwd);
  base.model = str(raw.model);

  // Prompt from input or message
  if (raw.input && typeof raw.input === 'object') {
    const input = raw.input as Record<string, unknown>;
    base.prompt = str(input.message) || str(input.prompt);
  }
  if (!base.prompt) base.prompt = str(raw.prompt) || str(raw.message);

  // Tool use data
  base.tool_name = str(raw.tool_name);
  if (raw.tool_input && typeof raw.tool_input === 'object') {
    base.tool_input = raw.tool_input as Record<string, unknown>;
    base.files_changed = extractFilesChanged(base.tool_input);
  }

  return base;
}

function normalizeCodex(raw: Record<string, unknown>, base: HookContext): HookContext {
  base.session_id = str(raw.thread_id) || str(raw.turn_id) || 'unknown';
  base.prompt = str(raw.prompt) || str(raw.message);
  base.tool_name = str(raw.tool_name) || str(raw.function_name);
  if (raw.tool_input && typeof raw.tool_input === 'object') {
    base.tool_input = raw.tool_input as Record<string, unknown>;
    base.files_changed = extractFilesChanged(base.tool_input);
  }
  return base;
}

function normalizeGemini(raw: Record<string, unknown>, base: HookContext): HookContext {
  base.session_id = str(raw.GEMINI_SESSION_ID) || 'unknown';
  base.prompt = str(raw.prompt) || str(raw.message);
  base.tool_name = str(raw.tool_name);
  if (raw.tool_input && typeof raw.tool_input === 'object') {
    base.tool_input = raw.tool_input as Record<string, unknown>;
    base.files_changed = extractFilesChanged(base.tool_input);
  }
  return base;
}

function normalizeCursor(raw: Record<string, unknown>, base: HookContext): HookContext {
  base.session_id = str(raw.conversation_id) || str(raw.generation_id) || 'unknown';
  base.prompt = str(raw.prompt) || str(raw.message);
  base.tool_name = str(raw.tool_name);
  if (raw.tool_input && typeof raw.tool_input === 'object') {
    base.tool_input = raw.tool_input as Record<string, unknown>;
    base.files_changed = extractFilesChanged(base.tool_input);
  }
  return base;
}

function normalizeCline(raw: Record<string, unknown>, base: HookContext): HookContext {
  base.session_id = str(raw.taskId) || 'unknown';
  base.prompt = str(raw.prompt) || str(raw.message);
  base.tool_name = str(raw.tool_name);
  if (raw.tool_input && typeof raw.tool_input === 'object') {
    base.tool_input = raw.tool_input as Record<string, unknown>;
    base.files_changed = extractFilesChanged(base.tool_input);
  }
  return base;
}

function normalizeWindsurf(raw: Record<string, unknown>, base: HookContext): HookContext {
  base.session_id = str(raw.session_id) || 'unknown';
  base.prompt = str(raw.prompt) || str(raw.message);
  base.tool_name = str(raw.agent_action_name) || str(raw.tool_name);
  if (raw.tool_input && typeof raw.tool_input === 'object') {
    base.tool_input = raw.tool_input as Record<string, unknown>;
    base.files_changed = extractFilesChanged(base.tool_input);
  }
  return base;
}

function normalizeGeneric(raw: Record<string, unknown>, base: HookContext): HookContext {
  base.session_id = str(raw.session_id) || str(raw.id) || 'unknown';
  base.prompt = str(raw.prompt) || str(raw.message);
  base.tool_name = str(raw.tool_name);
  if (raw.tool_input && typeof raw.tool_input === 'object') {
    base.tool_input = raw.tool_input as Record<string, unknown>;
    base.files_changed = extractFilesChanged(base.tool_input);
  }
  return base;
}

function extractFilesChanged(toolInput: Record<string, unknown>): string[] {
  const files: string[] = [];
  // Common field names for file paths across platforms
  const fileFields = ['file_path', 'filePath', 'path', 'filename'];
  for (const field of fileFields) {
    if (typeof toolInput[field] === 'string') {
      files.push(toolInput[field] as string);
    }
  }
  // Bash command may reference files but we don't parse that
  return files;
}

function str(val: unknown): string | undefined {
  return typeof val === 'string' && val.length > 0 ? val : undefined;
}
