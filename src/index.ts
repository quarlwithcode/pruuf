/**
 * Pruuf — Package root
 * Re-exports core API for programmatic usage and starts MCP server when run directly.
 */

export { Pruuf } from './core/pruuf.js';
export { PruufDB } from './core/database.js';
export { SyncManager } from './core/sync.js';
export { WebhookManager } from './core/webhooks.js';
export * from './core/types.js';

// When run directly as MCP server (backward compat with existing MCP config)
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const isDirectRun = process.argv[1] && (
  process.argv[1] === __filename ||
  process.argv[1].endsWith('/dist/index.js')
);

if (isDirectRun) {
  const { startMCPServer } = await import('./server/mcp.js');
  startMCPServer();
}
