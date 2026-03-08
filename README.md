# pruuf

AI agent portfolio/outcome tracker — log proof of what AI has accomplished.

## What It Does

**pruuf** creates a portfolio of AI agent accomplishments. When users celebrate, show positive sentiment, or explicitly ask to log outcomes, pruuf records:

- What was accomplished
- Evidence/proof (screenshots, links, quotes)
- Impact metrics (time saved, value created)
- The trigger that prompted the log

Over time, this builds a database showing the outcomes an AI agent has created.

## Tools

| Tool | Description |
|------|-------------|
| `log_outcome` | Full outcome logging with evidence and impact |
| `quick_log` | Fast logging with minimal info |
| `log_celebration` | Log from user celebration/positive sentiment |
| `get_outcome` | Get specific outcome by ID |
| `query_portfolio` | Filter outcomes by category, project, date |
| `get_portfolio` | Get full portfolio |
| `get_summary` | Get stats (by category, project, totals) |
| `add_evidence` | Add proof to existing outcome |
| `update_outcome` | Update outcome details |
| `delete_outcome` | Remove outcome |
| `list_categories` | List outcome categories |
| `generate_report` | Generate portfolio report (HTML/Markdown) |

## Categories

- `deliverable` — Completed work product
- `automation` — Automated a process
- `research` — Research/analysis completed
- `communication` — Successful communication
- `problem-solved` — Fixed an issue
- `creative` — Creative work (design, writing)
- `integration` — Connected systems
- `optimization` — Improved performance
- `other` — Uncategorized

## Triggers

- `celebration` — User celebrated (🎉, "great job!")
- `explicit-request` — User asked to log it
- `milestone` — Hit a project milestone
- `completion` — Task/project completed
- `feedback` — Positive feedback received
- `auto-detect` — AI detected significant outcome

## Evidence Types

- `screenshot` — Image proof
- `link` — URL to result
- `file` — File path
- `quote` — Text quote
- `metric` — Numeric measurement

## Environment Variables

- `PRUUF_DATA_DIR` — Where to store portfolio (default: `./data`)
- `PRUUF_AGENT_ID` — Agent identifier (default: `default-agent`)

## Usage

```bash
npm install && npm run build
PRUUF_AGENT_ID=my-agent node dist/index.js
```

## License

MIT — CubiCrew 2026
