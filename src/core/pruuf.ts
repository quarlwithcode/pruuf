/**
 * Pruuf Manager — High-level API for outcome tracking
 */

import { v4 as uuid } from 'uuid';
import path from 'path';
import {
  Outcome, EvidenceRow, AgentRow, OutcomeWithEvidence, PortfolioSummary,
  PruufConfig, DEFAULT_CONFIG, SPEC_VERSION, LogOutcomeRequest, PortfolioQuery,
  ToolResponse, Evidence, StoredReport, EvidenceType,
} from './types.js';
import { PruufDB } from './database.js';
import { WebhookManager } from './webhooks.js';
import { GlobalDB } from './global-db.js';

export class Pruuf {
  private _db: PruufDB;
  private config: PruufConfig;
  private webhookManager: WebhookManager;
  private _globalDB: GlobalDB | null = null;

  constructor(config: Partial<PruufConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this._db = new PruufDB(this.config);
    this.webhookManager = new WebhookManager(this.config);
  }

  get database(): PruufDB { return this._db; }

  private getGlobalDB(): GlobalDB | null {
    if (!this.config.global?.enabled || this.config.global?.sync_mode !== 'dual-write') return null;
    if (!this._globalDB) {
      this._globalDB = new GlobalDB(this.config.global.global_dir);
      if (this.config.global.auto_register) {
        const projectPath = path.resolve(this.config.data_dir);
        const projectName = path.basename(path.dirname(projectPath));
        this._globalDB.addProject(projectPath, projectName);
      }
    }
    return this._globalDB;
  }

  private dualWrite(outcome: Outcome, evidenceRows: EvidenceRow[]): void {
    try {
      const globalDB = this.getGlobalDB();
      if (globalDB) {
        const outcomeWithSource = { ...outcome, source: path.resolve(this.config.data_dir) };
        globalDB.db.bulkUpsertOutcomes([outcomeWithSource]);
        if (evidenceRows.length > 0) globalDB.db.bulkUpsertEvidence(evidenceRows);
      }
    } catch {
      // Don't let global write failures break local operations
    }
  }

  // ─── Log Outcome ────────────────────────────────────────

