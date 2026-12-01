import type { CaseDetail, EvidenceRecord, InvestigationState } from './types.js';

export function generateReportMarkdown(
  caseDetail: CaseDetail,
  investigation: InvestigationState,
  evidenceMap: Map<string, EvidenceRecord>
): string {
  const { reportDraft } = investigation;
  const lines: string[] = [];

  lines.push(`# BLACKSITE Incident Investigation Report`);
  lines.push(`**Case ID:** \`${caseDetail.id}\` — ${caseDetail.title} (${caseDetail.codeName})`);
  lines.push(`**Incident Classification:** ${reportDraft.incidentClassification || 'Unclassified'}`);
  lines.push(`**Overall Confidence:** ${reportDraft.confidenceLevel.toUpperCase()}`);
  lines.push(`**Generated:** ${new Date().toISOString()}`);
  lines.push('');

  lines.push(`## 1. Executive Summary`);
  lines.push(reportDraft.executiveSummary.trim() || '_No executive summary provided._');
  lines.push('');

  lines.push(`## 2. Affected Systems & Identities`);
  lines.push(`### Affected Assets`);
  if (reportDraft.affectedAssets.length === 0) {
    lines.push(`- _None identified_`);
  } else {
    for (const asset of reportDraft.affectedAssets) {
      lines.push(`- \`${asset}\``);
    }
  }
  lines.push('');
  lines.push(`### Affected Identities`);
  if (reportDraft.affectedIdentities.length === 0) {
    lines.push(`- _None identified_`);
  } else {
    for (const user of reportDraft.affectedIdentities) {
      lines.push(`- \`${user}\``);
    }
  }
  lines.push('');

  lines.push(`## 3. Incident Timeline`);
  lines.push(reportDraft.timelineSummary.trim() || '_No narrative timeline summary provided._');
  if (investigation.timelinePins.length > 0) {
    lines.push('');
    lines.push(`### Pinned Chronological Events`);
    const sortedPins = [...investigation.timelinePins].sort((a, b) => a.order - b.order);
    for (const pin of sortedPins) {
      const ev = evidenceMap.get(pin.evidenceId);
      const ts = ev ? ev.timestamp : 'unknown-time';
      const summary = ev ? ev.summary : pin.evidenceId;
      lines.push(`- **${ts}** [\`${pin.evidenceId}\`] — ${summary}${pin.note ? ` _(Note: ${pin.note})_` : ''}`);
    }
  }
  lines.push('');

  lines.push(`## 4. Evidence-Backed Findings`);
  if (reportDraft.findings.length === 0) {
    lines.push(`_No findings recorded._`);
  } else {
    reportDraft.findings.forEach((f, idx) => {
      lines.push(`### 4.${idx + 1} ${f.title || 'Untitled Finding'} [${f.confidence.toUpperCase()}]`);
      lines.push(f.description || '_No description._');
      lines.push(`- **Supporting Evidence:** ${f.supportingEvidenceIds.length > 0 ? f.supportingEvidenceIds.map((id) => `\`${id}\``).join(', ') : '_None linked_'}`);
      if (f.contradictingEvidenceIds.length > 0) {
        lines.push(`- **Contradicting / Caveat Evidence:** ${f.contradictingEvidenceIds.map((id) => `\`${id}\``).join(', ')}`);
      }
      lines.push('');
    });
  }

  lines.push(`## 5. Impact Assessment`);
  lines.push(reportDraft.impactAssessment.trim() || '_No impact assessment provided._');
  lines.push('');

  lines.push(`## 6. Unresolved Questions & Uncertainty`);
  if (reportDraft.unresolvedQuestions.length === 0) {
    lines.push(`- _None recorded_`);
  } else {
    for (const q of reportDraft.unresolvedQuestions) {
      lines.push(`- ${q}`);
    }
  }
  lines.push('');

  lines.push(`## 7. Recommended Containment & Remediation`);
  if (reportDraft.containmentSteps.length === 0) {
    lines.push(`- _None recorded_`);
  } else {
    for (const step of reportDraft.containmentSteps) {
      lines.push(`- ${step}`);
    }
  }
  lines.push('');

  return lines.join('\n');
}
