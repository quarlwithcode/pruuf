import { z } from 'zod';

// Outcome category
export const OutcomeCategorySchema = z.enum([
  'deliverable',    // Completed work product
  'automation',     // Automated a process
  'research',       // Research/analysis completed
  'communication',  // Successful communication
  'problem-solved', // Fixed an issue
  'creative',       // Creative work (design, writing)
  'integration',    // Connected systems
  'optimization',   // Improved performance
  'other',
]);
export type OutcomeCategory = z.infer<typeof OutcomeCategorySchema>;

// Sentiment that triggered the log
export const TriggerTypeSchema = z.enum([
  'celebration',     // User celebrated (🎉, "awesome!", "great job!")
  'explicit-request', // User asked to log it
  'milestone',       // Hit a project milestone
  'completion',      // Task/project completed
  'feedback',        // Positive feedback received
  'auto-detect',     // AI detected significant outcome
]);
export type TriggerType = z.infer<typeof TriggerTypeSchema>;

// Evidence/proof attachment
export const EvidenceSchema = z.object({
  type: z.enum(['screenshot', 'link', 'file', 'quote', 'metric']),
  value: z.string(), // URL, path, or text
  caption: z.string().optional(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

// Single outcome entry
export const OutcomeSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  
  // What was accomplished
  title: z.string(),
  description: z.string(),
  category: OutcomeCategorySchema,
  
  // Context
  project: z.string().optional(),
  client: z.string().optional(),
  sessionId: z.string().optional(),
  
  // Trigger
  trigger: TriggerTypeSchema,
  triggerQuote: z.string().optional(), // The user's words that triggered
  
  // Evidence
  evidence: z.array(EvidenceSchema).default([]),
  
  // Impact metrics
  impact: z.object({
    timeSaved: z.string().optional(),     // e.g., "2 hours"
    moneySaved: z.number().optional(),
    valueCreated: z.number().optional(),
    humanEquivalent: z.string().optional(), // e.g., "3 days of work"
  }).optional(),
  
  // Tags for filtering
  tags: z.array(z.string()).default([]),
  
  // Agent info
  agentId: z.string().optional(),
});
export type Outcome = z.infer<typeof OutcomeSchema>;

// Portfolio (collection of outcomes)
export const PortfolioSchema = z.object({
  agentId: z.string(),
  agentName: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  outcomes: z.array(OutcomeSchema),
  
  // Aggregated stats
  stats: z.object({
    totalOutcomes: z.number(),
    byCategory: z.record(z.number()),
    byProject: z.record(z.number()),
    totalTimeSaved: z.string().optional(),
    totalValueCreated: z.number().optional(),
  }).optional(),
});
export type Portfolio = z.infer<typeof PortfolioSchema>;

// Log outcome request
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

// Portfolio query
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

// Tool response
export interface ToolResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}
