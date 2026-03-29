#!/usr/bin/env node
/**
 * Pruuf CLI — Commander.js-based command-line interface
 */

import { Command } from 'commander';
import path from 'path';
import fs from 'fs';
import { writeFile } from 'fs/promises';
import Database from 'better-sqlite3';
import { Pruuf } from '../core/pruuf.js';
import { GlobalDB } from '../core/global-db.js';
import { mergeDatabase } from '../core/merge.js';
import { PruufConfig, DEFAULT_CONFIG, APP_VERSION, OUTCOME_CATEGORIES, Outcome, OutcomeWithEvidence } from '../core/types.js';
import { generateHTMLReport } from '../reports/html.js';
import { generateMarkdownReport } from '../reports/markdown.js';

const program = new Command();

function resolveDataDir(opts: any): string {
  return opts.dir || process.env.PRUUF_DIR || '.pruuf';
}

function loadConfig(dataDir: string): Partial<PruufConfig> {
  const configPath = path.join(dataDir, 'config.json');
  if (fs.existsSync(configPath)) {
    try {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    } catch { /* use defaults */ }
  }
  return {};
}

function createPruuf(opts: any): Pruuf {
  const dataDir = resolveDataDir(opts);
  const fileConfig = loadConfig(dataDir);
  const agentId = process.env.PRUUF_AGENT_ID || fileConfig.default_agent || 'default-agent';
  return new Pruuf({ ...fileConfig, data_dir: dataDir, default_agent: agentId });
}

program
  .name('pruuf')
  .description('Pruuf — AI Agent Portfolio & Outcome Tracker')
  .version(APP_VERSION)
  .option('--json', 'Output as JSON')
  .option('-d, --dir <path>', 'Data directory (also: PRUUF_DIR env var)');

// ─── Init ─────────────────────────────────────────────────

program
  .command('init')
  .description('Initialize a .pruuf/ directory')
  .action((_, cmd) => {
    const opts = cmd.optsWithGlobals();
    const dir = path.resolve(resolveDataDir(opts));

    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const configPath = path.join(dir, 'config.json');
    if (!fs.existsSync(configPath)) {
      const config = {
        port: 3457,
        default_agent: '',
        default_project: '',
        default_client: '',
        clawck_url: 'http://localhost:3456',
        remote_sources: [],
        sync_interval: 60,
        webhooks: [],
        portfolio: {
          theme: 'dark',
          site_title: 'AI Agent Portfolio',
          public_categories: ['deliverable', 'automation', 'creative', 'integration'],
        },
      };
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    }

    // Create assets directory
    const assetsDir = path.join(dir, 'assets');
    if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

    console.log(`\n  Pruuf initialized!`);
    console.log(`  ├─ Data dir:  ${dir}`);
    console.log(`  ├─ Config:    ${configPath}`);
    console.log(`  ├─ Assets:    ${assetsDir}`);
    console.log(`  ├─ Database:  ${path.join(dir, 'pruuf.db')} (created on first run)`);
    console.log(`  │`);
    console.log(`  │  Next steps:`);
    console.log(`  │  1. Edit ${configPath} with your defaults`);
    console.log(`  │  2. Run: pruuf serve`);
    console.log(`  │  3. Open: http://localhost:3457`);
    console.log(`  └─ Done!\n`);
  });

// ─── MCP ──────────────────────────────────────────────────

program
  .command('mcp')
  .description('Start MCP server (stdio)')
  .action(async (_, cmd) => {
    const opts = cmd.optsWithGlobals();
    const dataDir = resolveDataDir(opts);
    const { startMCPServer } = await import('../server/mcp.js');
    startMCPServer({ data_dir: dataDir });
  });

// ─── Serve ────────────────────────────────────────────────

program
  .command('serve')
  .description('Start REST API server + dashboard')
  .option('-p, --port <number>', 'Port number')
  .action(async (cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const dataDir = resolveDataDir(opts);
    const fileConfig = loadConfig(dataDir);
    const port = cmdOpts.port ? parseInt(cmdOpts.port) : fileConfig.port || 3457;
    const { startServer } = await import('../server/api.js');
    await startServer({ ...fileConfig, data_dir: dataDir, port });
  });

// ─── Log ──────────────────────────────────────────────────

