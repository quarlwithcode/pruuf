/**
 * Pruuf Hooks — Tool use classification and title generation
 */

import { EvidenceSignal, SessionEvent } from './types.js';
import { OutcomeCategory } from '../core/types.js';

const HIGH_SIGNAL_TOOLS = new Set([
  'Edit', 'Write', 'NotebookEdit', 'MultiEdit',
]);

const NOISE_TOOLS = new Set([
  'Read', 'Glob', 'Grep', 'LS', 'LSP', 'View', 'Cat',
  'AskUserQuestion', 'TodoRead', 'TodoWrite',
]);

const BASH_HIGH_KEYWORDS = [
  'deploy', 'test', 'build', 'commit', 'push', 'publish',
  'npm run', 'yarn', 'make', 'docker', 'kubectl',
  'migration', 'seed', 'install',
];

export function classifyToolUse(toolName: string, toolInput?: Record<string, unknown>): EvidenceSignal {
  if (HIGH_SIGNAL_TOOLS.has(toolName)) return 'high';
  if (NOISE_TOOLS.has(toolName)) return 'noise';

  if (toolName === 'Bash' || toolName === 'Terminal') {
    const cmd = typeof toolInput?.command === 'string' ? toolInput.command.toLowerCase() : '';
    if (BASH_HIGH_KEYWORDS.some(kw => cmd.includes(kw))) return 'high';
    return 'medium';
  }

  // WebFetch, WebSearch, Agent, unknown MCP tools
  return 'medium';
}

export function inferCategory(events: SessionEvent[]): OutcomeCategory {
  const signals = events.filter(e => e.signal !== 'noise');
  if (signals.length === 0) return 'other';

  const toolNames = signals.map(e => e.tool_name);

  const editCount = toolNames.filter(t => HIGH_SIGNAL_TOOLS.has(t)).length;
  const bashCount = toolNames.filter(t => t === 'Bash' || t === 'Terminal').length;
  const webCount = toolNames.filter(t => t === 'WebFetch' || t === 'WebSearch').length;

  // Check bash commands for deploy/test patterns
  const hasDeployOrTest = signals.some(e =>
    (e.tool_name === 'Bash' || e.tool_name === 'Terminal') &&
    e.tool_input?.command &&
    /deploy|test|ci|cd|docker|kubectl|publish/i.test(String(e.tool_input.command))
  );

  if (hasDeployOrTest) return 'automation';
  if (editCount > 0 && editCount >= signals.length * 0.4) return 'deliverable';
  if (webCount > 0 && webCount >= signals.length * 0.5) return 'research';
  if (bashCount > signals.length * 0.6) return 'automation';

  return 'deliverable';
}

export function generateTitle(prompt?: string, events?: SessionEvent[]): string {
  const files = new Set<string>();
  let primaryVerb = 'Work on';

  if (events && events.length > 0) {
    const signals = events.filter(e => e.signal !== 'noise');
    for (const e of signals) {
      for (const f of e.files_changed) files.add(f);
    }

    const hasEdits = signals.some(e => HIGH_SIGNAL_TOOLS.has(e.tool_name));
    const hasBash = signals.some(e => e.tool_name === 'Bash' || e.tool_name === 'Terminal');
    const hasWeb = signals.some(e => e.tool_name === 'WebFetch' || e.tool_name === 'WebSearch');

    if (hasEdits) primaryVerb = 'Implement';
    else if (hasBash) primaryVerb = 'Execute';
    else if (hasWeb) primaryVerb = 'Research';
  }

  // Try to extract a meaningful subject from the prompt
  if (prompt) {
    const cleaned = prompt.trim().replace(/\n/g, ' ').slice(0, 200);
    // If prompt is short enough, use it directly
    if (cleaned.length <= 80) {
      return cleaned;
    }
    // Extract first sentence or clause
    const firstSentence = cleaned.match(/^[^.!?\n]+/)?.[0];
    if (firstSentence && firstSentence.length <= 80) {
      return firstSentence;
    }
    return cleaned.slice(0, 77) + '...';
  }

  // Fallback: describe based on files changed
  if (files.size > 0) {
    const fileList = [...files];
    const primary = fileList[0].split('/').pop() || fileList[0];
    const suffix = fileList.length > 1 ? ` (+${fileList.length - 1} files)` : '';
    return `${primaryVerb} ${primary}${suffix}`;
  }

  return `${primaryVerb} code changes`;
}
