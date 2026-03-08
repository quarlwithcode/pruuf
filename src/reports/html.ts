import { PortfolioSummary, OutcomeWithEvidence } from '../core/types.js';

export function generateHTMLReport(stats: PortfolioSummary, outcomes: OutcomeWithEvidence[]): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Portfolio Report</title>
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
  <h1>Portfolio Report</h1>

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
      <h3>${escapeHtml(o.title)}</h3>
      <div class="outcome-meta">
        <span class="category">${escapeHtml(o.category)}</span>
        ${o.project ? `<span> · ${escapeHtml(o.project)}</span>` : ''}
        <span> · ${o.created_at.split('T')[0]}</span>
      </div>
      <p>${escapeHtml(o.description)}</p>
    </div>
  `).join('')}
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
