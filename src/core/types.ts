import { z } from 'zod';
import path from 'path';
import os from 'os';

// ─── Outcome Category ──────────────────────────────────────

export const OutcomeCategorySchema = z.enum([
  'deliverable',
  'automation',
  'research',
  'communication',
  'problem-solved',
  'creative',
  'integration',
  'optimization',
  'other',
]);
export type OutcomeCategory = z.infer<typeof OutcomeCategorySchema>;

export const OUTCOME_CATEGORIES: OutcomeCategory[] = [
  'deliverable', 'automation', 'research', 'communication',
  'problem-solved', 'creative', 'integration', 'optimization', 'other',
];

// ─── Trigger Type ──────────────────────────────────────────

export const TriggerTypeSchema = z.enum([
  'celebration',
  'explicit-request',
  'milestone',
  'completion',
  'feedback',
  'auto-detect',
]);
export type TriggerType = z.infer<typeof TriggerTypeSchema>;

// ─── Evidence ──────────────────────────────────────────────

export const EvidenceTypeSchema = z.enum(['screenshot', 'link', 'file', 'quote', 'metric']);
export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;

export const EvidenceSchema = z.object({
  type: EvidenceTypeSchema,
  value: z.string(),
  caption: z.string().optional(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

// ─── Outcome (DB row representation) ──────────────────────

export interface Outcome {
  id: string;
  title: string;
  description: string;
  category: OutcomeCategory;
  project: string | null;
  client: string | null;
  session_id: string | null;
  trigger: TriggerType;
  trigger_quote: string | null;
  impact_time_saved: string | null;
  impact_money_saved: number | null;
  impact_value_created: number | null;
  impact_human_equivalent: string | null;
  tags: string[];
  agent_id: string | null;
  source: string;
  clawck_entry_id: string | null;
  status: string;
  spec_version: string;
  created_at: string;
  updated_at: string;
}

// ─── Evidence Row ──────────────────────────────────────────

export interface EvidenceRow {
  id: string;
  outcome_id: string;
  type: EvidenceType;
  value: string;
  caption: string | null;
  file_hash: string | null;
  created_at: string;
}

// ─── Asset Row ─────────────────────────────────────────────

export interface AssetRow {
  id: string;
  outcome_id: string | null;
  evidence_id: string | null;
  filename: string;
  mime_type: string | null;
  size_bytes: number | null;
  storage_path: string;
  created_at: string;
}

// ─── Agent Row ─────────────────────────────────────────────

export interface AgentRow {
  agent_id: string;
  display_name: string | null;
  description: string | null;
  avatar_url: string | null;
  portfolio_slug: string | null;
  portfolio_config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// ─── Sync State ────────────────────────────────────────────

export interface SyncState {
  source_name: string;
  last_sync_at: string;
  last_status: 'success' | 'error';
  last_error?: string;
  entries_synced: number;
}

// ─── Stored Report ─────────────────────────────────────────

export interface StoredReport {
  id: string;
  name: string;
  period: string;
  period_start: string;
  period_end: string;
  format: 'markdown' | 'html';
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

// ─── Global Hub Types ──────────────────────────────────

export interface GlobalProject {
  path: string;
  name: string;
  added_at: string;
  last_synced_at: string | null;
}

export interface Collection {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface CollectionItem {
  id: string;
  collection_id: string;
  outcome_id: string;
  source_path: string;
  added_at: string;
}

export interface MergeResult {
  outcomes_merged: number;
  evidence_merged: number;
  skipped: number;
  source_path: string;
}

export type GlobalSyncMode = 'dual-write' | 'manual' | 'on-stop';

export interface GlobalConfig {
  enabled: boolean;
  auto_register: boolean;
  global_dir: string;
  sync_mode: GlobalSyncMode;
}

// ─── Configuration ─────────────────────────────────────────

export interface RemoteSource {
  name: string;
  url: string;
  api_key?: string;
}

export type WebhookEvent = 'outcome_logged' | 'evidence_added' | 'portfolio_updated';

export interface WebhookConfig {
  url: string;
  events: WebhookEvent[];
  headers?: Record<string, string>;
}

export interface PortfolioConfig {
  theme: 'dark' | 'light';
  site_title: string;
  public_categories: OutcomeCategory[];
}

export interface PruufConfig {
  port: number;
  data_dir: string;
  default_agent: string;
  default_project: string;
  default_client: string;
  clawck_url: string;
  remote_sources: RemoteSource[];
  sync_interval: number;
  webhooks: WebhookConfig[];
  portfolio: PortfolioConfig;
  global: GlobalConfig;
}

export const DEFAULT_CONFIG: PruufConfig = {
  port: 3457,
  data_dir: '.pruuf',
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
  global: {
    enabled: true,
    auto_register: true,
    global_dir: path.join(os.homedir(), '.pruuf'),
    sync_mode: 'dual-write',
  },
};

export const SPEC_VERSION = '0.1.0';
export const APP_VERSION = '0.2.1';

// ─── Legacy Compat Types (for MCP/API responses) ──────────

export interface OutcomeWithEvidence extends Outcome {
  evidence: EvidenceRow[];
}

export interface PortfolioSummary {
  totalOutcomes: number;
  byCategory: Record<string, number>;
  byProject: Record<string, number>;
}

// ─── Request Schemas (Zod) ─────────────────────────────────

export const LogOutcomeRequestSchema = z.object({
  title: z.string(),
  description: z.string(),
  category: OutcomeCategorySchema,
  project: z.string().optional(),
  client: z.string().optional(),
  trigger: TriggerTypeSchema.default('explicit-request'),
  triggerQuote: z.string().optional(),
  evidence: z.array(EvidenceSchema).optional(),
  impact: z.object({
    timeSaved: z.string().optional(),
    moneySaved: z.number().optional(),
    valueCreated: z.number().optional(),
    humanEquivalent: z.string().optional(),
  }).optional(),
  tags: z.array(z.string()).optional(),
});
export type LogOutcomeRequest = z.infer<typeof LogOutcomeRequestSchema>;

export const PortfolioQuerySchema = z.object({
  category: OutcomeCategorySchema.optional(),
  project: z.string().optional(),
  client: z.string().optional(),
  tag: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  limit: z.number().default(50),
});
export type PortfolioQuery = z.infer<typeof PortfolioQuerySchema>;

// ─── Tool Response ─────────────────────────────────────────

export interface ToolResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}
