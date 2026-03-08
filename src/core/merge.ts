/**
 * Merge logic — combine two pruuf databases
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { PruufDB } from './database.js';
import { Outcome, EvidenceRow, MergeResult } from './types.js';

export function mergeDatabase(sourcePath: string, targetDB: PruufDB, options?: {
  source?: string;
  dryRun?: boolean;
  since?: string;
}): MergeResult {
  const absSource = path.resolve(sourcePath);
  const dbFile = absSource.endsWith('pruuf.db') ? absSource : path.join(absSource, 'pruuf.db');

  if (!fs.existsSync(dbFile)) {
    throw new Error(`Source database not found: ${dbFile}`);
  }

  const sourceDB = new Database(dbFile, { readonly: true });

  try {
    // Query outcomes from source
    let outcomeSQL = 'SELECT * FROM outcomes';
    const params: any[] = [];
    if (options?.since) {
      outcomeSQL += ' WHERE updated_at > ?';
      params.push(options.since);
    }

    const rows = sourceDB.prepare(outcomeSQL).all(...params) as any[];

    if (rows.length === 0) {
      return { outcomes_merged: 0, evidence_merged: 0, skipped: 0, source_path: absSource };
    }

    const sourceLabel = options?.source || absSource;

    // Map rows to Outcome objects
    const outcomes: Outcome[] = rows.map((row: any) => ({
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
      source: sourceLabel,
      clawck_entry_id: row.clawck_entry_id || null,
      status: row.status || 'active',
      spec_version: row.spec_version || '0.1.0',
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));

    // Get all evidence for these outcomes
    const outcomeIds = outcomes.map(o => o.id);
    const evidencePlaceholders = outcomeIds.map(() => '?').join(',');
    const evidenceRows = sourceDB.prepare(
      `SELECT * FROM evidence WHERE outcome_id IN (${evidencePlaceholders})`
    ).all(...outcomeIds) as any[];

    const evidence: EvidenceRow[] = evidenceRows.map((row: any) => ({
      id: row.id,
      outcome_id: row.outcome_id,
      type: row.type,
      value: row.value,
      caption: row.caption || null,
      file_hash: row.file_hash || null,
      created_at: row.created_at,
    }));

    if (options?.dryRun) {
      return {
        outcomes_merged: outcomes.length,
        evidence_merged: evidence.length,
        skipped: 0,
        source_path: absSource,
      };
    }

    // Write to target
    targetDB.bulkUpsertOutcomes(outcomes);
    if (evidence.length > 0) {
      targetDB.bulkUpsertEvidence(evidence);
    }

    return {
      outcomes_merged: outcomes.length,
      evidence_merged: evidence.length,
      skipped: 0,
      source_path: absSource,
    };
  } finally {
    sourceDB.close();
  }
}
