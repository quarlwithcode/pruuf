import {
  Outcome,
  Portfolio,
  LogOutcomeRequest,
  PortfolioQuery,
  Evidence,
  ToolResponse,
} from './types.js';
import { PortfolioStorage } from './storage.js';

// Storage instance (initialized in index.ts)
let storage: PortfolioStorage;

export function initStorage(dataDir: string, agentId: string): PortfolioStorage {
  storage = new PortfolioStorage(dataDir, agentId);
  return storage;
}

// Log a new outcome/achievement
export async function log_outcome(
  request: LogOutcomeRequest
): Promise<ToolResponse<Outcome>> {
  try {
    await storage.init();
    
    const outcome = await storage.addOutcome({
      title: request.title,
      description: request.description,
      category: request.category,
      project: request.project,
      client: request.client,
      trigger: request.trigger,
      triggerQuote: request.triggerQuote,
      evidence: request.evidence || [],
      impact: request.impact,
      tags: request.tags || [],
    });

    return { success: true, data: outcome };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Quick log with minimal info
export async function quick_log(input: {
  title: string;
  category?: string;
  project?: string;
  trigger?: string;
}): Promise<ToolResponse<Outcome>> {
  return log_outcome({
    title: input.title,
    description: input.title, // Use title as description
    category: (input.category as any) || 'other',
    project: input.project,
    trigger: (input.trigger as any) || 'explicit-request',
  });
}

// Log from user celebration/positive sentiment
export async function log_celebration(input: {
  userMessage: string;
  whatWasAccomplished: string;
  project?: string;
  client?: string;
}): Promise<ToolResponse<Outcome>> {
  return log_outcome({
    title: input.whatWasAccomplished,
    description: input.whatWasAccomplished,
    category: 'deliverable',
    project: input.project,
    client: input.client,
    trigger: 'celebration',
    triggerQuote: input.userMessage,
  });
}

// Get outcome by ID
export async function get_outcome(id: string): Promise<ToolResponse<Outcome>> {
  try {
    await storage.init();
    const outcome = await storage.getOutcome(id);
    
    if (!outcome) {
      return { success: false, error: `Outcome not found: ${id}` };
    }
    
    return { success: true, data: outcome };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Query portfolio
export async function query_portfolio(
  query: PortfolioQuery
): Promise<ToolResponse<Outcome[]>> {
  try {
    await storage.init();
    const outcomes = await storage.queryOutcomes(query);
    return { success: true, data: outcomes };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Get full portfolio
export async function get_portfolio(): Promise<ToolResponse<Portfolio>> {
  try {
    await storage.init();
    const portfolio = await storage.getPortfolio();
    return { success: true, data: portfolio };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Get portfolio summary/stats
export async function get_summary(): Promise<ToolResponse<Portfolio['stats']>> {
  try {
    await storage.init();
    const summary = await storage.getSummary();
    return { success: true, data: summary };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Add evidence to existing outcome
export async function add_evidence(input: {
  outcomeId: string;
  type: 'screenshot' | 'link' | 'file' | 'quote' | 'metric';
  value: string;
  caption?: string;
}): Promise<ToolResponse<Outcome>> {
  try {
    await storage.init();
    
    const evidence: Evidence = {
      type: input.type,
      value: input.value,
      caption: input.caption,
    };
    
    const outcome = await storage.addEvidence(input.outcomeId, evidence);
    
    if (!outcome) {
      return { success: false, error: `Outcome not found: ${input.outcomeId}` };
    }
    
    return { success: true, data: outcome };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Update outcome
export async function update_outcome(input: {
  id: string;
  title?: string;
  description?: string;
  impact?: Outcome['impact'];
  tags?: string[];
}): Promise<ToolResponse<Outcome>> {
  try {
    await storage.init();
    
    const outcome = await storage.updateOutcome(input.id, {
      ...(input.title && { title: input.title }),
      ...(input.description && { description: input.description }),
      ...(input.impact && { impact: input.impact }),
      ...(input.tags && { tags: input.tags }),
    });
    
    if (!outcome) {
      return { success: false, error: `Outcome not found: ${input.id}` };
    }
    
    return { success: true, data: outcome };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Delete outcome
export async function delete_outcome(id: string): Promise<ToolResponse<void>> {
  try {
    await storage.init();
    const deleted = await storage.deleteOutcome(id);
    
    if (!deleted) {
      return { success: false, error: `Outcome not found: ${id}` };
    }
    
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// List categories
export async function list_categories(): Promise<ToolResponse<string[]>> {
  return {
    success: true,
    data: [
      'deliverable',
      'automation',
      'research',
      'communication',
      'problem-solved',
      'creative',
      'integration',
      'optimization',
      'other',
    ],
  };
}

// Generate portfolio report
export async function generate_report(input: {
  format: 'markdown' | 'html';
  startDate?: string;
  endDate?: string;
}): Promise<ToolResponse<string>> {
  try {
    await storage.init();
    
    const query: PortfolioQuery = {
      startDate: input.startDate,
      endDate: input.endDate,
      limit: 100,
    };
    
    const outcomes = await storage.queryOutcomes(query);
    const portfolio = await storage.getPortfolio();
    
    if (input.format === 'markdown') {
      const report = generateMarkdownReport(portfolio, outcomes);
      return { success: true, data: report };
    } else {
      const report = generateHTMLReport(portfolio, outcomes);
      return { success: true, data: report };
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// Helper: Generate markdown report
function generateMarkdownReport(portfolio: Portfolio, outcomes: Outcome[]): string {
  const stats = portfolio.stats || { totalOutcomes: 0, byCategory: {}, byProject: {} };
  
  return `# ${portfolio.agentName || portfolio.agentId} — Portfolio

**Total Outcomes:** ${stats.totalOutcomes}
**Period:** ${outcomes.length > 0 ? outcomes[outcomes.length - 1].timestamp.split('T')[0] : 'N/A'} to ${outcomes.length > 0 ? outcomes[0].timestamp.split('T')[0] : 'N/A'}

## By Category

${Object.entries(stats.byCategory).map(([cat, count]) => `- **${cat}:** ${count}`).join('\n')}

## By Project

${Object.entries(stats.byProject).map(([proj, count]) => `- **${proj}:** ${count}`).join('\n')}

---

## Recent Outcomes

${outcomes.slice(0, 20).map(o => `
### ${o.title}
**${o.category}** | ${o.timestamp.split('T')[0]}${o.project ? ` | ${o.project}` : ''}

${o.description}

${o.evidence.length > 0 ? `**Evidence:** ${o.evidence.map(e => e.type).join(', ')}` : ''}
${o.impact ? `**Impact:** ${JSON.stringify(o.impact)}` : ''}
`).join('\n---\n')}
`;
}

// Helper: Generate HTML report
function generateHTMLReport(portfolio: Portfolio, outcomes: Outcome[]): string {
  const stats = portfolio.stats || { totalOutcomes: 0, byCategory: {}, byProject: {} };
  
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${portfolio.agentName || portfolio.agentId} Portfolio</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 900px; margin: 0 auto; padding: 40px; }
    h1 { border-bottom: 2px solid #333; padding-bottom: 16px; }
    .stats { display: flex; gap: 40px; margin: 24px 0; }
    .stat { text-align: center; }
    .stat-value { font-size: 48px; font-weight: 700; color: #0066cc; }
    .stat-label { font-size: 14px; color: #666; }
    .outcome { border: 1px solid #eee; padding: 20px; margin: 16px 0; border-radius: 8px; }
    .outcome h3 { margin: 0 0 8px; }
    .outcome-meta { font-size: 14px; color: #666; margin-bottom: 12px; }
    .category { background: #f0f0f0; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
  </style>
</head>
<body>
  <h1>${portfolio.agentName || portfolio.agentId} Portfolio</h1>
  
  <div class="stats">
    <div class="stat">
      <div class="stat-value">${stats.totalOutcomes}</div>
      <div class="stat-label">Total Outcomes</div>
    </div>
    <div class="stat">
      <div class="stat-value">${Object.keys(stats.byProject).length}</div>
      <div class="stat-label">Projects</div>
    </div>
  </div>
  
  <h2>Recent Outcomes</h2>
  
  ${outcomes.slice(0, 20).map(o => `
    <div class="outcome">
      <h3>${o.title}</h3>
      <div class="outcome-meta">
        <span class="category">${o.category}</span>
        ${o.project ? `<span> · ${o.project}</span>` : ''}
        <span> · ${o.timestamp.split('T')[0]}</span>
      </div>
      <p>${o.description}</p>
    </div>
  `).join('')}
</body>
</html>`;
}
