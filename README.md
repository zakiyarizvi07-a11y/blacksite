# BLACKSITE — Cybersecurity Investigation Simulator

BLACKSITE is an interactive, local-first digital forensics and incident response (DFIR) investigation simulator. Investigators analyze synthetic multi-source telemetry, run structured queries, reconstruct chronological timelines, explore data-driven attack graphs, record evidence-backed hypotheses, and submit final incident reports for deterministic evaluation.

## Architecture

- **Frontend (`src/client/`)**: React 19 + TypeScript + Vite SPA featuring a dark charcoal/slate DFIR shell, compact sidebar navigation, contextual inspector drawer, and print-friendly report styling.
- **Backend (`src/server/`)**: Express 5 + TypeScript REST API with Zod schema validation at all boundaries, SQLite persistence via Node's built-in `node:sqlite`, and server-side-only answer keys (`src/server/cases/`).
- **Shared Domain Engine (`src/shared/`)**:
  - `queryEngine.ts`: Tokenizer, recursive-descent AST parser, and evaluator for the BLACKSITE Investigation Query Language (IQL).
  - `timelineBuilder.ts`: Deterministic chronological timeline builder.
  - `graphBuilder.ts`: Data-driven entity relationship graph builder.
  - `reportGenerator.ts`: Markdown incident report exporter.

## Playable Cases

1. **CASE-001 — Operation Nightfall**: External VPN credential compromise via MFA push fatigue, RDP lateral movement, `7z.exe` archive staging, and outbound HTTPS exfiltration (with benign scheduled backup, SSPR, and vuln scanner noise).
2. **CASE-002 — Shadow Payload**: Spear-phishing `.lnk` attachment, encoded PowerShell stager, Defender tamper attempt, scheduled task persistence, and SMB share encryption staging (with benign CI PowerShell and Adobe updater noise).
3. **CASE-003 — Glass Vault**: Insider privilege self-escalation via IAM policy attachment, PostgreSQL table export, personal cloud upload, and anti-forensic history cleanup (with blocked edge SSH brute-force and routine DBA/HR activity).

## Investigation Query Language (IQL)

- **Fields**: `id`, `source`, `event_type`, `severity`, `host`, `user`, `source_ip`, `destination_ip`, `process`, `file`, `sha256`, `result`, `timestamp`, `summary`, `raw_log`, `triage`
- **Operators**: `:`, `=`, `!=`, `>`, `>=`, `<`, `<=`, `~` (contains)
- **Boolean**: `AND`, `OR`, `NOT`, `( )` (`AND` binds tighter than `OR`)
- **Quoting**: Wrap values containing spaces or colons in `"..."` or `'...'`, e.g. `timestamp >= "2026-04-10T08:00:00Z"`

## Commands

```bash
npm install          # Install dependencies
npm run dev          # Start Vite dev server (5173) + API server (3001)
npm run build        # Build frontend & compile server TypeScript
npm start            # Run production server (serves API + built UI on port 3001)
npm run typecheck    # TypeScript check for client, shared, and server
npm test             # Run unit & integration tests (Vitest)
npm run test:e2e     # Run end-to-end browser tests (Playwright)
```
