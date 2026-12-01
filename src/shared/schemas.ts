import { z } from 'zod';

export const EvidenceSourceSchema = z.enum(['auth', 'network', 'endpoint', 'file', 'email', 'cloud']);
export const SeverityLevelSchema = z.enum(['info', 'low', 'medium', 'high', 'critical']);
export const EvidenceClassificationSchema = z.enum(['unreviewed', 'relevant', 'irrelevant', 'inconclusive']);
export const ConclusionStatusSchema = z.enum(['confirmed', 'probable', 'inconclusive']);
export const IncidentPatternSchema = z.enum([
  'credential_compromise_exfiltration',
  'phishing_ransomware_staging',
  'insider_privilege_abuse',
  'supply_chain_token_theft',
  'misconfiguration_lateral_movement',
]);

export const EvidenceAnnotationSchema = z.object({
  evidenceId: z.string().min(1).max(64),
  pinned: z.boolean(),
  classification: EvidenceClassificationSchema,
  note: z.string().max(4000),
  updatedAt: z.string(),
});

export const HypothesisSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(200),
  observation: z.string().max(4000),
  interpretation: z.string().max(4000),
  status: ConclusionStatusSchema,
  confidence: z.number().min(0).max(100),
  supportingEvidenceIds: z.array(z.string().max(64)).max(100),
  contradictingEvidenceIds: z.array(z.string().max(64)).max(100),
  unresolvedQuestions: z.array(z.string().max(500)).max(50),
  updatedAt: z.string(),
});

export const TimelinePinSchema = z.object({
  eventId: z.string().min(1).max(64),
  evidenceId: z.string().min(1).max(64),
  note: z.string().max(1000),
  order: z.number().int().min(0),
});

export const ReportFindingSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(200),
  description: z.string().max(4000),
  confidence: ConclusionStatusSchema,
  supportingEvidenceIds: z.array(z.string().max(64)).max(100),
  contradictingEvidenceIds: z.array(z.string().max(64)).max(100),
});

export const IncidentReportDraftSchema = z.object({
  executiveSummary: z.string().max(8000),
  incidentClassification: z.union([IncidentPatternSchema, z.literal('')]),
  impactAssessment: z.string().max(4000),
  confidenceLevel: z.enum(['high', 'medium', 'low']),
  affectedAssets: z.array(z.string().max(100)).max(50),
  affectedIdentities: z.array(z.string().max(100)).max(50),
  timelineSummary: z.string().max(8000),
  findings: z.array(ReportFindingSchema).max(50),
  unresolvedQuestions: z.array(z.string().max(500)).max(50),
  containmentSteps: z.array(z.string().max(500)).max(50),
});

export const InvestigationUpdateSchema = z.object({
  status: z.enum(['not_started', 'in_progress', 'submitted']).optional(),
  annotations: z.record(z.string(), EvidenceAnnotationSchema).optional(),
  hypotheses: z.array(HypothesisSchema).max(50).optional(),
  timelinePins: z.array(TimelinePinSchema).max(100).optional(),
  identifiedAssetIds: z.array(z.string().max(100)).max(50).optional(),
  identifiedUserIds: z.array(z.string().max(100)).max(50).optional(),
  reportDraft: IncidentReportDraftSchema.optional(),
});

export const EvidenceFilterQuerySchema = z.object({
  q: z.string().max(1000).optional(),
  search: z.string().max(300).optional(),
  source: EvidenceSourceSchema.optional(),
  severity: SeverityLevelSchema.optional(),
  host: z.string().max(120).optional(),
  eventType: z.string().max(120).optional(),
  sortBy: z.enum(['timestamp', 'severity', 'source', 'host', 'eventType']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});

export const ImportedEvidenceRecordSchema = z.object({
  id: z.string().min(1).max(64),
  timestamp: z.string().datetime(),
  source: EvidenceSourceSchema,
  eventType: z.string().min(1).max(100),
  severity: SeverityLevelSchema,
  host: z.string().min(1).max(128),
  user: z.string().max(128).optional(),
  sourceIp: z.string().max(64).optional(),
  destinationIp: z.string().max(64).optional(),
  processName: z.string().max(256).optional(),
  filePath: z.string().max(512).optional(),
  sha256: z.string().max(128).optional(),
  result: z.string().max(64).optional(),
  summary: z.string().min(1).max(1000),
  rawLog: z.string().min(1).max(8000),
});
