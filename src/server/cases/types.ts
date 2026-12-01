import type {
  Asset,
  CaseReview,
  CaseSummary,
  EvidenceRecord,
  Identity,
  IncidentPattern,
} from '../../shared/types.js';

export interface AnswerKey {
  expectedPattern: IncidentPattern;
  affectedAssetHostnames: string[];
  affectedUsernames: string[];
  criticalEvidenceIds: string[];
  supportingEvidenceIds: string[];
  misleadingOrBenignIds: string[];
  expectedTimelineOrder: string[]; // ordered critical evidenceIds
  keyFindingsKeywords: Array<{
    id: string;
    label: string;
    keywords: string[];
    requiredEvidenceIds: string[];
  }>;
  expectedConfidence: 'high' | 'medium';
}

export interface CaseBundle {
  summary: CaseSummary;
  assets: Asset[];
  users: Identity[];
  suggestedQueries: string[];
  evidence: EvidenceRecord[];
  answerKey: AnswerKey;
  review: CaseReview;
}
