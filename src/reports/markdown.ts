import { PortfolioSummary, OutcomeWithEvidence } from '../core/types.js';

export function generateMarkdownReport(stats: PortfolioSummary, outcomes: OutcomeWithEvidence[]): string {
  return `# Portfolio Report

**Total Outcomes:** ${stats.totalOutcomes}
**Period:** ${outcomes.length > 0 ? outcomes[outcomes.length - 1].created_at.split('T')[0] : 'N/A'} to ${outcomes.length > 0 ? outcomes[0].created_at.split('T')[0] : 'N/A'}

## By Category

${Object.entries(stats.byCategory).map(([cat, count]) => `- **${cat}:** ${count}`).join('\n')}

## By Project

${Object.entries(stats.byProject).map(([proj, count]) => `- **${proj}:** ${count}`).join('\n')}

---

## Recent Outcomes

${outcomes.slice(0, 20).map(o => `
### ${o.title}
**${o.category}** | ${o.created_at.split('T')[0]}${o.project ? ` | ${o.project}` : ''}

${o.description}

${o.evidence.length > 0 ? `**Evidence:** ${o.evidence.map(e => e.type).join(', ')}` : ''}
${o.impact_time_saved || o.impact_money_saved || o.impact_value_created ? `**Impact:** ${[o.impact_time_saved, o.impact_money_saved ? `$${o.impact_money_saved}` : null, o.impact_value_created ? `$${o.impact_value_created} value` : null].filter(Boolean).join(', ')}` : ''}
`).join('\n---\n')}
`;
}