  logOutcome(request: LogOutcomeRequest): ToolResponse<OutcomeWithEvidence> {
    try {
      const now = new Date().toISOString();
      const outcomeId = uuid();

      const outcome: Outcome = {
        id: outcomeId,
        title: request.title,
        description: request.description,
        category: request.category,
        project: request.project || this.config.default_project || null,
        client: request.client || this.config.default_client || null,
        session_id: null,
        trigger: request.trigger || 'explicit-request',
        trigger_quote: request.triggerQuote || null,
        impact_time_saved: request.impact?.timeSaved || null,
        impact_money_saved: request.impact?.moneySaved ?? null,
        impact_value_created: request.impact?.valueCreated ?? null,
        impact_human_equivalent: request.impact?.humanEquivalent || null,
        tags: request.tags || [],
        agent_id: this.config.default_agent || null,
        source: 'local',
        clawck_entry_id: null,
        status: 'active',
        spec_version: SPEC_VERSION,
        created_at: now,
        updated_at: now,
      };

      this._db.insertOutcome(outcome);

      // Insert evidence
      const evidenceRows: EvidenceRow[] = [];
      if (request.evidence) {
        for (const e of request.evidence) {
          const row: EvidenceRow = {
            id: uuid(),
            outcome_id: outcomeId,
            type: e.type as EvidenceType,
            value: e.value,
            caption: e.caption || null,
            file_hash: null,
            created_at: now,
          };
          this._db.insertEvidence(row);
          evidenceRows.push(row);
        }
      }

      this.webhookManager.fire('outcome_logged', { outcome });
      this.dualWrite(outcome, evidenceRows);

      return { success: true, data: { ...outcome, evidence: evidenceRows } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Quick Log ──────────────────────────────────────────

  quickLog(input: { title: string; category?: string; project?: string; trigger?: string }): ToolResponse<OutcomeWithEvidence> {
    return this.logOutcome({
      title: input.title,
      description: input.title,
      category: (input.category as any) || 'other',
      project: input.project,
      trigger: (input.trigger as any) || 'explicit-request',
    });
  }

  // ─── Log Celebration ────────────────────────────────────

  logCelebration(input: { userMessage: string; whatWasAccomplished: string; project?: string; client?: string }): ToolResponse<OutcomeWithEvidence> {
    return this.logOutcome({
      title: input.whatWasAccomplished,
      description: input.whatWasAccomplished,
      category: 'deliverable',
      project: input.project,
      client: input.client,
      trigger: 'celebration',
      triggerQuote: input.userMessage,
    });
  }

  // ─── Get Outcome ────────────────────────────────────────

  getOutcome(id: string): ToolResponse<OutcomeWithEvidence> {
    try {
      const result = this._db.getOutcomeWithEvidence(id) || this._db.findOutcomeWithEvidenceByPrefix(id);
      if (!result) return { success: false, error: `Outcome not found: ${id}` };
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Query Outcomes ─────────────────────────────────────

  queryOutcomes(query: PortfolioQuery): ToolResponse<OutcomeWithEvidence[]> {
    try {
      const outcomes = this._db.queryOutcomes({
        category: query.category,
        project: query.project,
        client: query.client,
        tag: query.tag,
        from: query.startDate,
        to: query.endDate,
        limit: query.limit || 50,
      });

      const results: OutcomeWithEvidence[] = outcomes.map(o => ({
        ...o,
        evidence: this._db.getEvidenceByOutcome(o.id),
      }));

      return { success: true, data: results };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Get Summary ────────────────────────────────────────

  getSummary(): ToolResponse<PortfolioSummary> {
    try {
      return { success: true, data: this._db.getStats() };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Update Outcome ─────────────────────────────────────

  updateOutcome(input: { id: string; title?: string; description?: string; impact?: { timeSaved?: string; moneySaved?: number; valueCreated?: number; humanEquivalent?: string }; tags?: string[] }): ToolResponse<OutcomeWithEvidence> {
    try {
      const updates: Partial<Outcome> = {};
      if (input.title) updates.title = input.title;
      if (input.description) updates.description = input.description;
      if (input.tags) updates.tags = input.tags;
      if (input.impact) {
        if (input.impact.timeSaved) updates.impact_time_saved = input.impact.timeSaved;
        if (input.impact.moneySaved !== undefined) updates.impact_money_saved = input.impact.moneySaved;
        if (input.impact.valueCreated !== undefined) updates.impact_value_created = input.impact.valueCreated;
        if (input.impact.humanEquivalent) updates.impact_human_equivalent = input.impact.humanEquivalent;
      }

      // Try full ID first, then prefix
      let outcome = this._db.updateOutcome(input.id, updates);
      if (!outcome) {
        const found = this._db.findOutcomeByPrefix(input.id);
        if (found) outcome = this._db.updateOutcome(found.id, updates);
      }
      if (!outcome) return { success: false, error: `Outcome not found: ${input.id}` };

      const evidence = this._db.getEvidenceByOutcome(outcome.id);
      return { success: true, data: { ...outcome, evidence } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Delete Outcome ─────────────────────────────────────

  deleteOutcome(id: string): ToolResponse<void> {
    try {
      let deleted = this._db.deleteOutcome(id);
      if (!deleted) {
        const found = this._db.findOutcomeByPrefix(id);
        if (found) deleted = this._db.deleteOutcome(found.id);
      }
      if (!deleted) return { success: false, error: `Outcome not found: ${id}` };
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Add Evidence ───────────────────────────────────────

  addEvidence(input: { outcomeId: string; type: EvidenceType; value: string; caption?: string }): ToolResponse<OutcomeWithEvidence> {
    try {
      // Try full ID first, then prefix
      let outcome = this._db.getOutcomeById(input.outcomeId);
      if (!outcome) outcome = this._db.findOutcomeByPrefix(input.outcomeId);
      if (!outcome) return { success: false, error: `Outcome not found: ${input.outcomeId}` };

      const row: EvidenceRow = {
        id: uuid(),
        outcome_id: outcome.id,
        type: input.type,
        value: input.value,
        caption: input.caption || null,
        file_hash: null,
        created_at: new Date().toISOString(),
      };
      this._db.insertEvidence(row);

      this.webhookManager.fire('evidence_added', { outcome, evidence: row });

      const evidence = this._db.getEvidenceByOutcome(outcome.id);
      return { success: true, data: { ...outcome, evidence } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Link Clawck Entry ──────────────────────────────────

  linkClawckEntry(outcomeId: string, clawckEntryId: string): ToolResponse<OutcomeWithEvidence> {
    try {
      let outcome = this._db.getOutcomeById(outcomeId);
      if (!outcome) outcome = this._db.findOutcomeByPrefix(outcomeId);
      if (!outcome) return { success: false, error: `Outcome not found: ${outcomeId}` };

      const updated = this._db.updateOutcome(outcome.id, { clawck_entry_id: clawckEntryId });
      if (!updated) return { success: false, error: 'Update failed' };

      const evidence = this._db.getEvidenceByOutcome(updated.id);
      return { success: true, data: { ...updated, evidence } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── List Categories ────────────────────────────────────

  listCategories(): ToolResponse<string[]> {
    return {
      success: true,
      data: [
        'deliverable', 'automation', 'research', 'communication',
        'problem-solved', 'creative', 'integration', 'optimization', 'other',
      ],
    };
  }

  // ─── Agents ─────────────────────────────────────────────

  getAgent(agentId: string): AgentRow | null {
    return this._db.getAgent(agentId);
  }

  getAllAgents(): AgentRow[] {
    return this._db.getAllAgents();
  }

  upsertAgent(agent: AgentRow): AgentRow {
    return this._db.upsertAgent(agent);
  }

  // ─── Reports ────────────────────────────────────────────

  saveReport(report: StoredReport): StoredReport {
    return this._db.insertReport(report);
  }

  getReport(id: string): StoredReport | null {
    return this._db.getReport(id);
  }

  listReports(limit?: number): StoredReport[] {
    return this._db.listReports(limit);
  }

  deleteReport(id: string): boolean {
    return this._db.deleteReport(id);
  }

  // ─── Portfolio ──────────────────────────────────────────

  getPortfolio(agentId?: string): ToolResponse<{ agentId: string; outcomes: OutcomeWithEvidence[]; stats: PortfolioSummary }> {
    try {
      const agent = agentId || this.config.default_agent || 'default-agent';
      const filters = agentId ? { agent_id: agentId, limit: 1000 } : { limit: 1000 };
      const outcomes = this._db.queryOutcomes(filters);
      const results: OutcomeWithEvidence[] = outcomes.map(o => ({
        ...o,
        evidence: this._db.getEvidenceByOutcome(o.id),
      }));
      const stats = this._db.getStats();
      return { success: true, data: { agentId: agent, outcomes: results, stats } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // ─── Legacy Migration ──────────────────────────────────

  migrateLegacy(jsonDir: string): number {
    return this._db.migrateLegacyJSON(jsonDir);
  }

  // ─── Cleanup ────────────────────────────────────────────

  get webhooks(): WebhookManager { return this.webhookManager; }

  close(): void {
    if (this._globalDB) {
      this._globalDB.close();
      this._globalDB = null;
    }
    this._db.close();
  }
}
