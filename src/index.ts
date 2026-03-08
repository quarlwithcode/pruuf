#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import {
  initStorage,
  log_outcome,
  quick_log,
  log_celebration,
  get_outcome,
  query_portfolio,
  get_portfolio,
  get_summary,
  add_evidence,
  update_outcome,
  delete_outcome,
  list_categories,
  generate_report,
} from './handlers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Initialize storage with data directory and agent ID from env
const dataDir = process.env.PRUUF_DATA_DIR || join(__dirname, '..', 'data');
const agentId = process.env.PRUUF_AGENT_ID || 'default-agent';
initStorage(dataDir, agentId);

const server = new Server(
  {
    name: 'pruuf',
    version: '0.1.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

const TOOLS = [
  {
    name: 'log_outcome',
    description: 'Log a completed outcome/achievement to the AI portfolio. Use when work is done and should be recorded as proof.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Brief title of what was accomplished' },
        description: { type: 'string', description: 'Detailed description' },
        category: {
          type: 'string',
          enum: ['deliverable', 'automation', 'research', 'communication', 'problem-solved', 'creative', 'integration', 'optimization', 'other'],
        },
        project: { type: 'string', description: 'Project name' },
        client: { type: 'string', description: 'Client name' },
        trigger: {
          type: 'string',
          enum: ['celebration', 'explicit-request', 'milestone', 'completion', 'feedback', 'auto-detect'],
          default: 'explicit-request',
        },
        triggerQuote: { type: 'string', description: "User's exact words that triggered this log" },
        evidence: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['screenshot', 'link', 'file', 'quote', 'metric'] },
              value: { type: 'string' },
              caption: { type: 'string' },
            },
          },
        },
        impact: {
          type: 'object',
          properties: {
            timeSaved: { type: 'string' },
            moneySaved: { type: 'number' },
            valueCreated: { type: 'number' },
            humanEquivalent: { type: 'string' },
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
      type: 'object',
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
      type: 'object',
      properties: {
        userMessage: { type: 'string', description: "User's celebratory message (e.g., 'Great job!', '🎉')" },
        whatWasAccomplished: { type: 'string', description: 'What the AI accomplished that triggered the celebration' },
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
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Outcome ID (or prefix)' },
      },
      required: ['id'],
    },
  },
  {
    name: 'query_portfolio',
    description: 'Query portfolio with filters.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string' },
        project: { type: 'string' },
        client: { type: 'string' },
        tag: { type: 'string' },
        startDate: { type: 'string', description: 'ISO date' },
        endDate: { type: 'string', description: 'ISO date' },
        limit: { type: 'number', default: 50 },
      },
    },
  },
  {
    name: 'get_portfolio',
    description: 'Get the full portfolio with all outcomes.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_summary',
    description: 'Get portfolio summary/stats.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'add_evidence',
    description: 'Add evidence/proof to an existing outcome.',
    inputSchema: {
      type: 'object',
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
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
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
      type: 'object',
      properties: {
        id: { type: 'string' },
      },
      required: ['id'],
    },
  },
  {
    name: 'list_categories',
    description: 'List available outcome categories.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'generate_report',
    description: 'Generate a portfolio report.',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['markdown', 'html'], default: 'markdown' },
        startDate: { type: 'string' },
        endDate: { type: 'string' },
      },
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  let result: any;

  switch (name) {
    case 'log_outcome':
      result = await log_outcome(args as any);
      break;
    case 'quick_log':
      result = await quick_log(args as any);
      break;
    case 'log_celebration':
      result = await log_celebration(args as any);
      break;
    case 'get_outcome':
      result = await get_outcome((args as any)?.id);
      break;
    case 'query_portfolio':
      result = await query_portfolio(args as any || {});
      break;
    case 'get_portfolio':
      result = await get_portfolio();
      break;
    case 'get_summary':
      result = await get_summary();
      break;
    case 'add_evidence':
      result = await add_evidence(args as any);
      break;
    case 'update_outcome':
      result = await update_outcome(args as any);
      break;
    case 'delete_outcome':
      result = await delete_outcome((args as any)?.id);
      break;
    case 'list_categories':
      result = await list_categories();
      break;
    case 'generate_report':
      result = await generate_report(args as any || { format: 'markdown' });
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
