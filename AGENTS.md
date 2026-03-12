# pruuf — Agent Integration

Drop this into your AI agent's instructions to integrate pruuf outcome tracking.

## When to Use
- After completing a task or deliverable for a user
- When user celebrates or shows positive sentiment ("Great job!", "Perfect!")
- When a milestone is reached on a project
- When user explicitly asks to log an accomplishment
- During weekly reviews to generate portfolio reports

## Key Commands
```bash
# Quick log an outcome
pruuf quick "<description>" --json -d .pruuf

# Full log with details
pruuf log "<title>" --category deliverable --project "<name>" --client "<name>" --json -d .pruuf

# Log a celebration (user positive sentiment)
pruuf celebrate "<user message>" --accomplished "<what was done>" --project "<name>" --json -d .pruuf

# View summary
pruuf summary --json -d .pruuf

# Query portfolio
pruuf query --category deliverable --project "<name>" --limit 10 --json -d .pruuf

# Generate HTML report
pruuf report --format html -o portfolio.html -d .pruuf

# Generate markdown report
pruuf report --format markdown -d .pruuf
```

## Integration Protocol
1. After completing work → `pruuf quick "<what was accomplished>"`
2. If user celebrates → `pruuf celebrate` with their message
3. Add evidence when available (links, quotes, metrics)
4. Weekly: generate `pruuf report` for portfolio review
5. Use `pruuf summary --json` for dashboard integration

## Categories
- `deliverable` — Completed work product
- `automation` — Automated a process
- `research` — Research or analysis
- `communication` — Successful communication
- `problem-solved` — Fixed issue or bug
- `creative` — Creative work
- `integration` — Connected systems
- `optimization` — Improved performance

## Important
- Always use `-d .pruuf` (or set `PRUUF_DATA_DIR`) for consistent data location
- `--json` flag on every command for programmatic parsing
- Log outcomes as they happen, not retroactively
- Include evidence when possible (links, quotes, metrics)
- Use consistent project and client names across entries
