import { describe, it, expect } from 'vitest';
import { case001 } from '../../src/server/cases/case001.js';
import { createDefaultInvestigation } from '../../src/server/db.js';
import { scoreInvestigation } from '../../src/server/scoring.js';
import { generateReportMarkdown } from '../../src/shared/reportGenerator.js';
import { ImportedEvidenceRecordSchema } from '../../src/shared/schemas.js';

describe('Scoring Engine, Report Generator, and Validation', () => {
  it('awards high score for complete evidence-backed investigation', () => {
    const inv = createDefaultInvestigation('CASE-001');
    inv.identifiedAssetIds = ['VPN-GW-01', 'WORKSTATION-07', 'FILE-SRV-02'];
    inv.identifiedUserIds = ['m.chen'];

    for (const id of case001.answerKey.criticalEvidenceIds) {
      inv.annotations[id] = {
        evidenceId: id,
        pinned: true,
        classification: 'relevant',
        note: 'Critical',
        updatedAt: new Date().toISOString(),
      };
    }
    for (const id of case001.answerKey.misleadingOrBenignIds) {
      inv.annotations[id] = {
        evidenceId: id,
        pinned: false,
        classification: 'irrelevant',
        note: 'Benign',
        updatedAt: new Date().toISOString(),
      };
    }

    inv.timelinePins = case001.answerKey.expectedTimelineOrder.map((id, idx) => ({
      eventId: `TL-${id}`,
      evidenceId: id,
      note: 'Key step',
      order: idx,
    }));

    inv.reportDraft = {
      executiveSummary: 'External attacker compromised m.chen VPN via MFA fatigue and exfiltrated 420 MB.',
      incidentClassification: 'credential_compromise_exfiltration',
      impactAssessment: 'Finance ledger archive exfiltrated to 185.220.101.44.',
      confidenceLevel: 'high',
      affectedAssets: ['VPN-GW-01', 'WORKSTATION-07', 'FILE-SRV-02'],
      affectedIdentities: ['m.chen'],
      timelineSummary: 'VPN compromise at 07:36Z, RDP lateral movement at 08:11Z, 7z staging and exfil at 08:34Z.',
      findings: [
        {
          id: 'F1',
          title: 'VPN Compromise via MFA Fatigue',
          description: 'Attacker from 198.18.44.91 gained VPN access for m.chen.',
          confidence: 'confirmed',
          supportingEvidenceIds: ['EV-102', 'EV-103'],
          contradictingEvidenceIds: [],
        },
        {
          id: 'F2',
          title: 'RDP Lateral Movement to FILE-SRV-02',
          description: 'Pivoted from WORKSTATION-07 to FILE-SRV-02.',
          confidence: 'confirmed',
          supportingEvidenceIds: ['EV-107', 'EV-108'],
          contradictingEvidenceIds: [],
        },
        {
          id: 'F3',
          title: '7z Staging and Exfiltration to 185.220.101.44',
          description: 'Archived finance data and transferred 420 MB outbound.',
          confidence: 'confirmed',
          supportingEvidenceIds: ['EV-111', 'EV-113'],
          contradictingEvidenceIds: [],
        },
      ],
      unresolvedQuestions: ['How was m.chen password initially obtained?'],
      containmentSteps: ['Reset m.chen credentials and enforce FIDO2 MFA.'],
    };

    const score = scoreInvestigation(case001, inv);
    expect(score.totalScore).toBeGreaterThanOrEqual(90);
    expect(score.grade).toBe('A');
    expect(score.unsupportedClaims.length).toBe(0);

    // Deterministic check
    const score2 = scoreInvestigation(case001, inv);
    expect(score2.totalScore).toBe(score.totalScore);
  });

  it('penalizes unsupported claims and overconfidence', () => {
    const inv = createDefaultInvestigation('CASE-001');
    inv.reportDraft.confidenceLevel = 'high';
    inv.reportDraft.findings = [
      {
        id: 'F-BAD',
        title: 'Unsupported Guess',
        description: 'Claimed compromise with no evidence.',
        confidence: 'confirmed',
        supportingEvidenceIds: [],
        contradictingEvidenceIds: [],
      },
    ];

    const score = scoreInvestigation(case001, inv);
    expect(score.totalScore).toBeLessThan(30);
    expect(score.unsupportedClaims.length).toBeGreaterThan(0);
  });

  it('generates Markdown report containing findings and evidence IDs', () => {
    const inv = createDefaultInvestigation('CASE-001');
    inv.reportDraft.executiveSummary = 'Summary text';
    inv.reportDraft.findings = [
      {
        id: 'RF-1',
        title: 'Test Finding',
        description: 'Details',
        confidence: 'confirmed',
        supportingEvidenceIds: ['EV-103'],
        contradictingEvidenceIds: [],
      },
    ];
    const md = generateReportMarkdown(
      {
        ...case001.summary,
        assets: case001.assets,
        users: case001.users,
        timelineCount: case001.evidence.length,
        suggestedQueries: case001.suggestedQueries,
      },
      inv,
      new Map(case001.evidence.map((e) => [e.id, e]))
    );
    expect(md).toContain('# BLACKSITE Incident Investigation Report');
    expect(md).toContain('Test Finding');
    expect(md).toContain('`EV-103`');
  });

  it('validates imported evidence schema strictly', () => {
    const invalid = ImportedEvidenceRecordSchema.safeParse({ id: '', source: 'invalid' });
    expect(invalid.success).toBe(false);
  });
});
