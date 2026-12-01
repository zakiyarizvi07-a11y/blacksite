export type EvidenceSource = 'auth' | 'network' | 'endpoint' | 'file' | 'email' | 'cloud';

export type SeverityLevel = 'info' | 'low' | 'medium' | 'high' | 'critical';

export type EvidenceClassification = 'unreviewed' | 'relevant' | 'irrelevant' | 'inconclusive';

export type TriageLevel = 'alert' | 'anomalous' | 'routine';

export type IncidentPattern =
  | 'credential_compromise_exfiltration'
  | 'phishing_ransomware_staging'
  | 'insider_privilege_abuse'
  | 'supply_chain_token_theft'
  | 'misconfiguration_lateral_movement';

export interface Asset {
  id: string;
  hostname: string;
  ip: string;
  role: string;
  os: string;
  owner: string;
  criticality: 'low' | 'medium' | 'high' | 'critical';
}

export interface Identity {
  id: string;
  username: string;
  displayName: string;
  department: string;
  role: string;
  privilegeLevel: 'standard' | 'elevated' | 'admin' | 'service';
}

export interface EvidenceRecord {
  id: string;
  caseId: string;
  timestamp: string; // ISO-8601 UTC
  source: EvidenceSource;
  eventType: string;
  severity: SeverityLevel;
  host: string;
  user?: string;
  sourceIp?: string;
  destinationIp?: string;
  processName?: string;
  filePath?: string;
  sha256?: string;
  result?: string;
  summary: string;
  rawLog: string;
  metadata: Record<string, string | number | boolean>;
  relatedIds: string[];
  triageLevel: TriageLevel;
}

export interface CaseSummary {
  id: string;
  codeName: string;
  title: string;
  severity: SeverityLevel;
  summary: string;
  objective: string;
  timeframe: string;
  assetCount: number;
  userCount: number;
  evidenceCount: number;
}

export interface CaseDetail extends CaseSummary {
  assets: Asset[];
  users: Identity[];
  timelineCount: number;
  suggestedQueries: string[];
}

export interface TimelineEvent {
  id: string;
  evidenceId: string;
  timestamp: string;
  source: EvidenceSource;
  eventType: string;
  severity: SeverityLevel;
  host: string;
  user?: string;
  title: string;
  summary: string;
  triageLevel: TriageLevel;
  entities: string[];
}

export type GraphNodeType = 'user' | 'host' | 'ip' | 'process' | 'file' | 'external';

export type GraphRelationship =
  | 'authenticated_to'
  | 'connected_to'
  | 'executed_on'
  | 'created_or_modified'
  | 'accessed'
  | 'transferred_data_to';

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  sublabel?: string;
  evidenceIds: string[];
  eventCount: number;
  maxSeverity: SeverityLevel;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relationship: GraphRelationship;
  label: string;
  evidenceIds: string[];
  firstSeen: string;
  lastSeen: string;
  count: number;
}

export interface AttackGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  disconnectedNodeIds: string[];
}

export interface EvidenceAnnotation {
  evidenceId: string;
  pinned: boolean;
  classification: EvidenceClassification;
  note: string;
  updatedAt: string;
}

export type ConclusionStatus = 'confirmed' | 'probable' | 'inconclusive';

export interface Hypothesis {
  id: string;
  title: string;
  observation: string;
  interpretation: string;
  status: ConclusionStatus;
  confidence: number; // 0-100
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  unresolvedQuestions: string[];
  updatedAt: string;
}

export interface TimelinePin {
  eventId: string;
  evidenceId: string;
  note: string;
  order: number;
}

export interface ReportFinding {
  id: string;
  title: string;
  description: string;
  confidence: ConclusionStatus;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
}

export interface IncidentReportDraft {
  executiveSummary: string;
  incidentClassification: IncidentPattern | '';
  impactAssessment: string;
  confidenceLevel: 'high' | 'medium' | 'low';
  affectedAssets: string[];
  affectedIdentities: string[];
  timelineSummary: string;
  findings: ReportFinding[];
  unresolvedQuestions: string[];
  containmentSteps: string[];
}

export type InvestigationStatus = 'not_started' | 'in_progress' | 'submitted';

export interface ScoreCategory {
  id: string;
  name: string;
  score: number;
  maxScore: number;
  weight: number;
  details: string;
}

export interface ScoreResult {
  caseId: string;
  submittedAt: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  grade: string;
  categories: ScoreCategory[];
  correctlyIdentifiedFindings: string[];
  missedFindings: string[];
  unsupportedClaims: string[];
  feedback: string[];
}

export interface InvestigationState {
  caseId: string;
  status: InvestigationStatus;
  annotations: Record<string, EvidenceAnnotation>;
  hypotheses: Hypothesis[];
  timelinePins: TimelinePin[];
  identifiedAssetIds: string[];
  identifiedUserIds: string[];
  reportDraft: IncidentReportDraft;
  updatedAt: string;
  lastScoreResult?: ScoreResult;
}

export interface CaseReview {
  caseId: string;
  pattern: IncidentPattern;
  narrative: string;
  rootCause: string;
  attackVector: string;
  keyTimeline: Array<{ timestamp: string; evidenceId: string; description: string }>;
  relevantEvidence: Array<{ evidenceId: string; reason: string }>;
  misleadingEvidence: Array<{ evidenceId: string; reason: string }>;
  recommendedRemediation: string[];
}

export interface EvidenceQueryResponse {
  total: number;
  page: number;
  pageSize: number;
  records: EvidenceRecord[];
  executionMs: number;
  queryError?: {
    message: string;
    position?: number;
    suggestion?: string;
  };
}
