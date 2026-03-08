/**
 * Pruuf Hooks — Core hook handlers
 */

import { HookContext, SessionState, SessionEvent } from './types.js';
import { classifyToolUse, inferCategory, generateTitle } from './classifier.js';
import { saveSession, loadSession, appendEvent, clearSession, cleanStaleSessions } from './session.js';
import { Pruuf } from '../core/pruuf.js';

interface HandlerOptions {
  dataDir: string;
  verbose?: boolean;
  live?: boolean;
}

function log(msg: string, verbose?: boolean): void {
  if (verbose) process.stderr.write(`[pruuf-hook] ${msg}\n`);
}

export function handleHookPrompt(pruuf: Pruuf, context: HookContext, opts: HandlerOptions): void {
  const state: SessionState = {
    session_id: context.session_id,
    platform: context.platform,
    prompt: context.prompt,
    cwd: context.cwd,
    started_at: new Date().toISOString(),
    events: [],
  };

  saveSession(opts.dataDir, state);
  log(`Session started: ${context.session_id} (${context.platform})`, opts.verbose);

  // Opportunistic cleanup of stale sessions
  try {
    cleanStaleSessions(opts.dataDir);
  } catch {
    // non-critical
  }
}

export function handleHookPostTool(pruuf: Pruuf, context: HookContext, opts: HandlerOptions): void {
  const toolName = context.tool_name || 'unknown';
  const signal = classifyToolUse(toolName, context.tool_input);

  log(`Tool: ${toolName} -> ${signal}`, opts.verbose);

  // Skip noise-level tools
  if (signal === 'noise') return;

  const event: SessionEvent = {
    timestamp: new Date().toISOString(),
    tool_name: toolName,
    signal,
    files_changed: context.files_changed || [],
    tool_input: context.tool_input,
  };

  const state = appendEvent(opts.dataDir, context.session_id, event);

  if (!state) {
    // No session file yet — create one on the fly
    const newState: SessionState = {
      session_id: context.session_id,
      platform: context.platform,
      started_at: new Date().toISOString(),
      events: [event],
    };
    saveSession(opts.dataDir, newState);
    log(`Session auto-created for post-tool: ${context.session_id}`, opts.verbose);
  }

  // Live mode: create/update outcome immediately
  if (opts.live) {
    const currentState = loadSession(opts.dataDir, context.session_id);
    if (currentState) {
      createOrUpdateOutcome(pruuf, currentState, opts);
    }
  }
}

export function handleHookStop(pruuf: Pruuf, context: HookContext, opts: HandlerOptions): void {
  const state = loadSession(opts.dataDir, context.session_id);
  if (!state) {
    log(`No session found for stop: ${context.session_id}`, opts.verbose);
    return;
  }

  // Filter to meaningful events
  const meaningful = state.events.filter(e => e.signal === 'high' || e.signal === 'medium');

  if (meaningful.length === 0) {
    log(`No meaningful events in session ${context.session_id}, skipping outcome`, opts.verbose);
    clearSession(opts.dataDir, context.session_id);
    return;
  }

  createOrUpdateOutcome(pruuf, state, opts);
  clearSession(opts.dataDir, context.session_id);
  log(`Session finalized: ${context.session_id}`, opts.verbose);
}

function createOrUpdateOutcome(pruuf: Pruuf, state: SessionState, opts: HandlerOptions): void {
  const meaningful = state.events.filter(e => e.signal === 'high' || e.signal === 'medium');
  if (meaningful.length === 0) return;

  const title = generateTitle(state.prompt, state.events);
  const category = inferCategory(state.events);

  // Collect evidence entries from high-signal events
  const evidence = meaningful
    .filter(e => e.signal === 'high')
    .map(e => {
      const value = e.files_changed.length > 0
        ? e.files_changed.join(', ')
        : `${e.tool_name} execution`;
      return {
        type: 'file' as const,
        value,
        caption: `${e.tool_name} at ${e.timestamp}`,
      };
    });

  if (state.outcome_id) {
    // Update existing outcome
    const result = pruuf.updateOutcome({
      id: state.outcome_id,
      title,
      description: buildDescription(state),
    });
    // Add new evidence
    for (const e of evidence) {
      pruuf.addEvidence({
        outcomeId: state.outcome_id,
        type: e.type,
        value: e.value,
        caption: e.caption,
      });
    }
    log(`Updated outcome: ${state.outcome_id}`, opts.verbose);
  } else {
    // Create new outcome
    const result = pruuf.logOutcome({
      title,
      description: buildDescription(state),
      category,
      trigger: 'auto-detect',
      evidence,
    });

    if (result.success && result.data) {
      state.outcome_id = result.data.id;
      saveSession(opts.dataDir, state);
      log(`Created outcome: ${result.data.id.slice(0, 8)} — ${title}`, opts.verbose);
    }
  }
}

function buildDescription(state: SessionState): string {
  const meaningful = state.events.filter(e => e.signal !== 'noise');
  const parts: string[] = [];

  if (state.prompt) {
    parts.push(state.prompt.slice(0, 500));
  }

  const fileSet = new Set<string>();
  for (const e of meaningful) {
    for (const f of e.files_changed) fileSet.add(f);
  }
  if (fileSet.size > 0) {
    parts.push(`Files: ${[...fileSet].join(', ')}`);
  }

  parts.push(`${meaningful.length} tool uses (${state.platform})`);

  return parts.join('\n\n');
}
