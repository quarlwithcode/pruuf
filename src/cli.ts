#!/usr/bin/env node
import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import {
  initStorage,
  log_outcome,
  quick_log,
  query_portfolio,
  get_summary,
  generate_report,
  list_categories,
} from './handlers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const HELP = `
pruuf — AI Portfolio/Outcome Tracker CLI

USAGE:
  pruuf log <title> [--category <cat>] [--project <name>] [--description <text>]
  pruuf quick <title> [--project <name>]
  pruuf list [--category <cat>] [--project <name>] [--limit <n>]
  pruuf summary
  pruuf report [--format html|markdown] [--output <file>]
  pruuf categories
  pruuf help

COMMANDS:
  log         Log a completed outcome with full details
  quick       Quick log with just a title
  list        List outcomes with filters
  summary     Show portfolio stats
  report      Generate portfolio report
  categories  List outcome categories

OPTIONS:
  --category, -c    Outcome category
  --project, -p     Project name
  --description, -d Description text
  --client          Client name
  --format, -f      Report format (html, markdown)
  --output, -o      Output file path
  --limit, -l       Number of results

CATEGORIES:
  deliverable, automation, research, communication, problem-solved,
  creative, integration, optimization, other

ENVIRONMENT:
  PRUUF_DATA_DIR    Data directory (default: ./data)
  PRUUF_AGENT_ID    Agent identifier (default: default-agent)

EXAMPLES:
  # Quick log
  pruuf quick "Built 5 MCPs for client"

  # Full log
  pruuf log "Website launched" --category deliverable --project "acme-corp"

  # View summary
  pruuf summary

  # Generate report
  pruuf report --format html -o portfolio.html

  # List recent outcomes
  pruuf list --limit 10
`;

async function main() {
  const args = process.argv.slice(2);
  
  // Initialize storage
  const dataDir = process.env.PRUUF_DATA_DIR || join(__dirname, '..', 'data');
  const agentId = process.env.PRUUF_AGENT_ID || 'default-agent';
  initStorage(dataDir, agentId);

  if (args.length === 0 || args[0] === 'help' || args[0] === '--help') {
    console.log(HELP);
    process.exit(0);
  }

  if (args[0] === '--version' || args[0] === '-v') {
    console.log('pruuf 0.1.0');
    process.exit(0);
  }

  const command = args[0];

  // Parse options
  const opts: Record<string, string> = {};
  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      opts[key] = args[++i] || '';
    } else if (args[i].startsWith('-')) {
      const key = args[i].slice(1);
      opts[key] = args[++i] || '';
    } else if (!opts._positional) {
      opts._positional = args[i];
    }
  }

  switch (command) {
    case 'log': {
      const title = opts._positional;
      if (!title) {
        console.error('Error: Title required');
        process.exit(1);
      }

      const result = await log_outcome({
        title,
        description: opts.description || opts.d || title,
        category: (opts.category || opts.c || 'other') as any,
        project: opts.project || opts.p,
        client: opts.client,
        trigger: 'explicit-request',
      });

      if (result.success && result.data) {
        console.log(`✓ Logged: ${result.data.title}`);
        console.log(`  ID: ${result.data.id.slice(0, 8)}`);
        console.log(`  Category: ${result.data.category}`);
      } else {
        console.error('Error:', result.error);
        process.exit(1);
      }
      break;
    }

    case 'quick': {
      const title = opts._positional;
      if (!title) {
        console.error('Error: Title required');
        process.exit(1);
      }

      const result = await quick_log({
        title,
        project: opts.project || opts.p,
      });

      if (result.success && result.data) {
        console.log(`✓ Logged: ${result.data.title} (${result.data.id.slice(0, 8)})`);
      } else {
        console.error('Error:', result.error);
        process.exit(1);
      }
      break;
    }

    case 'list': {
      const result = await query_portfolio({
        category: opts.category || opts.c as any,
        project: opts.project || opts.p,
        limit: parseInt(opts.limit || opts.l || '20'),
      });

      if (result.success && result.data) {
        if (result.data.length === 0) {
          console.log('No outcomes found');
        } else {
          result.data.forEach(o => {
            const date = o.timestamp.split('T')[0];
            console.log(`[${o.id.slice(0, 8)}] ${date} | ${o.category.padEnd(15)} | ${o.title}`);
          });
          console.log(`\n${result.data.length} outcomes`);
        }
      } else {
        console.error('Error:', result.error);
        process.exit(1);
      }
      break;
    }

    case 'summary': {
      const result = await get_summary();

      if (result.success && result.data) {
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
      break;
    }

    case 'report': {
      const format = (opts.format || opts.f || 'markdown') as 'html' | 'markdown';
      const result = await generate_report({ format });

      if (result.success && result.data) {
        if (opts.output || opts.o) {
          await writeFile(opts.output || opts.o, result.data);
          console.log(`✓ Generated: ${opts.output || opts.o}`);
        } else {
          console.log(result.data);
        }
      } else {
        console.error('Error:', result.error);
        process.exit(1);
      }
      break;
    }

    case 'categories': {
      const result = await list_categories();
      if (result.success && result.data) {
        console.log('Outcome Categories:');
        result.data.forEach(c => console.log(`  - ${c}`));
      }
      break;
    }

    default:
      console.error(`Unknown command: ${command}`);
      console.log(HELP);
      process.exit(1);
  }
}

main().catch(console.error);
