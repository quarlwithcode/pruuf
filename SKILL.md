# pruuf — AI Portfolio Tracker

Track AI agent accomplishments and build a portfolio of outcomes with proof.

## When To Use

Log outcomes when:
- 🎉 User celebrates ("Great job!", "Perfect!", emojis)
- ✅ Task/project completed successfully
- 📊 Measurable results achieved
- 💡 User explicitly asks to log it
- 🏆 Milestone reached

## Quick Start

### Via MCP Tools
```typescript
// Quick log
quick_log({ title: "Built 5 MCPs for client" })

// Full log with details
log_outcome({
  title: "Website launched for Acme Corp",
  description: "Built 5-page responsive site with CMS",
  category: "deliverable",
  project: "acme-corp",
  client: "Acme Corp",
  trigger: "completion",
  evidence: [
    { type: "link", value: "https://acme-corp.com" }
  ],
  impact: {
    timeSaved: "40 hours",
    valueCreated: 5000
  }
})

// Log celebration
log_celebration({
  userMessage: "🎉 This is exactly what I needed!",
  whatWasAccomplished: "Generated proposal that closed the deal",
  project: "sales"
})
```

### Via CLI
```bash
# Quick log
npx pruuf quick "Built 5 MCPs for client"

# Full log
npx pruuf log "Website launched" --category deliverable --project acme-corp

# View summary
npx pruuf summary

# Generate report
npx pruuf report --format html -o portfolio.html
```

## Categories

| Category | Use When |
|----------|----------|
| `deliverable` | Completed work product (website, document, design) |
| `automation` | Automated a process or workflow |
| `research` | Research or analysis completed |
| `communication` | Successful communication (email, message, call) |
| `problem-solved` | Fixed a bug, resolved an issue |
| `creative` | Creative work (writing, design, content) |
| `integration` | Connected systems, set up tools |
| `optimization` | Improved performance, efficiency |
| `other` | Doesn't fit other categories |

## Triggers

| Trigger | When To Use |
|---------|-------------|
| `celebration` | User showed positive sentiment |
| `explicit-request` | User asked to log it |
| `milestone` | Hit a project milestone |
| `completion` | Task/project finished |
| `feedback` | Received positive feedback |
| `auto-detect` | AI detected significant outcome |

## Evidence Types

```typescript
// Link to result
{ type: "link", value: "https://example.com", caption: "Live site" }

// Screenshot
{ type: "screenshot", value: "/path/to/image.png" }

// Quote from user
{ type: "quote", value: "This saved me hours!" }

// Metric
{ type: "metric", value: "25% conversion rate increase" }

// File
{ type: "file", value: "/path/to/deliverable.pdf" }
```

## Impact Tracking

```typescript
impact: {
  timeSaved: "4 hours",           // Human time saved
  moneySaved: 500,                // Dollars saved
  valueCreated: 2500,             // Revenue/value generated
  humanEquivalent: "2 days work"  // What it would take a human
}
```

## Querying Portfolio

```typescript
// Recent outcomes
query_portfolio({ limit: 10 })

// By category
query_portfolio({ category: "deliverable" })

// By project
query_portfolio({ project: "acme-corp" })

// Date range
query_portfolio({
  startDate: "2026-01-01",
  endDate: "2026-03-01"
})

// Combined filters
query_portfolio({
  category: "deliverable",
  project: "acme-corp",
  limit: 5
})
```

## Reports

```typescript
// Markdown report
const report = await generate_report({ format: "markdown" });

// HTML report (styled)
const htmlReport = await generate_report({ format: "html" });

// With date range
const q1Report = await generate_report({
  format: "html",
  startDate: "2026-01-01",
  endDate: "2026-03-31"
});
```

## Example Workflow

```typescript
// 1. User says "🎉 Perfect! This proposal is exactly what I needed!"

// 2. Log the celebration
await log_celebration({
  userMessage: "🎉 Perfect! This proposal is exactly what I needed!",
  whatWasAccomplished: "Generated Hair Du Jour branding proposal",
  project: "hair-du-jour",
  client: "Ann Turner"
});

// 3. Add evidence
await add_evidence({
  outcomeId: "abc123",
  type: "link",
  value: "https://example.com/proposal.html",
  caption: "Final proposal"
});

// 4. Update impact
await update_outcome({
  id: "abc123",
  impact: {
    valueCreated: 2800,
    humanEquivalent: "8 hours of proposal writing"
  }
});

// 5. Generate report for weekly review
const report = await generate_report({ format: "markdown" });
```

## Environment Variables

- `PRUUF_DATA_DIR` — Where to store portfolio data
- `PRUUF_AGENT_ID` — Agent identifier (for multi-agent setups)

## Data Storage

Portfolio stored in SQLite (better-sqlite3, WAL mode) at `$PRUUF_DATA_DIR/pruuf.db`

```
.pruuf/
└── pruuf.db  # SQLite database with all outcomes, evidence, and impact data
```

## Tips

- Log outcomes as they happen, not retroactively
- Include evidence when possible (links, quotes)
- Track impact metrics for ROI reporting
- Use consistent project names
- Generate weekly reports for review
