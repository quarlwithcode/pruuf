# Changelog

All notable changes to pruuf will be documented in this file.

## [0.2.1] — 2026-03-09

### Added
- Multi-agent merge system (combine portfolios)
- Global hub for cross-agent outcome aggregation
- Collections for grouping related outcomes

## [0.2.0] — 2026-03-08

### Added
- Shell lifecycle hooks for automatic outcome tracking
- OpenClaw hook adapters for message and session events
- Stdin hook adapter for piped input
- Hook install/uninstall commands

## [0.1.1] — 2026-03-07

### Changed
- Migrated from JSON file storage to SQLite (better-sqlite3)
- Fixed npm bin path

## [0.1.0] — 2026-03-06

### Added
- Initial release: POC
- Outcome CRUD (log, query, update, delete)
- Evidence attachment system
- Impact tracking (time saved, money saved, value created)
- Category and trigger classification
- Portfolio queries with filters
- Markdown and HTML report generation
- Commander.js CLI with --json and -d flags
- MCP server integration
- SKILL.md for agent discovery
