import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { getCaseBundle, getPublicCaseDetail, listCaseSummaries } from './cases/index.js';
import { InvestigationStore } from './db.js';
import { scoreInvestigation } from './scoring.js';
import {
  EvidenceFilterQuerySchema,
  ImportedEvidenceRecordSchema,
  InvestigationUpdateSchema,
} from '../shared/schemas.js';
import { runInvestigationQuery } from '../shared/queryEngine.js';
import { buildTimelineFromEvidence } from '../shared/timelineBuilder.js';
import { buildAttackGraph } from '../shared/graphBuilder.js';
import { generateReportMarkdown } from '../shared/reportGenerator.js';
import type { EvidenceRecord, SeverityLevel } from '../shared/types.js';

const SEVERITY_ORDER: Record<SeverityLevel, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

function getCaseEvidence(store: InvestigationStore, caseId: string): EvidenceRecord[] {
  const bundle = getCaseBundle(caseId);
  if (!bundle) return [];
  const imported = store.getImportedEvidence(caseId);
  return [...bundle.evidence, ...imported];
}

export function createApp(dbPath: string, staticDir?: string) {
  const app = express();
  const store = new InvestigationStore(dbPath);

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'blacksite-api' });
  });

  app.get('/api/cases', (_req: Request, res: Response) => {
    res.json({ cases: listCaseSummaries() });
  });

  app.get('/api/cases/:caseId', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const detail = getPublicCaseDetail(caseId);
    if (!detail) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }
    const imported = store.getImportedEvidence(caseId);
    res.json({
      ...detail,
      evidenceCount: detail.evidenceCount + imported.length,
      timelineCount: detail.timelineCount + imported.length,
    });
  });

  app.get('/api/cases/:caseId/evidence', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    const parsedParams = EvidenceFilterQuerySchema.safeParse(req.query);
    if (!parsedParams.success) {
      res.status(400).json({
        error: 'Invalid query parameters.',
        details: parsedParams.error.flatten(),
      });
      return;
    }

    const {
      q,
      search,
      source,
      severity,
      host,
      eventType,
      sortBy = 'timestamp',
      sortDir = 'asc',
      page = 1,
      pageSize = 50,
    } = parsedParams.data;

    const start = performance.now();
    let records = getCaseEvidence(store, caseId);

    // 1. Investigation Query Language
    if (q && q.trim().length > 0) {
      const qRes = runInvestigationQuery(q.trim(), records);
      if (!qRes.ok) {
        res.status(400).json({
          total: 0,
          page,
          pageSize,
          records: [],
          executionMs: Number((performance.now() - start).toFixed(2)),
          queryError: qRes.error,
        });
        return;
      }
      records = qRes.matches;
    }

    // 2. Facet filters
    if (source) {
      records = records.filter((r) => r.source === source);
    }
    if (severity) {
      records = records.filter((r) => r.severity === severity);
    }
    if (host) {
      const hLower = host.toLowerCase();
      records = records.filter((r) => r.host.toLowerCase().includes(hLower));
    }
    if (eventType) {
      const eLower = eventType.toLowerCase();
      records = records.filter((r) => r.eventType.toLowerCase().includes(eLower));
    }
    if (search && search.trim().length > 0) {
      const s = search.trim().toLowerCase();
      records = records.filter((r) =>
        [
          r.id,
          r.source,
          r.eventType,
          r.host,
          r.user,
          r.sourceIp,
          r.destinationIp,
          r.processName,
          r.filePath,
          r.sha256,
          r.summary,
          r.rawLog,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(s)
      );
    }

    // 3. Deterministic sorting
    records = [...records].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'timestamp':
          cmp = Date.parse(a.timestamp) - Date.parse(b.timestamp);
          break;
        case 'severity':
          cmp = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
          break;
        case 'source':
          cmp = a.source.localeCompare(b.source);
          break;
        case 'host':
          cmp = a.host.localeCompare(b.host);
          break;
        case 'eventType':
          cmp = a.eventType.localeCompare(b.eventType);
          break;
      }
      if (cmp === 0) cmp = a.id.localeCompare(b.id);
      return sortDir === 'desc' ? -cmp : cmp;
    });

    const total = records.length;
    const offset = (page - 1) * pageSize;
    const paged = records.slice(offset, offset + pageSize);

    res.json({
      total,
      page,
      pageSize,
      records: paged,
      executionMs: Number((performance.now() - start).toFixed(2)),
    });
  });

  app.get('/api/cases/:caseId/evidence/:evidenceId', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const evidenceId = String(req.params.evidenceId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    const all = getCaseEvidence(store, caseId);
    const record = all.find((r) => r.id === evidenceId);
    if (!record) {
      res.status(404).json({ error: `Evidence "${evidenceId}" not found.` });
      return;
    }

    const related = all.filter(
      (r) => r.id !== record.id && (record.relatedIds.includes(r.id) || r.relatedIds.includes(record.id))
    );

    res.json({ record, related });
  });

  app.post('/api/cases/:caseId/evidence/import', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    const body = req.body as { format?: string; records?: unknown[] };
    if (!body || body.format !== 'json' || !Array.isArray(body.records)) {
      res.status(400).json({
        error: 'Unsupported import payload. Provide { "format": "json", "records": [...] }.',
      });
      return;
    }

    if (body.records.length > 200) {
      res.status(400).json({ error: 'Import limit exceeded (maximum 200 records per batch).' });
      return;
    }

    const validated: EvidenceRecord[] = [];
    for (let i = 0; i < body.records.length; i++) {
      const parsed = ImportedEvidenceRecordSchema.safeParse(body.records[i]);
      if (!parsed.success) {
        res.status(400).json({
          error: `Invalid evidence record at index ${i}.`,
          details: parsed.error.flatten(),
        });
        return;
      }
      validated.push({
        ...parsed.data,
        caseId,
        metadata: { imported: true },
        relatedIds: [],
        triageLevel: parsed.data.severity === 'high' || parsed.data.severity === 'critical' ? 'alert' : 'routine',
      });
    }

    const count = store.addImportedEvidence(caseId, validated);
    res.status(201).json({ imported: count });
  });

  app.get('/api/cases/:caseId/timeline', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    const records = getCaseEvidence(store, caseId);
    const events = buildTimelineFromEvidence(records);
    res.json({ events });
  });

  app.get('/api/cases/:caseId/graph', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    const records = getCaseEvidence(store, caseId);
    const graph = buildAttackGraph(records);
    res.json(graph);
  });

  app.get('/api/cases/:caseId/investigation', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }
    res.json(store.getInvestigation(caseId));
  });

  app.put('/api/cases/:caseId/investigation', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    const parsed = InvestigationUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid investigation update payload.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const current = store.getInvestigation(caseId);
    const next = {
      ...current,
      ...parsed.data,
      caseId,
      status:
        current.status === 'submitted'
          ? 'submitted'
          : parsed.data.status ?? (current.status === 'not_started' ? 'in_progress' : current.status),
    };
    const saved = store.saveInvestigation(next);
    res.json(saved);
  });

  app.post('/api/cases/:caseId/reset', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }
    res.json(store.resetInvestigation(caseId));
  });

  app.post('/api/cases/:caseId/submit', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    // Allow optional final state update in submit payload
    if (req.body && Object.keys(req.body).length > 0) {
      const parsed = InvestigationUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid submission payload.',
          details: parsed.error.flatten(),
        });
        return;
      }
      const current = store.getInvestigation(caseId);
      store.saveInvestigation({
        ...current,
        ...parsed.data,
        caseId,
      });
    }

    const latest = store.getInvestigation(caseId);
    const score = scoreInvestigation(bundle, latest);
    const saved = store.saveScore(caseId, score);

    res.json({
      score,
      investigation: saved,
    });
  });

  app.get('/api/cases/:caseId/review', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const bundle = getCaseBundle(caseId);
    if (!bundle) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }

    const current = store.getInvestigation(caseId);
    if (current.status !== 'submitted') {
      res.status(403).json({
        error: 'Case review is locked until you submit your final investigation report.',
      });
      return;
    }

    res.json(bundle.review);
  });

  app.get('/api/cases/:caseId/export/markdown', (req: Request, res: Response) => {
    const caseId = String(req.params.caseId);
    const detail = getPublicCaseDetail(caseId);
    if (!detail) {
      res.status(404).json({ error: `Case "${caseId}" not found.` });
      return;
    }
    const investigation = store.getInvestigation(caseId);
    const evidence = getCaseEvidence(store, caseId);
    const evMap = new Map(evidence.map((e) => [e.id, e]));
    const md = generateReportMarkdown(detail, investigation, evMap);

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${caseId}-incident-report.md"`);
    res.send(md);
  });

  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  return { app, store };
}
