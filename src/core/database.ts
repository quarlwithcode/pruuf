/**
 * PruufDB — SQLite database layer via better-sqlite3
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import {
  Outcome, EvidenceRow, AssetRow, AgentRow, SyncState, StoredReport,
  PruufConfig, DEFAULT_CONFIG, OutcomeWithEvidence, EvidenceType,
} from './types.js';

export class PruufDB {
  private db: Database.Database;
  private config: PruufConfig;
  private dbPath: string;

  constructor(config: Partial<PruufConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    const dbDir = path.resolve(this.config.data_dir);
    if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
    this.dbPath = path.join(dbDir, 'pruuf.db');
    this.db = new Database(this.dbPath);
    this.migrate();
  }

  private migrate(): void {
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');

    // ─── outcomes table ─────────────────────────────────
    this.db.exec(`CREATE TABLE IF NOT EXISTS outcomes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      project TEXT,
      client TEXT,
      session_id TEXT,
      trigger_ TEXT NOT NULL DEFAULT 'explicit-request',
      trigger_quote TEXT,
      impact_time_saved TEXT,
      impact_money_saved REAL,
      impact_value_created REAL,
      impact_human_equivalent TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      agent_id TEXT,
      source TEXT NOT NULL DEFAULT 'local',
      clawck_entry_id TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      spec_version TEXT NOT NULL DEFAULT '0.1.0',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`);

    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_outcomes_agent_id ON outcomes(agent_id)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_outcomes_project ON outcomes(project)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_outcomes_client ON outcomes(client)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_outcomes_category ON outcomes(category)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_outcomes_created_at ON outcomes(created_at)`);

    // ─── evidence table ─────────────────────────────────
    this.db.exec(`CREATE TABLE IF NOT EXISTS evidence (
      id TEXT PRIMARY KEY,
      outcome_id TEXT NOT NULL,
      type TEXT NOT NULL,
      value TEXT NOT NULL,
      caption TEXT,
      file_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (outcome_id) REFERENCES outcomes(id) ON DELETE CASCADE
    )`);

    // ─── assets table ───────────────────────────────────
    this.db.exec(`CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      outcome_id TEXT,
      evidence_id TEXT,
      filename TEXT NOT NULL,
      mime_type TEXT,
      size_bytes INTEGER,
      storage_path TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (outcome_id) REFERENCES outcomes(id) ON DELETE SET NULL,
      FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE SET NULL
    )`);

    // ─── agents table ───────────────────────────────────
    this.db.exec(`CREATE TABLE IF NOT EXISTS agents (
      agent_id TEXT PRIMARY KEY,
      display_name TEXT,
      description TEXT,
      avatar_url TEXT,
      portfolio_slug TEXT UNIQUE,
      portfolio_config TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`);

    // ─── sync_state table ───────────────────────────────
    this.db.exec(`CREATE TABLE IF NOT EXISTS sync_state (
      source_name TEXT PRIMARY KEY,
      last_sync_at TEXT NOT NULL,
      last_status TEXT NOT NULL DEFAULT 'success',
      last_error TEXT,
      entries_synced INTEGER NOT NULL DEFAULT 0
    )`);

    // ─── reports table ──────────────────────────────────
    this.db.exec(`CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      period TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'markdown',
      content BLOB,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
  }

  get path(): string { return this.dbPath; }

  // ─── Outcomes CRUD ──────────────────────────────────────

  insertOutcome(outcome: Outcome): Outcome {
    this.db.prepare(
      `INSERT INTO outcomes (id, title, description, category, project, client, session_id, trigger_, trigger_quote, impact_time_saved, impact_money_saved, impact_value_created, impact_human_equivalent, tags, agent_id, source, clawck_entry_id, status, spec_version, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      outcome.id, outcome.title, outcome.description, outcome.category,
      outcome.project, outcome.client, outcome.session_id,
      outcome.trigger, outcome.trigger_quote,
      outcome.impact_time_saved, outcome.impact_money_saved,
      outcome.impact_value_created, outcome.impact_human_equivalent,
      JSON.stringify(outcome.tags), outcome.agent_id, outcome.source,
      outcome.clawck_entry_id, outcome.status, outcome.spec_version,
      outcome.created_at, outcome.updated_at
    );
    return outcome;
  }

  getOutcomeById(id: string): Outcome | null {
    const row = this.db.prepare('SELECT * FROM outcomes WHERE id = ?').get(id) as any;
    return row ? this.rowToOutcome(row) : null;
  }

  findOutcomeByPrefix(prefix: string): Outcome | null {
    const rows = this.db.prepare('SELECT * FROM outcomes WHERE id LIKE ? LIMIT 1').all(prefix + '%') as any[];
    return rows.length > 0 ? this.rowToOutcome(rows[0]) : null;
  }

  updateOutcome(id: string, updates: Partial<Outcome>): Outcome | null {
    const existing = this.getOutcomeById(id);
    if (!existing) return null;

    const fields: string[] = [];
    const values: any[] = [];

    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title); }
    if (updates.description !== undefined) { fields.push('description = ?'); values.push(updates.description); }
    if (updates.category !== undefined) { fields.push('category = ?'); values.push(updates.category); }
    if (updates.project !== undefined) { fields.push('project = ?'); values.push(updates.project); }
    if (updates.client !== undefined) { fields.push('client = ?'); values.push(updates.client); }
    if (updates.impact_time_saved !== undefined) { fields.push('impact_time_saved = ?'); values.push(updates.impact_time_saved); }
    if (updates.impact_money_saved !== undefined) { fields.push('impact_money_saved = ?'); values.push(updates.impact_money_saved); }
    if (updates.impact_value_created !== undefined) { fields.push('impact_value_created = ?'); values.push(updates.impact_value_created); }
    if (updates.impact_human_equivalent !== undefined) { fields.push('impact_human_equivalent = ?'); values.push(updates.impact_human_equivalent); }
    if (updates.tags !== undefined) { fields.push('tags = ?'); values.push(JSON.stringify(updates.tags)); }
    if (updates.clawck_entry_id !== undefined) { fields.push('clawck_entry_id = ?'); values.push(updates.clawck_entry_id); }
    if (updates.status !== undefined) { fields.push('status = ?'); values.push(updates.status); }

    fields.push("updated_at = datetime('now')");
    if (fields.length === 1) return existing;

    values.push(id);
    this.db.prepare(`UPDATE outcomes SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    return this.getOutcomeById(id);
  }

  deleteOutcome(id: string): boolean {
    const result = this.db.prepare('DELETE FROM outcomes WHERE id = ?').run(id);
    return result.changes > 0;
  }

  queryOutcomes(filters: {
    category?: string;
    project?: string;
    client?: string;
    agent_id?: string;
    tag?: string;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
  } = {}): Outcome[] {
    const conds: string[] = [];
    const params: any[] = [];

    if (filters.category) { conds.push('category = ?'); params.push(filters.category); }
    if (filters.project) { conds.push('project = ?'); params.push(filters.project); }
    if (filters.client) { conds.push('client = ?'); params.push(filters.client); }
    if (filters.agent_id) { conds.push('agent_id = ?'); params.push(filters.agent_id); }
    if (filters.tag) { conds.push("tags LIKE ?"); params.push(`%"${filters.tag}"%`); }
    if (filters.from) { conds.push('created_at >= ?'); params.push(filters.from); }
    if (filters.to) { conds.push('created_at <= ?'); params.push(filters.to); }

    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const sql = `SELECT * FROM outcomes ${where} ORDER BY created_at DESC LIMIT ${filters.limit || 50} OFFSET ${filters.offset || 0}`;
    const rows = this.db.prepare(sql).all(...params) as any[];
    return rows.map(row => this.rowToOutcome(row));
  }

  countOutcomes(): number {
    const row = this.db.prepare('SELECT COUNT(*) as c FROM outcomes').get() as any;
    return row?.c || 0;
  }

  getStats(): { totalOutcomes: number; byCategory: Record<string, number>; byProject: Record<string, number> } {
    const total = this.countOutcomes();
    const byCategory: Record<string, number> = {};
    const byCatRows = this.db.prepare('SELECT category, COUNT(*) as c FROM outcomes GROUP BY category').all() as any[];
    for (const row of byCatRows) { byCategory[row.category] = row.c; }
    const byProject: Record<string, number> = {};
    const byProjRows = this.db.prepare('SELECT project, COUNT(*) as c FROM outcomes WHERE project IS NOT NULL GROUP BY project').all() as any[];
    for (const row of byProjRows) { byProject[row.project] = row.c; }
    return { totalOutcomes: total, byCategory, byProject };
  }

  bulkUpsertOutcomes(outcomes: Outcome[]): number {
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO outcomes (id, title, description, category, project, client, session_id, trigger_, trigger_quote, impact_time_saved, impact_money_saved, impact_value_created, impact_human_equivalent, tags, agent_id, source, clawck_entry_id, status, spec_version, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    );
    const runMany = this.db.transaction((items: Outcome[]) => {
      for (const o of items) {
        stmt.run(
          o.id, o.title, o.description, o.category, o.project, o.client,
          o.session_id, o.trigger, o.trigger_quote,
          o.impact_time_saved, o.impact_money_saved, o.impact_value_created,
          o.impact_human_equivalent, JSON.stringify(o.tags), o.agent_id,
          o.source, o.clawck_entry_id, o.status, o.spec_version,
          o.created_at, o.updated_at
        );
      }
    });
    runMany(outcomes);
    return outcomes.length;
  }

  private rowToOutcome(row: any): Outcome {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      project: row.project || null,
      client: row.client || null,
      session_id: row.session_id || null,
      trigger: row.trigger_,
      trigger_quote: row.trigger_quote || null,
      impact_time_saved: row.impact_time_saved || null,
      impact_money_saved: row.impact_money_saved ?? null,
      impact_value_created: row.impact_value_created ?? null,
      impact_human_equivalent: row.impact_human_equivalent || null,
      tags: JSON.parse(row.tags || '[]'),
      agent_id: row.agent_id || null,
      source: row.source || 'local',
      clawck_entry_id: row.clawck_entry_id || null,
      status: row.status || 'active',
      spec_version: row.spec_version || '0.1.0',
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  // ─── Evidence CRUD ──────────────────────────────────────

  insertEvidence(evidence: EvidenceRow): EvidenceRow {
    this.db.prepare(
      `INSERT INTO evidence (id, outcome_id, type, value, caption, file_hash, created_at) VALUES (?,?,?,?,?,?,?)`
    ).run(evidence.id, evidence.outcome_id, evidence.type, evidence.value, evidence.caption, evidence.file_hash, evidence.created_at);
    return evidence;
  }

  getEvidenceByOutcome(outcomeId: string): EvidenceRow[] {
    const rows = this.db.prepare('SELECT * FROM evidence WHERE outcome_id = ? ORDER BY created_at').all(outcomeId) as any[];
    return rows.map(row => this.rowToEvidence(row));
  }

  deleteEvidence(id: string): boolean {
    const result = this.db.prepare('DELETE FROM evidence WHERE id = ?').run(id);
    return result.changes > 0;
  }

  bulkUpsertEvidence(evidence: EvidenceRow[]): number {
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO evidence (id, outcome_id, type, value, caption, file_hash, created_at) VALUES (?,?,?,?,?,?,?)`
    );
    const runMany = this.db.transaction((items: EvidenceRow[]) => {
      for (const e of items) {
        stmt.run(e.id, e.outcome_id, e.type, e.value, e.caption, e.file_hash, e.created_at);
      }
    });
    runMany(evidence);
    return evidence.length;
  }

  getAllEvidence(outcomeIds: string[]): EvidenceRow[] {
    if (outcomeIds.length === 0) return [];
    const placeholders = outcomeIds.map(() => '?').join(',');
    const rows = this.db.prepare(`SELECT * FROM evidence WHERE outcome_id IN (${placeholders}) ORDER BY created_at`).all(...outcomeIds) as any[];
    return rows.map(row => this.rowToEvidence(row));
  }

  private rowToEvidence(row: any): EvidenceRow {
    return {
      id: row.id,
      outcome_id: row.outcome_id,
      type: row.type,
      value: row.value,
      caption: row.caption || null,
      file_hash: row.file_hash || null,
      created_at: row.created_at,
    };
  }

  // ─── Assets CRUD ────────────────────────────────────────

  insertAsset(asset: AssetRow): AssetRow {
    this.db.prepare(
      `INSERT INTO assets (id, outcome_id, evidence_id, filename, mime_type, size_bytes, storage_path, created_at) VALUES (?,?,?,?,?,?,?,?)`
    ).run(asset.id, asset.outcome_id, asset.evidence_id, asset.filename, asset.mime_type, asset.size_bytes, asset.storage_path, asset.created_at);
    return asset;
  }

  getAssetsByOutcome(outcomeId: string): AssetRow[] {
    const rows = this.db.prepare('SELECT * FROM assets WHERE outcome_id = ?').all(outcomeId) as any[];
    return rows as AssetRow[];
  }

  getAssetByHash(fileHash: string): AssetRow | null {
    const row = this.db.prepare('SELECT * FROM assets WHERE id IN (SELECT a.id FROM assets a JOIN evidence e ON a.evidence_id = e.id WHERE e.file_hash = ?) LIMIT 1').get(fileHash) as any;
    return row || null;
  }

  // ─── Agents CRUD ────────────────────────────────────────

  upsertAgent(agent: AgentRow): AgentRow {
    this.db.prepare(
      `INSERT OR REPLACE INTO agents (agent_id, display_name, description, avatar_url, portfolio_slug, portfolio_config, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`
    ).run(agent.agent_id, agent.display_name, agent.description, agent.avatar_url, agent.portfolio_slug, JSON.stringify(agent.portfolio_config), agent.created_at, agent.updated_at);
    return agent;
  }

  getAgent(agentId: string): AgentRow | null {
    const row = this.db.prepare('SELECT * FROM agents WHERE agent_id = ?').get(agentId) as any;
    return row ? this.rowToAgent(row) : null;
  }

  getAllAgents(): AgentRow[] {
    const rows = this.db.prepare('SELECT * FROM agents ORDER BY agent_id').all() as any[];
    return rows.map(r => this.rowToAgent(r));
  }

  private rowToAgent(row: any): AgentRow {
    return {
      agent_id: row.agent_id,
      display_name: row.display_name || null,
      description: row.description || null,
      avatar_url: row.avatar_url || null,
      portfolio_slug: row.portfolio_slug || null,
      portfolio_config: JSON.parse(row.portfolio_config || '{}'),
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  // ─── Sync State ─────────────────────────────────────────

  getSyncState(sourceName: string): SyncState | null {
    const row = this.db.prepare('SELECT * FROM sync_state WHERE source_name = ?').get(sourceName) as any;
    if (!row) return null;
    return { source_name: row.source_name, last_sync_at: row.last_sync_at, last_status: row.last_status, last_error: row.last_error, entries_synced: row.entries_synced };
  }

  setSyncState(state: SyncState): void {
    this.db.prepare(
      `INSERT OR REPLACE INTO sync_state (source_name, last_sync_at, last_status, last_error, entries_synced) VALUES (?,?,?,?,?)`
    ).run(state.source_name, state.last_sync_at, state.last_status, state.last_error || null, state.entries_synced);
  }

  getAllSyncStates(): SyncState[] {
    const rows = this.db.prepare('SELECT * FROM sync_state ORDER BY source_name').all() as any[];
    return rows.map(row => ({
      source_name: row.source_name as string,
      last_sync_at: row.last_sync_at as string,
      last_status: row.last_status as 'success' | 'error',
      last_error: row.last_error as string | undefined,
      entries_synced: row.entries_synced as number,
    }));
  }

  // ─── Reports ────────────────────────────────────────────

  insertReport(report: StoredReport): StoredReport {
    const content = Buffer.from(report.content, 'utf-8');
    this.db.prepare(
      `INSERT INTO reports (id, name, period, period_start, period_end, format, content, metadata, created_at) VALUES (?,?,?,?,?,?,?,?,?)`
    ).run(report.id, report.name, report.period, report.period_start, report.period_end, report.format, content, JSON.stringify(report.metadata), report.created_at);
    return report;
  }

  getReport(id: string): StoredReport | null {
    const row = this.db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as any;
    if (!row) return null;
    return this.rowToReport(row);
  }

  listReports(limit: number = 50): StoredReport[] {
    const rows = this.db.prepare('SELECT id, name, period, period_start, period_end, format, metadata, created_at FROM reports ORDER BY created_at DESC LIMIT ?').all(limit) as any[];
    return rows.map(r => this.rowToReport(r));
  }

  deleteReport(id: string): boolean {
    const result = this.db.prepare('DELETE FROM reports WHERE id = ?').run(id);
    return result.changes > 0;
  }

  private rowToReport(row: any): StoredReport {
    let content = '';
    if (row.content) {
      const buf = Buffer.isBuffer(row.content) ? row.content : Buffer.from(row.content);
      content = buf.toString('utf-8');
    }
    return {
      id: row.id,
      name: row.name,
      period: row.period,
      period_start: row.period_start,
      period_end: row.period_end,
      format: row.format,
      content,
      metadata: JSON.parse(row.metadata || '{}'),
      created_at: row.created_at,
    };
  }

  // ─── Outcome + Evidence composite ───────────────────────

  getOutcomeWithEvidence(id: string): OutcomeWithEvidence | null {
    const outcome = this.getOutcomeById(id);
    if (!outcome) return null;
    const evidence = this.getEvidenceByOutcome(id);
    return { ...outcome, evidence };
  }

  findOutcomeWithEvidenceByPrefix(prefix: string): OutcomeWithEvidence | null {
    const outcome = this.findOutcomeByPrefix(prefix);
    if (!outcome) return null;
    const evidence = this.getEvidenceByOutcome(outcome.id);
    return { ...outcome, evidence };
  }

  // ─── Legacy JSON Migration ──────────────────────────────

  migrateLegacyJSON(jsonDir: string): number {
    if (!fs.existsSync(jsonDir)) return 0;

    const files = fs.readdirSync(jsonDir).filter(f => f.endsWith('.json'));
    let migrated = 0;

    const insertOutcome = this.db.prepare(
      `INSERT OR IGNORE INTO outcomes (id, title, description, category, project, client, session_id, trigger_, trigger_quote, impact_time_saved, impact_money_saved, impact_value_created, impact_human_equivalent, tags, agent_id, source, status, spec_version, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    );
    const insertEvidence = this.db.prepare(
      `INSERT OR IGNORE INTO evidence (id, outcome_id, type, value, caption, created_at) VALUES (?,?,?,?,?,?)`
    );

    const runMigration = this.db.transaction(() => {
      for (const file of files) {
        try {
          const content = fs.readFileSync(path.join(jsonDir, file), 'utf-8');
          const portfolio = JSON.parse(content);
          if (!portfolio.outcomes) continue;

          for (const o of portfolio.outcomes) {
            insertOutcome.run(
              o.id, o.title, o.description || o.title, o.category || 'other',
              o.project || null, o.client || null, o.sessionId || null,
              o.trigger || 'explicit-request', o.triggerQuote || null,
              o.impact?.timeSaved || null, o.impact?.moneySaved ?? null,
              o.impact?.valueCreated ?? null, o.impact?.humanEquivalent || null,
              JSON.stringify(o.tags || []), o.agentId || portfolio.agentId || null,
              'legacy-json', 'active', '0.1.0',
              o.timestamp || new Date().toISOString(), o.timestamp || new Date().toISOString()
            );
            migrated++;

            if (o.evidence && Array.isArray(o.evidence)) {
              for (const e of o.evidence) {
                insertEvidence.run(
                  randomUUID(), o.id, e.type, e.value, e.caption || null,
                  o.timestamp || new Date().toISOString()
                );
              }
            }
          }
        } catch {
          // Skip malformed JSON files
        }
      }
    });

    runMigration();
    return migrated;
  }

  close(): void {
    this.db.close();
  }
}
