/**
 * Pruuf REST API Server
 */

import express from 'express';
import cors from 'cors';
import { v4 as uuid } from 'uuid';
import { Pruuf } from '../core/pruuf.js';
import { PruufConfig, DEFAULT_CONFIG, APP_VERSION, SPEC_VERSION } from '../core/types.js';
import { SyncManager } from '../core/sync.js';
import { generateHTMLReport } from '../reports/html.js';
import { generateMarkdownReport } from '../reports/markdown.js';
import { getDashboardHTML } from '../portfolio/template.js';

export async function createServer(config: Partial<PruufConfig> = {}): Promise<{ app: express.Express; pruuf: Pruuf; syncManager?: SyncManager }> {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const pruuf = new Pruuf(fullConfig);
  const app = express();

  app.use(cors());
  app.use(express.json());

  // ─── Dashboard ──────────────────────────────────────────
  app.get('/', (_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.send(getDashboardHTML(fullConfig.port));
  });

  // ─── Health ─────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', version: APP_VERSION, spec: SPEC_VERSION });
  });

  app.get('/api/stats', (_req, res) => {
    const result = pruuf.getSummary();
    res.json(result.data);
  });

  // ─── Outcomes ───────────────────────────────────────────

  app.post('/api/outcomes', (req, res) => {
    try {
      const result = pruuf.logOutcome(req.body);
      if (!result.success) return res.status(400).json({ error: result.error });
      res.status(201).json(result.data);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/outcomes', (req, res) => {
    const result = pruuf.queryOutcomes({
      category: req.query.category as any,
      project: req.query.project as string,
      client: req.query.client as string,
      tag: req.query.tag as string,
      startDate: req.query.from as string,
      endDate: req.query.to as string,
      limit: req.query.limit ? parseInt(req.query.limit as string) : 50,
    });
    res.json(result.data || []);
  });

  app.get('/api/outcomes/:id', (req, res) => {
    const result = pruuf.getOutcome(req.params.id);
    if (!result.success) return res.status(404).json({ error: result.error });
    res.json(result.data);
  });

  app.patch('/api/outcomes/:id', (req, res) => {
    const result = pruuf.updateOutcome({ id: req.params.id, ...req.body });
    if (!result.success) return res.status(404).json({ error: result.error });
    res.json(result.data);
  });

  app.delete('/api/outcomes/:id', (req, res) => {
    const result = pruuf.deleteOutcome(req.params.id);
    if (!result.success) return res.status(404).json({ error: result.error });
    res.json({ ok: true });
  });

  // ─── Evidence ───────────────────────────────────────────

  app.post('/api/outcomes/:id/evidence', (req, res) => {
    const result = pruuf.addEvidence({ outcomeId: req.params.id, ...req.body });
    if (!result.success) return res.status(404).json({ error: result.error });
    res.status(201).json(result.data);
  });

  app.get('/api/outcomes/:id/evidence', (req, res) => {
    const result = pruuf.getOutcome(req.params.id);
    if (!result.success) return res.status(404).json({ error: result.error });
    res.json(result.data!.evidence);
  });

  // ─── Agents ─────────────────────────────────────────────

  app.get('/api/agents', (_req, res) => {
    res.json(pruuf.getAllAgents());
  });

  app.get('/api/agents/:id', (req, res) => {
    const agent = pruuf.getAgent(req.params.id);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    res.json(agent);
  });

  app.patch('/api/agents/:id', (req, res) => {
    const existing = pruuf.getAgent(req.params.id);
    const now = new Date().toISOString();
    const agent = pruuf.upsertAgent({
      agent_id: req.params.id,
      display_name: req.body.display_name ?? existing?.display_name ?? null,
      description: req.body.description ?? existing?.description ?? null,
      avatar_url: req.body.avatar_url ?? existing?.avatar_url ?? null,
      portfolio_slug: req.body.portfolio_slug ?? existing?.portfolio_slug ?? null,
      portfolio_config: req.body.portfolio_config ?? existing?.portfolio_config ?? {},
      created_at: existing?.created_at ?? now,
      updated_at: now,
    });
    res.json(agent);
  });

  // ─── Portfolio ──────────────────────────────────────────

  app.get('/api/portfolio/:agentId', (req, res) => {
    const result = pruuf.getPortfolio(req.params.agentId);
    if (!result.success) return res.status(400).json({ error: result.error });
    res.json(result.data);
  });

  app.get('/api/portfolio/:agentId/site', async (req, res) => {
    const result = pruuf.getPortfolio(req.params.agentId);
    if (!result.success) return res.status(400).json({ error: result.error });
    const { generatePortfolioHTML } = await import('../portfolio/generator.js');
    const html = generatePortfolioHTML(result.data!, fullConfig.portfolio);
    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  });

  // ─── Reports ────────────────────────────────────────────

  app.post('/api/reports/generate', (req, res) => {
    try {
      const { format = 'markdown', startDate, endDate, name, save } = req.body;
      const outcomes = pruuf.queryOutcomes({ startDate, endDate, limit: 100 });
      const summary = pruuf.getSummary();

      let content: string;
      if (format === 'html') {
        content = generateHTMLReport(summary.data!, outcomes.data || []);
      } else {
        content = generateMarkdownReport(summary.data!, outcomes.data || []);
      }

      if (save) {
        const now = new Date().toISOString();
        const saved = pruuf.saveReport({
          id: uuid(),
          name: name || `Report ${now.split('T')[0]}`,
          period: 'custom',
          period_start: startDate || '',
          period_end: endDate || now,
          format,
          content,
          metadata: { total_outcomes: summary.data?.totalOutcomes || 0 },
          created_at: now,
        });
        res.json({ id: saved.id, content });
      } else {
        res.json({ content });
      }
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/reports', (req, res) => {
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
    res.json(pruuf.listReports(limit));
  });

  app.get('/api/reports/:id', (req, res) => {
    const report = pruuf.getReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found' });
    res.json(report);
  });

  app.delete('/api/reports/:id', (req, res) => {
    const deleted = pruuf.deleteReport(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Report not found' });
    res.json({ ok: true });
  });

  // ─── Sync ──────────────────────────────────────────────

  let syncManager: SyncManager | null = null;

  if (fullConfig.remote_sources && fullConfig.remote_sources.length > 0) {
    syncManager = new SyncManager(fullConfig, pruuf.database);
    syncManager.start();
  }

  app.get('/api/sync/status', (_req, res) => {
    if (!syncManager) return res.json({ enabled: false, states: [] });
    res.json({ enabled: true, states: syncManager.getStates() });
  });

  app.post('/api/sync/trigger', async (_req, res) => {
    if (!syncManager) return res.status(400).json({ error: 'Sync not configured' });
    const states = await syncManager.syncAll();
    res.json({ states });
  });

  return { app, pruuf, syncManager: syncManager ?? undefined };
}

export async function startServer(config: Partial<PruufConfig> = {}): Promise<void> {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const { app } = await createServer(fullConfig);
  const port = fullConfig.port;

  app.listen(port, () => {
    console.log(`\n  Pruuf is running!`);
    console.log(`  ├─ Dashboard:  http://localhost:${port}`);
    console.log(`  ├─ API:        http://localhost:${port}/api`);
    console.log(`  ├─ Data dir:   ${fullConfig.data_dir}`);
    console.log(`  └─ Spec:       v${SPEC_VERSION}\n`);
  });
}
