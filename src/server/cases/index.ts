import { case001 } from './case001.js';
import { case002 } from './case002.js';
import { case003 } from './case003.js';
import type { CaseBundle } from './types.js';
import type { CaseDetail, CaseSummary } from '../../shared/types.js';

const CASE_BUNDLES: CaseBundle[] = [case001, case002, case003];

const CASE_MAP = new Map<string, CaseBundle>(CASE_BUNDLES.map((c) => [c.summary.id, c]));

export function listCaseSummaries(): CaseSummary[] {
  return CASE_BUNDLES.map((b) => ({
    ...b.summary,
    evidenceCount: b.evidence.length,
    assetCount: b.assets.length,
    userCount: b.users.length,
  }));
}

export function getCaseBundle(caseId: string): CaseBundle | undefined {
  return CASE_MAP.get(caseId);
}

/**
 * Returns strictly investigator-facing case details (never exposes answerKey or review).
 */
export function getPublicCaseDetail(caseId: string): CaseDetail | undefined {
  const bundle = CASE_MAP.get(caseId);
  if (!bundle) return undefined;
  return {
    ...bundle.summary,
    evidenceCount: bundle.evidence.length,
    assetCount: bundle.assets.length,
    userCount: bundle.users.length,
    assets: bundle.assets,
    users: bundle.users,
    timelineCount: bundle.evidence.length,
    suggestedQueries: bundle.suggestedQueries,
  };
}
