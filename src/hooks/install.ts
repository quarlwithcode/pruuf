/**
 * Pruuf Hooks — Platform-specific hook config generators
 */

import { Platform } from './types.js';

interface InstallConfig {
  platform: Platform;
  displayName: string;
  configPath: string;
  snippet: Record<string, unknown> | string;
  instructions: string;
}

export function getInstallConfig(platform: Platform): InstallConfig | null {
  switch (platform) {
    case 'claude':
      return getClaudeConfig();
    case 'codex':
      return getCodexConfig();
    case 'gemini':
      return getGeminiConfig();
    case 'cursor':
      return getCursorConfig();
    case 'cline':
      return getClineConfig();
    case 'windsurf':
      return getWindsurfConfig();
    default:
      return null;
  }
}

export function getSupportedPlatforms(): { name: Platform; displayName: string }[] {
  return [
    { name: 'claude', displayName: 'Claude Code' },
    { name: 'codex', displayName: 'Codex CLI' },
    { name: 'gemini', displayName: 'Gemini CLI' },
    { name: 'cursor', displayName: 'Cursor' },
    { name: 'cline', displayName: 'Cline' },
    { name: 'windsurf', displayName: 'Windsurf' },
  ];
}

function getClaudeConfig(): InstallConfig {
  return {
    platform: 'claude',
    displayName: 'Claude Code',
    configPath: '~/.claude/settings.json',
    snippet: {
      hooks: {
        UserPromptSubmit: [
          {
            type: 'command',
            command: 'pruuf hook prompt',
          },
        ],
        PostToolUse: [
          {
            type: 'command',
            command: 'pruuf hook post-tool',
          },
        ],
        Stop: [
          {
            type: 'command',
            command: 'pruuf hook stop',
          },
        ],
      },
    },
    instructions: `Add the following to your ~/.claude/settings.json (merge with existing hooks if present):`,
  };
}

function getCodexConfig(): InstallConfig {
  return {
    platform: 'codex',
    displayName: 'Codex CLI',
    configPath: '~/.codex/config.json',
    snippet: {
      hooks: {
        on_prompt: 'pruuf hook prompt',
        on_tool_use: 'pruuf hook post-tool',
        on_stop: 'pruuf hook stop',
      },
    },
    instructions: `Add the following to your Codex CLI configuration:`,
  };
}

function getGeminiConfig(): InstallConfig {
  return {
    platform: 'gemini',
    displayName: 'Gemini CLI',
    configPath: '~/.gemini/settings.json',
    snippet: {
      hooks: {
        BeforeAgent: 'pruuf hook prompt',
        AfterToolUse: 'pruuf hook post-tool',
        AfterAgent: 'pruuf hook stop',
      },
    },
    instructions: `Add the following to your ~/.gemini/settings.json:`,
  };
}

function getCursorConfig(): InstallConfig {
  return {
    platform: 'cursor',
    displayName: 'Cursor',
    configPath: '.cursor/hooks.json',
    snippet: {
      hooks: {
        on_prompt: { command: 'pruuf hook prompt' },
        on_tool_use: { command: 'pruuf hook post-tool' },
        on_stop: { command: 'pruuf hook stop' },
      },
    },
    instructions: `Add the following to your project's .cursor/hooks.json:`,
  };
}

function getClineConfig(): InstallConfig {
  return {
    platform: 'cline',
    displayName: 'Cline',
    configPath: '.clinerules/hooks/',
    snippet:
`#!/bin/bash
# Save as .clinerules/hooks/on_prompt.sh
pruuf hook prompt

# Save as .clinerules/hooks/on_tool_use.sh
pruuf hook post-tool

# Save as .clinerules/hooks/on_stop.sh
pruuf hook stop`,
    instructions: `Create the following hook scripts in your .clinerules/hooks/ directory:`,
  };
}

function getWindsurfConfig(): InstallConfig {
  return {
    platform: 'windsurf',
    displayName: 'Windsurf',
    configPath: '.windsurf/hooks.json',
    snippet: {
      hooks: {
        on_prompt: { command: 'pruuf hook prompt' },
        on_tool_use: { command: 'pruuf hook post-tool' },
        on_stop: { command: 'pruuf hook stop' },
      },
    },
    instructions: `Add the following to your .windsurf/hooks.json:`,
  };
}
