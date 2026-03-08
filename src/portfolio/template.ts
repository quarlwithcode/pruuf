/**
 * Dashboard HTML template for the REST API root route
 */

export function getDashboardHTML(port: number): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pruuf Dashboard</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #0a0a0a; color: #e0e0e0; min-height: 100vh; }
    .container { max-width: 1100px; margin: 0 auto; padding: 40px 20px; }
    h1 { font-size: 2rem; margin-bottom: 8px; color: #fff; }
    .subtitle { color: #888; margin-bottom: 32px; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 40px; }
    .stat-card { background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 12px; padding: 24px; }
    .stat-value { font-size: 2.5rem; font-weight: 700; color: #4da6ff; }
    .stat-label { color: #888; font-size: 0.875rem; margin-top: 4px; }
    .outcomes { display: flex; flex-direction: column; gap: 12px; }
    .outcome-card { background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 12px; padding: 20px; }
    .outcome-title { font-weight: 600; color: #fff; margin-bottom: 8px; }
    .outcome-meta { font-size: 0.8rem; color: #888; display: flex; gap: 12px; }
    .badge { background: #2a2a2a; padding: 2px 8px; border-radius: 4px; font-size: 0.75rem; }
    .loading { color: #666; text-align: center; padding: 40px; }
    a { color: #4da6ff; text-decoration: none; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Pruuf</h1>
    <p class="subtitle">AI Agent Portfolio & Outcome Tracker</p>

    <div class="stats" id="stats">
      <div class="stat-card"><div class="stat-value" id="total">-</div><div class="stat-label">Total Outcomes</div></div>
      <div class="stat-card"><div class="stat-value" id="projects">-</div><div class="stat-label">Projects</div></div>
      <div class="stat-card"><div class="stat-value" id="categories">-</div><div class="stat-label">Categories</div></div>
    </div>

    <h2 style="margin-bottom: 16px;">Recent Outcomes</h2>
    <div class="outcomes" id="outcomes">
      <div class="loading">Loading...</div>
    </div>
  </div>

  <script>
    async function load() {
      try {
        const [statsRes, outcomesRes] = await Promise.all([
          fetch('/api/stats'),
          fetch('/api/outcomes?limit=20')
        ]);
        const stats = await statsRes.json();
        const outcomes = await outcomesRes.json();

        document.getElementById('total').textContent = stats.totalOutcomes || 0;
        document.getElementById('projects').textContent = Object.keys(stats.byProject || {}).length;
        document.getElementById('categories').textContent = Object.keys(stats.byCategory || {}).length;

        const el = document.getElementById('outcomes');
        if (outcomes.length === 0) {
          el.innerHTML = '<div class="loading">No outcomes yet. Start logging!</div>';
          return;
        }
        el.innerHTML = outcomes.map(o => \`
          <div class="outcome-card">
            <div class="outcome-title">\${o.title}</div>
            <div class="outcome-meta">
              <span class="badge">\${o.category}</span>
              \${o.project ? '<span>' + o.project + '</span>' : ''}
              <span>\${o.created_at?.split('T')[0] || ''}</span>
            </div>
          </div>
        \`).join('');
      } catch (e) {
        document.getElementById('outcomes').innerHTML = '<div class="loading">Error loading data</div>';
      }
    }
    load();
  </script>
</body>
</html>`;
}
