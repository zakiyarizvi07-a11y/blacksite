import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { EvidenceRecord, InvestigationState, ScoreResult } from '../shared/types.js';

export function createDefaultInvestigation(caseId: string): InvestigationState {
  return {
    caseId,
    status: 'not_started',
    annotations: {},
    hypotheses: [],
    timelinePins: [],
    identifiedAssetIds: [],
    identifiedUserIds: [],
    reportDraft: {
      executiveSummary: '',
      incidentClassification: '',
      impactAssessment: '',
      confidenceLevel: 'medium',
      affectedAssets: [],
      affectedIdentities: [],
      timelineSummary: '',
      findings: [],
      unresolvedQuestions: [],
      containmentSteps: [],
    },
    updatedAt: new Date().toISOString(),
  };
}

export class InvestigationStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS investigations (
        case_id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'not_started',
        state_json TEXT NOT NULL,
        last_score_json TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS imported_evidence (
        id TEXT NOT NULL,
        case_id TEXT NOT NULL,
        record_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (case_id, id)
      );
    `);
  }

  getInvestigation(caseId: string): InvestigationState {
    const stmt = this.db.prepare(
      'SELECT state_json, last_score_json FROM investigations WHERE case_id = ?'
    );
    const row = stmt.get(caseId) as { state_json: string; last_score_json: string | null } | undefined;
    if (!row) {
      return createDefaultInvestigation(caseId);
    }
    const parsed = JSON.parse(row.state_json) as InvestigationState;
    if (row.last_score_json) {
      parsed.lastScoreResult = JSON.parse(row.last_score_json) as ScoreResult;
    }
    return parsed;
  }

  saveInvestigation(state: InvestigationState): InvestigationState {
    const updated: InvestigationState = {
      ...state,
      updatedAt: new Date().toISOString(),
    };
    const scoreJson = updated.lastScoreResult ? JSON.stringify(updated.lastScoreResult) : null;
    const stateToStore = { ...updated };
    delete stateToStore.lastScoreResult;

    const stmt = this.db.prepare(`
      INSERT INTO investigations (case_id, status, state_json, last_score_json, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(case_id) DO UPDATE SET
        status = excluded.status,
        state_json = excluded.state_json,
        last_score_json = COALESCE(excluded.last_score_json, investigations.last_score_json),
        updated_at = excluded.updated_at
    `);
    stmt.run(
      updated.caseId,
      updated.status,
      JSON.stringify(stateToStore),
      scoreJson,
      updated.updatedAt
    );
    return updated;
  }

  saveScore(caseId: string, score: ScoreResult): InvestigationState {
    const current = this.getInvestigation(caseId);
    current.status = 'submitted';
    current.lastScoreResult = score;
    return this.saveInvestigation(current);
  }

  resetInvestigation(caseId: string): InvestigationState {
    const stmt = this.db.prepare('DELETE FROM investigations WHERE case_id = ?');
    stmt.run(caseId);
    return createDefaultInvestigation(caseId);
  }

  getImportedEvidence(caseId: string): EvidenceRecord[] {
    const stmt = this.db.prepare(
      'SELECT record_json FROM imported_evidence WHERE case_id = ? ORDER BY created_at ASC'
    );
    const rows = stmt.all(caseId) as Array<{ record_json: string }>;
    return rows.map((r) => JSON.parse(r.record_json) as EvidenceRecord);
  }

  addImportedEvidence(caseId: string, records: EvidenceRecord[]): number {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO imported_evidence (id, case_id, record_json, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    for (const rec of records) {
      stmt.run(rec.id, caseId, JSON.stringify(rec), now);
    }
    return records.length;
  }

  close(): void {
    this.db.close();
  }
}
