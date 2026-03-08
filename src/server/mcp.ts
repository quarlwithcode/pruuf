#!/usr/bin/env node
/**
 * Pruuf MCP Server (stdio)
 * Model Context Protocol server for AI agent outcome tracking.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import { Pruuf } from '../core/pruuf.js';
import { OUTCOME_CATEGORIES, APP_VERSION } from '../core/types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function startMCPServer(config: { data_dir?: string; default_agent?: string } = {}): void {
  const dataDir = config.data_dir || process.env.PRUUF_DIR || process.env.PRUUF_DATA_DIR || join(__dirname, '..', '..', '.pruuf');
  const agentId = config.default_agent || process.env.PRUUF_AGENT_ID || 'default-agent';

  const pruuf = new Pruuf({ data_dir: dataDir, default_agent: agentId });

  // Auto-migrate legacy JSON data
  const legacyDir = process.env.PRUUF_DATA_DIR || join(__dirname, '..', '..', 'data');
  pruuf.migrateLegacy(legacyDir);

  const server = new Server(
    { name: 'pruuf', version: APP_VERSION },
    { capabilities: { tools: {} } }
  );

  const TOOLS = [
    {
      name: 'log_outcome',
      description: 'Log a completed outcome/achievement to the AI portfolio. Use when work is done and should be recorded as proof.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          title: { type: 'string', description: 'Brief title of what was accomplished' },
          description: { type: 'string', description: 'Detailed description' },
          category: { type: 'string', enum: OUTCOME_CATEGORIES },
          project: { type: 'string', description: 'Project name' },
          client: { type: 'string', description: 'Client name' },
          trigger: { type: 'string', enum: ['celebration', 'explicit-request', 'milestone', 'completion', 'feedback', 'auto-detect'], default: 'explicit-request' },
          triggerQuote: { type: 'string', description: "User's exact words that triggered this log" },
          evidence: {
            type: 'array', items: {
              type: 'object', properties: {
                type: { type: 'string', enum: ['screenshot', 'link', 'file', 'quote', 'metric'] },
                value: { type: 'string' }, caption: { type: 'string' },
              },
            },
          },
          impact: {
            type: 'object', properties: {
              timeSaved: { type: 'string' }, moneySaved: { type: 'number' },
              valueCreated: { type: 'number' }, humanEquivalent: { type: 'string' },
            },
          },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'description', 'category'],
      },
    },
    {
      name: 'quick_log',
      description: 'Quick log with minimal info. Use for fast outcome tracking.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          title: { type: 'string', description: 'What was accomplished' },
          category: { type: 'string', description: 'Category (optional)' },
          project: { type: 'string', description: 'Project name (optional)' },
          trigger: { type: 'string', description: 'What triggered this log (optional)' },
        },
        required: ['title'],
      },
    },
    {
      name: 'log_celebration',
      description: 'Log when user celebrates or shows positive sentiment. Captures their words as trigger.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          userMessage: { type: 'string', description: "User's celebratory message" },
          whatWasAccomplished: { type: 'string', description: 'What the AI accomplished' },
          project: { type: 'string' },
          client: { type: 'string' },
        },
        required: ['userMessage', 'whatWasAccomplished'],
      },
    },
    {
      name: 'get_outcome',
      description: 'Get a specific outcome by ID.',
      inputSchema: {
        type: 'object' as const,
        properties: { id: { type: 'string', description: 'Outcome ID (or prefix)' } },
        required: ['id'],
      },
    },
    {
      name: 'query_portfolio',
      description: 'Query portfolio with filters.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          category: { type: 'string' }, project: { type: 'string' },
          client: { type: 'string' }, tag: { type: 'string' },
          startDate: { type: 'string', description: 'ISO date' },
          endDate: { type: 'string', description: 'ISO date' },
          limit: { type: 'number', default: 50 },
        },
      },
    },
    {
      name: 'get_portfolio',
      description: 'Get the full portfolio with all outcomes.',
      inputSchema: { type: 'object' as const, properties: {} },
    },
    {
      name: 'get_summary',
      description: 'Get portfolio summary/stats.',
      inputSchema: { type: 'object' as const, properties: {} },
    },
    {
      name: 'add_evidence',
      description: 'Add evidence/proof to an existing outcome.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          outcomeId: { type: 'string' },
          type: { type: 'string', enum: ['screenshot', 'link', 'file', 'quote', 'metric'] },
          value: { type: 'string', description: 'URL, path, or text' },
          caption: { type: 'string' },
        },
        required: ['outcomeId', 'type', 'value'],
      },
    },
    {
      name: 'update_outcome',
      description: 'Update an existing outcome.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          id: { type: 'string' }, title: { type: 'string' },
          description: { type: 'string' },
          impact: { type: 'object' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['id'],
      },
    },
    {
      name: 'delete_outcome',
      description: 'Delete an outcome from the portfolio.',
      inputSchema: {
        type: 'object' as const,
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
    {
      name: 'list_categories',
      description: 'List available outcome categories.',
      inputSchema: { type: 'object' as const, properties: {} },
    },
    {
      name: 'generate_report',
      description: 'Generate a portfolio report.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          format: { type: 'string', enum: ['markdown', 'html'], default: 'markdown' },
          startDate: { type: 'string' },
          endDate: { type: 'string' },
        },
      },
    },
    {
      name: 'link_clawck_entry',
      description: 'Link a pruuf outcome to a clawck time tracking entry.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          outcomeId: { type: 'string', description: 'Pruuf outcome ID' },
          clawckEntryId: { type: 'string', description: 'Clawck entry UUID' },
        },
        required: ['outcomeId', 'clawckEntryId'],
      },
    },
  ];

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    let result: any;

    switch (name) {
      case 'log_outcome':
        result = pruuf.logOutcome(args as any);
        break;
      case 'quick_log':
        result = pruuf.quickLog(args as any);
        break;
      case 'log_celebration':
        result = pruuf.logCelebration(args as any);
        break;
      case 'get_outcome':
        result = pruuf.getOutcome((args as any)?.id);
        break;
      case 'query_portfolio':
        result = pruuf.queryOutcomes(args as any || {});
        break;
      case 'get_portfolio':
        result = pruuf.getPortfolio();
        break;
      case 'get_summary':
        result = pruuf.getSummary();
        break;
      case 'add_evidence':
        result = pruuf.addEvidence(args as any);
        break;
      case 'update_outcome':
        result = pruuf.updateOutcome(args as any);
        break;
      case 'delete_outcome':
        result = pruuf.deleteOutcome((args as any)?.id);
        break;
      case 'list_categories':
        result = pruuf.listCategories();
        break;
      case 'generate_report': {
        const format = (args as any)?.format || 'markdown';
        const query = {
          startDate: (args as any)?.startDate,
          endDate: (args as any)?.endDate,
          limit: 100,
        };
        const outcomes = pruuf.queryOutcomes(query);
        const summary = pruuf.getSummary();
        if (format === 'html') {
          const { generateHTMLReport } = await import('../reports/html.js');
          result = { success: true, data: generateHTMLReport(summary.data!, outcomes.data || []) };
        } else {
          const { generateMarkdownReport } = await import('../reports/markdown.js');
          result = { success: true, data: generateMarkdownReport(summary.data!, outcomes.data || []) };
        }
        break;
      }
      case 'link_clawck_entry':
        result = pruuf.linkClawckEntry((args as any)?.outcomeId, (args as any)?.clawckEntryId);
        break;
      default:
        result = { success: false, error: `Unknown tool: ${name}` };
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  });

  const transport = new StdioServerTransport();
  server.connect(transport).catch(console.error);
}

// Run directly
const isDirectRun = process.argv[1] && (
  process.argv[1].endsWith('/mcp.js') ||
  process.argv[1].endsWith('/index.js')
);
if (isDirectRun && !process.argv.includes('--no-auto-start')) {
  startMCPServer();
}
