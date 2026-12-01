import type { CaseBundle } from './cases/types.js';
import type { InvestigationState, ScoreCategory, ScoreResult } from '../shared/types.js';

export interface ScoringWeights {
  pattern: number;
  assetsAndUsers: number;
  evidenceTriage: number;
  timeline: number;
  findingsQuality: number;
  confidenceHandling: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  pattern: 15,
  assetsAndUsers: 15,
  evidenceTriage: 25,
  timeline: 15,
  findingsQuality: 20,
  confidenceHandling: 10,
};

function letterGrade(percentage: number): string {
  if (percentage >= 90) return 'A';
  if (percentage >= 80) return 'B';
  if (percentage >= 70) return 'C';
  if (percentage >= 60) return 'D';
  return 'F';
}

export function scoreInvestigation(
  bundle: CaseBundle,
  investigation: InvestigationState,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): ScoreResult {
  const { answerKey } = bundle;
  const validEvidenceIds = new Set(bundle.evidence.map((e) => e.id));
  const { reportDraft, annotations, timelinePins, hypotheses } = investigation;

  const correctlyIdentifiedFindings: string[] = [];
  const missedFindings: string[] = [];
  const unsupportedClaims: string[] = [];
  const feedback: string[] = [];

  // 1. Incident Pattern (15)
  let patternScore = 0;
  if (reportDraft.incidentClassification === answerKey.expectedPattern) {
    patternScore = weights.pattern;
    correctlyIdentifiedFindings.push(`Correct incident classification: ${answerKey.expectedPattern}`);
  } else if (reportDraft.incidentClassification) {
    patternScore = Math.round(weights.pattern * 0.2);
    missedFindings.push(`Incident classification mismatch (expected ${answerKey.expectedPattern})`);
    feedback.push('Review the primary attack vector to refine the incident classification.');
  } else {
    missedFindings.push('Incident classification was not selected');
  }

  // 2. Affected Assets & Identities (15)
  const submittedAssets = new Set(
    [...reportDraft.affectedAssets, ...investigation.identifiedAssetIds].map((s) => s.toUpperCase())
  );
  const submittedUsers = new Set(
    [...reportDraft.affectedIdentities, ...investigation.identifiedUserIds].map((s) => s.toLowerCase())
  );

  const expectedAssets = answerKey.affectedAssetHostnames.map((h) => h.toUpperCase());
  const expectedUsers = answerKey.affectedUsernames.map((u) => u.toLowerCase());

  const assetHits = expectedAssets.filter((h) => submittedAssets.has(h)).length;
  const userHits = expectedUsers.filter((u) => submittedUsers.has(u)).length;

  const assetRatio = expectedAssets.length > 0 ? assetHits / expectedAssets.length : 1;
  const userRatio = expectedUsers.length > 0 ? userHits / expectedUsers.length : 1;
  const assetsAndUsersScore = Math.round(weights.assetsAndUsers * (assetRatio * 0.6 + userRatio * 0.4));

  if (assetHits < expectedAssets.length) {
    const missed = expectedAssets.filter((h) => !submittedAssets.has(h));
    missedFindings.push(`Missed affected assets: ${missed.join(', ')}`);
  }
  if (userHits < expectedUsers.length) {
    const missed = expectedUsers.filter((u) => !submittedUsers.has(u));
    missedFindings.push(`Missed affected identities: ${missed.join(', ')}`);
  }

  // 3. Evidence Triage & Benign Recognition (25)
  const citedInFindingsOrHypotheses = new Set<string>();
  for (const f of reportDraft.findings) {
    f.supportingEvidenceIds.forEach((id) => citedInFindingsOrHypotheses.add(id));
  }
  for (const h of hypotheses) {
    h.supportingEvidenceIds.forEach((id) => citedInFindingsOrHypotheses.add(id));
  }

  let criticalHits = 0;
  for (const id of answerKey.criticalEvidenceIds) {
    const ann = annotations[id];
    if (ann?.classification === 'relevant' || ann?.pinned || citedInFindingsOrHypotheses.has(id)) {
      criticalHits += 1;
    }
  }

  let benignCorrect = 0;
  let benignFalsePositives = 0;
  for (const id of answerKey.misleadingOrBenignIds) {
    const ann = annotations[id];
    if (ann?.classification === 'irrelevant') {
      benignCorrect += 1;
    } else if (ann?.classification === 'relevant' || citedInFindingsOrHypotheses.has(id)) {
      benignFalsePositives += 1;
      unsupportedClaims.push(`Benign/misleading evidence ${id} was treated as malicious/relevant.`);
    }
  }

  const criticalRatio =
    answerKey.criticalEvidenceIds.length > 0 ? criticalHits / answerKey.criticalEvidenceIds.length : 1;
  const benignRatio =
    answerKey.misleadingOrBenignIds.length > 0
      ? benignCorrect / answerKey.misleadingOrBenignIds.length
      : 1;
  const rawEvidenceScore = weights.evidenceTriage * (criticalRatio * 0.7 + benignRatio * 0.3);
  const evidenceTriageScore = Math.max(0, Math.round(rawEvidenceScore - benignFalsePositives * 2));

  if (criticalHits < answerKey.criticalEvidenceIds.length) {
    const missedCrit = answerKey.criticalEvidenceIds.filter((id) => {
      const ann = annotations[id];
      return !(ann?.classification === 'relevant' || ann?.pinned || citedInFindingsOrHypotheses.has(id));
    });
    missedFindings.push(`Missed key evidence records: ${missedCrit.join(', ')}`);
  }

  // 4. Timeline Reconstruction (15)
  const pinnedOrderedIds = [...timelinePins]
    .sort((a, b) => a.order - b.order)
    .map((p) => p.evidenceId);
  const expectedOrder = answerKey.expectedTimelineOrder;

  let timelineHits = 0;
  let lastIdx = -1;
  let inOrderCount = 0;
  for (const id of expectedOrder) {
    const idx = pinnedOrderedIds.indexOf(id);
    if (idx !== -1) {
      timelineHits += 1;
      if (idx > lastIdx) {
        inOrderCount += 1;
        lastIdx = idx;
      }
    }
  }
  const hasTimelineNarrative = reportDraft.timelineSummary.trim().length >= 30;
  const timelineCoverage = expectedOrder.length > 0 ? timelineHits / expectedOrder.length : 1;
  const orderBonus = expectedOrder.length > 0 ? inOrderCount / expectedOrder.length : 1;
  const timelineScore = Math.round(
    weights.timeline * (timelineCoverage * 0.5 + orderBonus * 0.35 + (hasTimelineNarrative ? 0.15 : 0))
  );

  if (timelineHits < Math.ceil(expectedOrder.length / 2)) {
    feedback.push('Pin more key chronological events in the Event Timeline to substantiate the attack sequence.');
  }

  // 5. Evidence-Backed Findings Quality (20)
  const combinedText = [
    reportDraft.executiveSummary,
    reportDraft.timelineSummary,
    ...reportDraft.findings.map((f) => `${f.title} ${f.description}`),
    ...hypotheses.map((h) => `${h.title} ${h.observation} ${h.interpretation}`),
  ]
    .join(' ')
    .toLowerCase();

  let matchedKeyFindings = 0;
  for (const kf of answerKey.keyFindingsKeywords) {
    const kwMatched = kf.keywords.some((kw) => combinedText.includes(kw.toLowerCase()));
    const evMatched = kf.requiredEvidenceIds.some((id) => citedInFindingsOrHypotheses.has(id));
    if (kwMatched && evMatched) {
      matchedKeyFindings += 1;
      correctlyIdentifiedFindings.push(kf.label);
    } else if (kwMatched && !evMatched) {
      matchedKeyFindings += 0.4;
      unsupportedClaims.push(`Finding "${kf.label}" mentioned without linking required evidence (${kf.requiredEvidenceIds.join(', ')}).`);
    } else {
      missedFindings.push(kf.label);
    }
  }

  // Penalize findings with zero valid supporting evidence
  let unsupportedCount = 0;
  for (const f of reportDraft.findings) {
    const validLinks = f.supportingEvidenceIds.filter((id) => validEvidenceIds.has(id));
    if (validLinks.length === 0) {
      unsupportedCount += 1;
      unsupportedClaims.push(`Report finding "${f.title || f.id}" has no valid supporting evidence linked.`);
    }
  }

  const findingsRatio =
    answerKey.keyFindingsKeywords.length > 0
      ? matchedKeyFindings / answerKey.keyFindingsKeywords.length
      : 1;
  const findingsQualityScore = Math.max(
    0,
    Math.round(weights.findingsQuality * findingsRatio - unsupportedCount * 3)
  );

  // 6. Confidence & Uncertainty Handling (10)
  let confidenceScore = 0;
  const totalEvidenceLinked = citedInFindingsOrHypotheses.size;
  if (reportDraft.confidenceLevel === answerKey.expectedConfidence && totalEvidenceLinked >= 3) {
    confidenceScore += 6;
  } else if (reportDraft.confidenceLevel === 'high' && totalEvidenceLinked < 3) {
    unsupportedClaims.push('Claimed HIGH confidence with fewer than 3 linked evidence records.');
    confidenceScore += 1;
  } else {
    confidenceScore += 3;
  }

  if (reportDraft.unresolvedQuestions.length > 0 || reportDraft.containmentSteps.length > 0) {
    confidenceScore += 4;
  } else {
    feedback.push('Include recommended containment steps and any unresolved questions to strengthen operational readiness.');
  }
  confidenceScore = Math.min(weights.confidenceHandling, confidenceScore);

  const categories: ScoreCategory[] = [
    {
      id: 'pattern',
      name: 'Incident Classification',
      score: patternScore,
      maxScore: weights.pattern,
      weight: weights.pattern,
      details:
        patternScore === weights.pattern
          ? 'Correctly classified the primary incident pattern.'
          : 'Classification did not fully match the underlying incident pattern.',
    },
    {
      id: 'assets_users',
      name: 'Affected Assets & Identities',
      score: assetsAndUsersScore,
      maxScore: weights.assetsAndUsers,
      weight: weights.assetsAndUsers,
      details: `Identified ${assetHits}/${expectedAssets.length} affected assets and ${userHits}/${expectedUsers.length} compromised/acting identities.`,
    },
    {
      id: 'evidence_triage',
      name: 'Evidence Triage & Noise Filtering',
      score: evidenceTriageScore,
      maxScore: weights.evidenceTriage,
      weight: weights.evidenceTriage,
      details: `Captured ${criticalHits}/${answerKey.criticalEvidenceIds.length} critical evidence items; filtered ${benignCorrect}/${answerKey.misleadingOrBenignIds.length} benign leads.`,
    },
    {
      id: 'timeline',
      name: 'Timeline Reconstruction',
      score: timelineScore,
      maxScore: weights.timeline,
      weight: weights.timeline,
      details: `Pinned ${timelineHits}/${expectedOrder.length} key timeline events (${inOrderCount} in chronological order).`,
    },
    {
      id: 'findings_quality',
      name: 'Evidence-Backed Findings',
      score: findingsQualityScore,
      maxScore: weights.findingsQuality,
      weight: weights.findingsQuality,
      details: `Substantiated ${Math.floor(matchedKeyFindings)}/${answerKey.keyFindingsKeywords.length} core findings with supporting evidence.`,
    },
    {
      id: 'confidence',
      name: 'Confidence & Remediation',
      score: confidenceScore,
      maxScore: weights.confidenceHandling,
      weight: weights.confidenceHandling,
      details: `Assessed confidence calibration (${reportDraft.confidenceLevel}) and operational containment guidance.`,
    },
  ];

  const totalScore = categories.reduce((sum, c) => sum + c.score, 0);
  const maxScore = categories.reduce((sum, c) => sum + c.maxScore, 0);
  const percentage = Math.round((totalScore / maxScore) * 100);

  if (feedback.length === 0) {
    feedback.push('Strong, well-substantiated investigation with clear evidence linkage.');
  }

  return {
    caseId: bundle.summary.id,
    submittedAt: new Date().toISOString(),
    totalScore,
    maxScore,
    percentage,
    grade: letterGrade(percentage),
    categories,
    correctlyIdentifiedFindings,
    missedFindings,
    unsupportedClaims,
    feedback,
  };
}