program
  .command('log <title>')
  .description('Log a completed outcome with full details')
  .option('-c, --category <category>', 'Outcome category', 'other')
  .option('-p, --project <name>', 'Project name')
  .option('--client <name>', 'Client name')
  .option('--description <text>', 'Description text')
  .action((title, cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.logOutcome({
      title,
      description: cmdOpts.description || title,
      category: cmdOpts.category as any,
      project: cmdOpts.project,
      client: cmdOpts.client,
      trigger: 'explicit-request',
    });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success && result.data) {
      console.log(`Logged: ${result.data.title}`);
      console.log(`  ID: ${result.data.id.slice(0, 8)}`);
      console.log(`  Category: ${result.data.category}`);
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Quick ────────────────────────────────────────────────

program
  .command('quick <title>')
  .description('Quick log with just a title')
  .option('-p, --project <name>', 'Project name')
  .option('-c, --category <category>', 'Category')
  .action((title, cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.quickLog({ title, project: cmdOpts.project, category: cmdOpts.category });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success && result.data) {
      console.log(`Logged: ${result.data.title} (${result.data.id.slice(0, 8)})`);
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── List ─────────────────────────────────────────────────

program
  .command('list')
  .description('List outcomes with filters')
  .option('-c, --category <category>', 'Filter by category')
  .option('-p, --project <name>', 'Filter by project')
  .option('--client <name>', 'Filter by client')
  .option('-l, --limit <number>', 'Number of results', '20')
  .action((cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.queryOutcomes({
      category: cmdOpts.category as any,
      project: cmdOpts.project,
      client: cmdOpts.client,
      limit: parseInt(cmdOpts.limit),
    });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success && result.data) {
      if (result.data.length === 0) {
        console.log('No outcomes found');
      } else {
        result.data.forEach(o => {
          const date = o.created_at.split('T')[0];
          console.log(`[${o.id.slice(0, 8)}] ${date} | ${o.category.padEnd(15)} | ${o.title}`);
        });
        console.log(`\n${result.data.length} outcomes`);
      }
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Get ──────────────────────────────────────────────────

program
  .command('get <id>')
  .description('Get outcome by ID')
  .action((id, _, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.getOutcome(id);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success && result.data) {
      console.log(`Title: ${result.data.title}`);
      console.log(`ID: ${result.data.id}`);
      console.log(`Category: ${result.data.category}`);
      console.log(`Project: ${result.data.project || '-'}`);
      console.log(`Client: ${result.data.client || '-'}`);
      console.log(`Created: ${result.data.created_at}`);
      console.log(`Description: ${result.data.description}`);
      if (result.data.evidence.length > 0) {
        console.log(`Evidence: ${result.data.evidence.map(e => `${e.type}: ${e.value}`).join(', ')}`);
      }
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Update ───────────────────────────────────────────────

program
  .command('update <id>')
  .description('Update an outcome')
  .option('--title <text>', 'New title')
  .option('--description <text>', 'New description')
  .option('--tags <tags>', 'Comma-separated tags')
  .action((id, cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.updateOutcome({
      id,
      title: cmdOpts.title,
      description: cmdOpts.description,
      tags: cmdOpts.tags ? cmdOpts.tags.split(',').map((t: string) => t.trim()) : undefined,
    });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success) {
      console.log(`Updated: ${result.data?.title}`);
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Delete ───────────────────────────────────────────────

program
  .command('delete <id>')
  .description('Delete an outcome')
  .action((id, _, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.deleteOutcome(id);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success) {
      console.log('Deleted');
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Summary ──────────────────────────────────────────────

program
  .command('summary')
  .description('Show portfolio stats')
  .action((_, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.getSummary();

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success && result.data) {
      console.log('=== Portfolio Summary ===\n');
      console.log(`Total Outcomes: ${result.data.totalOutcomes}`);
      if (Object.keys(result.data.byCategory).length > 0) {
        console.log('\nBy Category:');
        Object.entries(result.data.byCategory).forEach(([cat, count]) => {
          console.log(`  ${cat}: ${count}`);
        });
      }
      if (Object.keys(result.data.byProject).length > 0) {
        console.log('\nBy Project:');
        Object.entries(result.data.byProject).forEach(([proj, count]) => {
          console.log(`  ${proj}: ${count}`);
        });
      }
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Report ───────────────────────────────────────────────

program
  .command('report')
  .description('Generate portfolio report')
  .option('-f, --format <format>', 'Report format (html, markdown)', 'markdown')
  .option('-o, --output <file>', 'Output file path')
  .action(async (cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const outcomes = pruuf.queryOutcomes({ limit: 100 });
    const summary = pruuf.getSummary();

    let content: string;
    if (cmdOpts.format === 'html') {
      content = generateHTMLReport(summary.data!, outcomes.data || []);
    } else {
      content = generateMarkdownReport(summary.data!, outcomes.data || []);
    }

    if (cmdOpts.output) {
      await writeFile(cmdOpts.output, content);
      console.log(`Generated: ${cmdOpts.output}`);
    } else {
      console.log(content);
    }
    pruuf.close();
  });

// ─── Categories ───────────────────────────────────────────

program
  .command('categories')
  .description('List outcome categories')
  .action(() => {
    console.log('Outcome Categories:');
    OUTCOME_CATEGORIES.forEach(c => console.log(`  - ${c}`));
  });

// ─── Evidence ─────────────────────────────────────────────

program
  .command('evidence <outcomeId>')
  .description('Add evidence to an outcome')
  .requiredOption('-t, --type <type>', 'Evidence type (screenshot, link, file, quote, metric)')
  .requiredOption('-v, --value <value>', 'Evidence value (URL, path, or text)')
  .option('--caption <text>', 'Evidence caption')
  .action((outcomeId, cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.addEvidence({
      outcomeId,
      type: cmdOpts.type as any,
      value: cmdOpts.value,
      caption: cmdOpts.caption,
    });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success) {
      console.log(`Evidence added to outcome ${outcomeId.slice(0, 8)}`);
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Link ─────────────────────────────────────────────────

program
  .command('link <outcomeId> <clawckEntryId>')
  .description('Link an outcome to a clawck time entry')
  .action((outcomeId, clawckEntryId, _cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const result = pruuf.linkClawckEntry(outcomeId, clawckEntryId);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success) {
      console.log(`Linked outcome ${outcomeId.slice(0, 8)} to clawck entry ${clawckEntryId.slice(0, 8)}`);
    } else {
      console.error('Error:', result.error);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Portfolio ────────────────────────────────────────────

const portfolioCmd = program
  .command('portfolio')
  .description('Portfolio management');

portfolioCmd
  .command('export')
  .description('Export portfolio as static HTML')
  .option('--agent <id>', 'Agent ID')
  .option('-o, --output <file>', 'Output file', 'portfolio.html')
  .action(async (cmdOpts, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const dataDir = resolveDataDir(opts);
    const fileConfig = loadConfig(dataDir);
    const portfolioConfig = { ...DEFAULT_CONFIG.portfolio, ...fileConfig.portfolio };

    const result = pruuf.getPortfolio(cmdOpts.agent);
    if (!result.success) {
      console.error('Error:', result.error);
      process.exit(1);
    }

    const { generatePortfolioHTML } = await import('../portfolio/generator.js');
    const html = generatePortfolioHTML(result.data!, portfolioConfig);
    await writeFile(cmdOpts.output, html);
    console.log(`Portfolio exported: ${cmdOpts.output}`);
    pruuf.close();
  });

// ─── Sync ─────────────────────────────────────────────────

program
  .command('sync')
  .description('Trigger sync from remote sources')
  .action(async (_, cmd) => {
    const opts = cmd.optsWithGlobals();
    const dataDir = resolveDataDir(opts);
    const fileConfig = loadConfig(dataDir);
    const fullConfig = { ...DEFAULT_CONFIG, ...fileConfig, data_dir: dataDir };

    if (!fullConfig.remote_sources || fullConfig.remote_sources.length === 0) {
      console.log('No remote sources configured');
      return;
    }

    const pruuf = new Pruuf(fullConfig);
    const { SyncManager } = await import('../core/sync.js');
    const syncManager = new SyncManager(fullConfig, pruuf.database);
    const states = await syncManager.syncAll();

    for (const s of states) {
      const status = s.last_status === 'success' ? 'OK' : 'ERROR';
      console.log(`[${status}] ${s.source_name}: ${s.entries_synced} entries synced`);
      if (s.last_error) console.log(`  Error: ${s.last_error}`);
    }
    pruuf.close();
  });

// ─── Hook (called by AI agent hooks) ──────────────────────

const hookCmd = program
  .command('hook')
  .description('Hook handlers (called by AI agent lifecycle hooks)');

hookCmd
  .command('prompt')
  .description('Handle user prompt submit event')
  .option('-v, --verbose', 'Verbose output to stderr')
  .action(async (cmdOpts, cmd) => {
    try {
      const opts = cmd.parent!.parent!.optsWithGlobals();
      const dataDir = resolveDataDir(opts);
      const { readStdin } = await import('../hooks/stdin.js');
      const { normalizeHookContext } = await import('../hooks/adapters.js');
      const { handleHookPrompt } = await import('../hooks/handler.js');

      const input = await readStdin();
      if (!input.trim()) { process.exit(0); return; }

      const raw = JSON.parse(input);
      const context = normalizeHookContext(raw, 'prompt');
      const pruuf = createPruuf(opts);
      handleHookPrompt(pruuf, context, { dataDir, verbose: cmdOpts.verbose });
      pruuf.close();
    } catch (err) {
      if (cmdOpts.verbose) process.stderr.write(`[pruuf-hook] prompt error: ${err}\n`);
    }
    process.exit(0);
  });

hookCmd
  .command('post-tool')
  .description('Handle post-tool-use event')
  .option('-v, --verbose', 'Verbose output to stderr')
  .option('--live', 'Create/update outcome in real-time')
  .action(async (cmdOpts, cmd) => {
    try {
      const opts = cmd.parent!.parent!.optsWithGlobals();
      const dataDir = resolveDataDir(opts);
      const { readStdin } = await import('../hooks/stdin.js');
      const { normalizeHookContext } = await import('../hooks/adapters.js');
      const { handleHookPostTool } = await import('../hooks/handler.js');

      const input = await readStdin();
      if (!input.trim()) { process.exit(0); return; }

      const raw = JSON.parse(input);
      const context = normalizeHookContext(raw, 'post-tool');
      const pruuf = createPruuf(opts);
      handleHookPostTool(pruuf, context, { dataDir, verbose: cmdOpts.verbose, live: cmdOpts.live });
      pruuf.close();
    } catch (err) {
      if (cmdOpts.verbose) process.stderr.write(`[pruuf-hook] post-tool error: ${err}\n`);
    }
    process.exit(0);
  });

hookCmd
  .command('stop')
  .description('Handle agent session stop event')
  .option('-v, --verbose', 'Verbose output to stderr')
  .action(async (cmdOpts, cmd) => {
    try {
      const opts = cmd.parent!.parent!.optsWithGlobals();
      const dataDir = resolveDataDir(opts);
      const { readStdin } = await import('../hooks/stdin.js');
      const { normalizeHookContext } = await import('../hooks/adapters.js');
      const { handleHookStop } = await import('../hooks/handler.js');

      const input = await readStdin();
      if (!input.trim()) { process.exit(0); return; }

      const raw = JSON.parse(input);
      const context = normalizeHookContext(raw, 'stop');
      const pruuf = createPruuf(opts);
      handleHookStop(pruuf, context, { dataDir, verbose: cmdOpts.verbose });
      pruuf.close();
    } catch (err) {
      if (cmdOpts.verbose) process.stderr.write(`[pruuf-hook] stop error: ${err}\n`);
    }
    process.exit(0);
  });

// ─── Hooks (management commands) ──────────────────────────

const hooksCmd = program
  .command('hooks')
  .description('Hook management commands');

hooksCmd
  .command('install <platform>')
  .description('Print hook config snippet for a platform')
  .action(async (platform, _, cmd) => {
    const { getInstallConfig, getSupportedPlatforms } = await import('../hooks/install.js');

    const config = getInstallConfig(platform);
    if (!config) {
      const supported = getSupportedPlatforms().map(p => p.name).join(', ');
      console.error(`Unknown platform: ${platform}`);
      console.error(`Supported platforms: ${supported}`);
      process.exit(1);
      return;
    }

    console.log(`\n  ${config.displayName} Hook Configuration`);
    console.log(`  Config path: ${config.configPath}\n`);
    console.log(`  ${config.instructions}\n`);

    if (typeof config.snippet === 'string') {
      console.log(config.snippet);
    } else {
      console.log(JSON.stringify(config.snippet, null, 2));
    }
    console.log();
  });

hooksCmd
  .command('status')
  .description('Show active sessions and recent hook-created outcomes')
  .action(async (_, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const dataDir = resolveDataDir(opts);
    const { listActiveSessions } = await import('../hooks/session.js');

    const sessions = listActiveSessions(dataDir);
    if (sessions.length === 0) {
      console.log('No active hook sessions');
    } else {
      console.log(`Active sessions (${sessions.length}):\n`);
      for (const s of sessions) {
        const evCount = s.events.length;
        const high = s.events.filter(e => e.signal === 'high').length;
        console.log(`  [${s.session_id.slice(0, 12)}] ${s.platform} | ${evCount} events (${high} high) | started ${s.started_at}`);
        if (s.prompt) console.log(`    Prompt: ${s.prompt.slice(0, 80)}`);
      }
    }

    // Show recent auto-detect outcomes
    const pruuf = createPruuf(opts);
    const result = pruuf.queryOutcomes({ limit: 5 });
    if (result.success && result.data) {
      const hookOutcomes = result.data.filter(o => o.trigger === 'auto-detect');
      if (hookOutcomes.length > 0) {
        console.log(`\nRecent hook-created outcomes:\n`);
        for (const o of hookOutcomes) {
          const date = o.created_at.split('T')[0];
          console.log(`  [${o.id.slice(0, 8)}] ${date} | ${o.category.padEnd(15)} | ${o.title}`);
        }
      }
    }
    pruuf.close();
  });

// ─── Merge ───────────────────────────────────────────────

program
  .command('merge <source>')
  .description('Merge outcomes from another .pruuf/ database')
  .option('--dry-run', 'Show what would be merged without writing')
  .option('--since <date>', 'Only merge outcomes updated after this date (ISO format)')
  .action((source, cmdOpts, cmd) => {
    const opts = cmd.optsWithGlobals();
    const pruuf = createPruuf(opts);
    const sourcePath = path.resolve(source);

    try {
      const result = mergeDatabase(sourcePath, pruuf.database, {
        dryRun: cmdOpts.dryRun,
        since: cmdOpts.since,
      });

      if (result.outcomes_merged === 0) {
        console.log('Nothing to merge');
      } else {
        const prefix = cmdOpts.dryRun ? '[dry-run] Would merge' : 'Merged';
        console.log(`${prefix}: ${result.outcomes_merged} outcomes, ${result.evidence_merged} evidence from ${result.source_path}`);
      }
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
    pruuf.close();
  });

// ─── Global ──────────────────────────────────────────────

const globalCmd = program
  .command('global')
  .description('Global hub commands (cross-project)');

globalCmd
  .command('add <path>')
  .description('Register a project in the global hub')
  .option('-n, --name <name>', 'Display name for the project')
  .action((projPath, cmdOpts, cmd) => {
    const absPath = path.resolve(projPath);
    if (!fs.existsSync(path.join(absPath, 'pruuf.db')) && !fs.existsSync(absPath)) {
      console.error(`Error: No .pruuf/ found at ${absPath}`);
      process.exit(1);
    }
    const globalDB = new GlobalDB();
    globalDB.addProject(absPath, cmdOpts.name);
    console.log(`Registered: ${absPath}`);
    globalDB.close();
  });

globalCmd
  .command('remove <path>')
  .description('Unregister a project from the global hub')
  .action((projPath) => {
    const absPath = path.resolve(projPath);
    const globalDB = new GlobalDB();
    if (globalDB.removeProject(absPath)) {
      console.log(`Removed: ${absPath}`);
    } else {
      console.log('Project not found in global hub');
    }
    globalDB.close();
  });

globalCmd
  .command('projects')
  .description('List registered projects')
  .action((_, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const globalDB = new GlobalDB();
    const projects = globalDB.listProjects();

    if (opts.json) {
      console.log(JSON.stringify(projects, null, 2));
    } else if (projects.length === 0) {
      console.log('No projects registered');
    } else {
      for (const p of projects) {
        const synced = p.last_synced_at || 'never';
        console.log(`  ${p.name.padEnd(20)} ${p.path}`);
        console.log(`${''.padEnd(22)}last synced: ${synced}`);
      }
    }
    globalDB.close();
  });

globalCmd
  .command('update')
  .description('Sync all registered projects into the global hub')
  .action((_, cmd) => {
    const globalDB = new GlobalDB();
    const projects = globalDB.listProjects();

    if (projects.length === 0) {
      console.log('No projects registered. Use `pruuf global add <path>` first.');
      globalDB.close();
      return;
    }

    let totalOutcomes = 0;
    let totalEvidence = 0;

    for (const project of projects) {
      try {
        const result = mergeDatabase(project.path, globalDB.db, {
          source: project.path,
          since: project.last_synced_at || undefined,
        });
        globalDB.updateProjectSyncTime(project.path);
        totalOutcomes += result.outcomes_merged;
        totalEvidence += result.evidence_merged;
        console.log(`  [OK] ${project.name}: ${result.outcomes_merged} outcomes`);
      } catch (err) {
        console.log(`  [ERR] ${project.name}: ${err instanceof Error ? err.message : err}`);
      }
    }

    console.log(`\nSynced: ${totalOutcomes} outcomes, ${totalEvidence} evidence`);
    globalDB.close();
  });

globalCmd
  .command('list')
  .description('List outcomes across all projects')
  .option('-c, --category <category>', 'Filter by category')
  .option('-p, --project <name>', 'Filter by project')
  .option('-l, --limit <number>', 'Number of results', '20')
  .action((cmdOpts, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const globalDB = new GlobalDB();
    const outcomes = globalDB.db.queryOutcomes({
      category: cmdOpts.category,
      project: cmdOpts.project,
      limit: parseInt(cmdOpts.limit),
    });

    if (opts.json) {
      console.log(JSON.stringify(outcomes, null, 2));
    } else if (outcomes.length === 0) {
      console.log('No outcomes in global hub');
    } else {
      for (const o of outcomes) {
        const date = o.created_at.split('T')[0];
        console.log(`[${o.id.slice(0, 8)}] ${date} | ${o.category.padEnd(15)} | ${o.title}`);
      }
      console.log(`\n${outcomes.length} outcomes`);
    }
    globalDB.close();
  });

globalCmd
  .command('summary')
  .description('Show global hub stats')
  .action((_, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const globalDB = new GlobalDB();
    const stats = globalDB.db.getStats();

    if (opts.json) {
      console.log(JSON.stringify(stats, null, 2));
    } else {
      console.log('=== Global Hub Summary ===\n');
      console.log(`Total Outcomes: ${stats.totalOutcomes}`);
      if (Object.keys(stats.byCategory).length > 0) {
        console.log('\nBy Category:');
        Object.entries(stats.byCategory).forEach(([cat, count]) => {
          console.log(`  ${cat}: ${count}`);
        });
      }
      if (Object.keys(stats.byProject).length > 0) {
        console.log('\nBy Project:');
        Object.entries(stats.byProject).forEach(([proj, count]) => {
          console.log(`  ${proj}: ${count}`);
        });
      }
    }
    globalDB.close();
  });

globalCmd
  .command('report')
  .description('Generate report from global hub')
  .option('-f, --format <format>', 'Report format (html, markdown)', 'markdown')
  .option('-o, --output <file>', 'Output file path')
  .action(async (cmdOpts) => {
    const globalDB = new GlobalDB();
    const outcomes = globalDB.db.queryOutcomes({ limit: 100 });
    const stats = globalDB.db.getStats();
    const withEvidence: OutcomeWithEvidence[] = outcomes.map(o => ({
      ...o,
      evidence: globalDB.db.getEvidenceByOutcome(o.id),
    }));

    let content: string;
    if (cmdOpts.format === 'html') {
      content = generateHTMLReport(stats, withEvidence);
    } else {
      content = generateMarkdownReport(stats, withEvidence);
    }

    if (cmdOpts.output) {
      await writeFile(cmdOpts.output, content);
      console.log(`Generated: ${cmdOpts.output}`);
    } else {
      console.log(content);
    }
    globalDB.close();
  });

globalCmd
  .command('config')
  .description('Show or set global config for this project')
  .argument('[action]', '"set" to update a setting')
  .argument('[key]', 'Setting key (enabled, auto_register, global_dir, sync_mode)')
  .argument('[value]', 'Setting value')
  .action((action, key, value, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const dataDir = resolveDataDir(opts);
    const configPath = path.join(dataDir, 'config.json');

    // Load existing config
    let fileConfig: any = {};
    if (fs.existsSync(configPath)) {
      try { fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')); } catch {}
    }

    if (!action || action !== 'set') {
      // Show current config
      const globalConfig = { ...DEFAULT_CONFIG.global, ...fileConfig.global };
      console.log('Global config for this project:\n');
      console.log(`  enabled:        ${globalConfig.enabled}`);
      console.log(`  auto_register:  ${globalConfig.auto_register}`);
      console.log(`  global_dir:     ${globalConfig.global_dir}`);
      console.log(`  sync_mode:      ${globalConfig.sync_mode}`);
      return;
    }

    if (!key || value === undefined) {
      console.error('Usage: pruuf global config set <key> <value>');
      process.exit(1);
    }

    const validKeys = ['enabled', 'auto_register', 'global_dir', 'sync_mode'];
    if (!validKeys.includes(key)) {
      console.error(`Invalid key: ${key}. Valid keys: ${validKeys.join(', ')}`);
      process.exit(1);
    }

    if (!fileConfig.global) fileConfig.global = {};

    // Parse value
    if (key === 'enabled' || key === 'auto_register') {
      fileConfig.global[key] = value === 'true';
    } else if (key === 'sync_mode') {
      if (!['dual-write', 'manual', 'on-stop'].includes(value)) {
        console.error('sync_mode must be: dual-write, manual, or on-stop');
        process.exit(1);
      }
      fileConfig.global[key] = value;
    } else {
      fileConfig.global[key] = value;
    }

    fs.writeFileSync(configPath, JSON.stringify(fileConfig, null, 2));
    console.log(`Set global.${key} = ${fileConfig.global[key]}`);
  });

// ─── Collection ──────────────────────────────────────────

const collectionCmd = program
  .command('collection')
  .description('Collection management (curated outcome groups)');

collectionCmd
  .command('create <name>')
  .description('Create a new collection')
  .option('--description <text>', 'Collection description')
  .action((name, cmdOpts) => {
    const globalDB = new GlobalDB();
    try {
      const collection = globalDB.createCollection(name, cmdOpts.description);
      console.log(`Created collection: ${collection.name} (${collection.id.slice(0, 8)})`);
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
    globalDB.close();
  });

collectionCmd
  .command('add <name> <outcomeId>')
  .description('Add an outcome to a collection')
  .option('-s, --source <path>', 'Source .pruuf/ path (default: current)')
  .action((name, outcomeId, cmdOpts, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const sourcePath = cmdOpts.source ? path.resolve(cmdOpts.source) : path.resolve(resolveDataDir(opts));
    const globalDB = new GlobalDB();
    try {
      const item = globalDB.addToCollection(name, outcomeId, sourcePath);
      console.log(`Added ${outcomeId.slice(0, 8)} to collection "${name}"`);
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
    globalDB.close();
  });

collectionCmd
  .command('remove <name> <outcomeId>')
  .description('Remove an outcome from a collection')
  .action((name, outcomeId) => {
    const globalDB = new GlobalDB();
    if (globalDB.removeFromCollection(name, outcomeId)) {
      console.log(`Removed ${outcomeId.slice(0, 8)} from collection "${name}"`);
    } else {
      console.log('Item not found in collection');
    }
    globalDB.close();
  });

collectionCmd
  .command('list [name]')
  .description('List collections or outcomes in a collection')
  .action((name, _, cmd) => {
    const opts = cmd.parent!.parent!.optsWithGlobals();
    const globalDB = new GlobalDB();

    if (!name) {
      // List all collections
      const collections = globalDB.listCollections();
      if (collections.length === 0) {
        console.log('No collections');
      } else {
        for (const c of collections) {
          const items = globalDB.getCollectionItems(c.name);
          const desc = c.description ? ` — ${c.description}` : '';
          console.log(`  ${c.name} (${items.length} items)${desc}`);
        }
      }
      globalDB.close();
      return;
    }

    // List outcomes in a specific collection
    const items = globalDB.getCollectionItems(name);
    if (items.length === 0) {
      console.log(`Collection "${name}" is empty or does not exist`);
      globalDB.close();
      return;
    }

    // Group by source_path
    const bySource = new Map<string, string[]>();
    for (const item of items) {
      const ids = bySource.get(item.source_path) || [];
      ids.push(item.outcome_id);
      bySource.set(item.source_path, ids);
    }

    // Resolve outcomes from each source
    const resolvedOutcomes: (Outcome & { _source_available: boolean })[] = [];
    for (const [sourcePath, outcomeIds] of bySource) {
      const dbFile = sourcePath.endsWith('pruuf.db') ? sourcePath : path.join(sourcePath, 'pruuf.db');
      if (!fs.existsSync(dbFile)) {
        for (const id of outcomeIds) {
          resolvedOutcomes.push({
            id, title: '[source unavailable]', description: '', category: 'other' as any,
            project: null, client: null, session_id: null, trigger: 'explicit-request' as any,
            trigger_quote: null, impact_time_saved: null, impact_money_saved: null,
            impact_value_created: null, impact_human_equivalent: null, tags: [],
            agent_id: null, source: sourcePath, clawck_entry_id: null, status: 'active',
            spec_version: '0.1.0', created_at: '', updated_at: '', _source_available: false,
          });
        }
        continue;
      }

      try {
        const sourceDB = new Database(dbFile, { readonly: true });
        for (const id of outcomeIds) {
          const row = sourceDB.prepare('SELECT * FROM outcomes WHERE id = ?').get(id) as any;
          if (row) {
            resolvedOutcomes.push({
              id: row.id, title: row.title, description: row.description, category: row.category,
              project: row.project || null, client: row.client || null, session_id: row.session_id || null,
              trigger: row.trigger_, trigger_quote: row.trigger_quote || null,
              impact_time_saved: row.impact_time_saved || null, impact_money_saved: row.impact_money_saved ?? null,
              impact_value_created: row.impact_value_created ?? null,
              impact_human_equivalent: row.impact_human_equivalent || null,
              tags: JSON.parse(row.tags || '[]'), agent_id: row.agent_id || null,
              source: sourcePath, clawck_entry_id: row.clawck_entry_id || null,
              status: row.status || 'active', spec_version: row.spec_version || '0.1.0',
              created_at: row.created_at, updated_at: row.updated_at, _source_available: true,
            });
          } else {
            resolvedOutcomes.push({
              id, title: '[not found in source]', description: '', category: 'other' as any,
              project: null, client: null, session_id: null, trigger: 'explicit-request' as any,
              trigger_quote: null, impact_time_saved: null, impact_money_saved: null,
              impact_value_created: null, impact_human_equivalent: null, tags: [],
              agent_id: null, source: sourcePath, clawck_entry_id: null, status: 'active',
              spec_version: '0.1.0', created_at: '', updated_at: '', _source_available: true,
            });
          }
        }
        sourceDB.close();
      } catch {
        for (const id of outcomeIds) {
          resolvedOutcomes.push({
            id, title: '[source error]', description: '', category: 'other' as any,
            project: null, client: null, session_id: null, trigger: 'explicit-request' as any,
            trigger_quote: null, impact_time_saved: null, impact_money_saved: null,
            impact_value_created: null, impact_human_equivalent: null, tags: [],
            agent_id: null, source: sourcePath, clawck_entry_id: null, status: 'active',
            spec_version: '0.1.0', created_at: '', updated_at: '', _source_available: false,
          });
        }
      }
    }

    if (opts.json) {
      console.log(JSON.stringify(resolvedOutcomes, null, 2));
    } else {
      for (const o of resolvedOutcomes) {
        const date = o.created_at ? o.created_at.split('T')[0] : '—';
        console.log(`[${o.id.slice(0, 8)}] ${date} | ${o.category.padEnd(15)} | ${o.title}`);
      }
      console.log(`\n${resolvedOutcomes.length} outcomes in collection "${name}"`);
    }
    globalDB.close();
  });

collectionCmd
  .command('delete <name>')
  .description('Delete a collection')
  .action((name) => {
    const globalDB = new GlobalDB();
    if (globalDB.deleteCollection(name)) {
      console.log(`Deleted collection: ${name}`);
    } else {
      console.log(`Collection not found: ${name}`);
    }
    globalDB.close();
  });

collectionCmd
  .command('report <name>')
  .description('Generate report from a collection')
  .option('-f, --format <format>', 'Report format (html, markdown)', 'markdown')
  .option('-o, --output <file>', 'Output file path')
  .action(async (name, cmdOpts) => {
    const globalDB = new GlobalDB();
    const items = globalDB.getCollectionItems(name);

    if (items.length === 0) {
      console.log(`Collection "${name}" is empty or does not exist`);
      globalDB.close();
      return;
    }

    // Resolve outcomes from sources (try global DB first, then individual sources)
    const outcomes: OutcomeWithEvidence[] = [];
    for (const item of items) {
      // Try global DB first
      const globalOutcome = globalDB.db.getOutcomeById(item.outcome_id);
      if (globalOutcome) {
        const evidence = globalDB.db.getEvidenceByOutcome(globalOutcome.id);
        outcomes.push({ ...globalOutcome, evidence });
        continue;
      }

      // Fall back to source DB
      const dbFile = item.source_path.endsWith('pruuf.db') ? item.source_path : path.join(item.source_path, 'pruuf.db');
      if (!fs.existsSync(dbFile)) continue;

      try {
        const sourceDB = new Database(dbFile, { readonly: true });
        const row = sourceDB.prepare('SELECT * FROM outcomes WHERE id = ?').get(item.outcome_id) as any;
        if (row) {
          outcomes.push({
            id: row.id, title: row.title, description: row.description, category: row.category,
            project: row.project || null, client: row.client || null, session_id: row.session_id || null,
            trigger: row.trigger_, trigger_quote: row.trigger_quote || null,
            impact_time_saved: row.impact_time_saved || null, impact_money_saved: row.impact_money_saved ?? null,
            impact_value_created: row.impact_value_created ?? null,
            impact_human_equivalent: row.impact_human_equivalent || null,
            tags: JSON.parse(row.tags || '[]'), agent_id: row.agent_id || null,
            source: item.source_path, clawck_entry_id: row.clawck_entry_id || null,
            status: row.status || 'active', spec_version: row.spec_version || '0.1.0',
            created_at: row.created_at, updated_at: row.updated_at,
            evidence: [],
          });
        }
        sourceDB.close();
      } catch { /* skip unavailable sources */ }
    }

    const stats = {
      totalOutcomes: outcomes.length,
      byCategory: {} as Record<string, number>,
      byProject: {} as Record<string, number>,
    };
    for (const o of outcomes) {
      stats.byCategory[o.category] = (stats.byCategory[o.category] || 0) + 1;
      if (o.project) stats.byProject[o.project] = (stats.byProject[o.project] || 0) + 1;
    }

    let content: string;
    if (cmdOpts.format === 'html') {
      content = generateHTMLReport(stats, outcomes);
    } else {
      content = generateMarkdownReport(stats, outcomes);
    }

    if (cmdOpts.output) {
      await writeFile(cmdOpts.output, content);
      console.log(`Generated: ${cmdOpts.output}`);
    } else {
      console.log(content);
    }
    globalDB.close();
  });

program.parse();
