import type {
  AttackGraphData,
  CaseDetail,
  CaseReview,
  CaseSummary,
  EvidenceQueryResponse,
  EvidenceRecord,
  InvestigationState,
  ScoreResult,
  TimelineEvent,
} from '../shared/types.js';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || `Request failed (${res.status})`);
    (err as Error & { payload?: unknown; status?: number }).payload = data;
    (err as Error & { payload?: unknown; status?: number }).status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  listCases(): Promise<{ cases: CaseSummary[] }> {
    return requestJson('/api/cases');
  },
  getCase(caseId: string): Promise<CaseDetail> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}`);
  },
  queryEvidence(
    caseId: string,
    params: Record<string, string | number | undefined>
  ): Promise<EvidenceQueryResponse> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/evidence?${qs.toString()}`);
  },
  getEvidenceDetail(
    caseId: string,
    evidenceId: string
  ): Promise<{ record: EvidenceRecord; related: EvidenceRecord[] }> {
    return requestJson(
      `/api/cases/${encodeURIComponent(caseId)}/evidence/${encodeURIComponent(evidenceId)}`
    );
  },
  getTimeline(caseId: string): Promise<{ events: TimelineEvent[] }> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/timeline`);
  },
  getGraph(caseId: string): Promise<AttackGraphData> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/graph`);
  },
  getInvestigation(caseId: string): Promise<InvestigationState> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/investigation`);
  },
  saveInvestigation(
    caseId: string,
    update: Partial<InvestigationState>
  ): Promise<InvestigationState> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/investigation`, {
      method: 'PUT',
      body: JSON.stringify(update),
    });
  },
  resetInvestigation(caseId: string): Promise<InvestigationState> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/reset`, {
      method: 'POST',
    });
  },
  submitInvestigation(
    caseId: string,
    update?: Partial<InvestigationState>
  ): Promise<{ score: ScoreResult; investigation: InvestigationState }> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/submit`, {
      method: 'POST',
      body: JSON.stringify(update || {}),
    });
  },
  getReview(caseId: string): Promise<CaseReview> {
    return requestJson(`/api/cases/${encodeURIComponent(caseId)}/review`);
  },
};
