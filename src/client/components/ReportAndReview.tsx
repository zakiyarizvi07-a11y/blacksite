import { useState, useEffect } from 'react';
import {
  FileDown,
  Printer,
  Send,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Wand2,
} from 'lucide-react';
import { api } from '../api.js';
import type {
  CaseDetail,
  CaseReview,
  ConclusionStatus,
  EvidenceRecord,
  IncidentPattern,
  InvestigationState,
  ReportFinding,
  ScoreResult,
} from '../../shared/types.js';

interface ReportAndReviewProps {
  caseDetail: CaseDetail;
  investigation: InvestigationState;
  onUpdateInvestigation: (patch: Partial<InvestigationState>) => void;
  onSubmitted: (score: ScoreResult, nextState: InvestigationState) => void;
  onSelectEvidence: (evidenceId: string) => void;
}

const PATTERN_OPTIONS: Array<{ value: IncidentPattern; label: string }> = [
  { value: 'credential_compromise_exfiltration', label: 'Credential Compromise & Exfiltration' },
  { value: 'phishing_ransomware_staging', label: 'Spear-Phishing & Ransomware Staging' },
  { value: 'insider_privilege_abuse', label: 'Insider Privilege Abuse' },
  { value: 'supply_chain_token_theft', label: 'Supply Chain / Token Theft' },
  { value: 'misconfiguration_lateral_movement', label: 'Misconfiguration & Lateral Movement' },
];

export function ReportAndReview({
  caseDetail,
  investigation,
  onUpdateInvestigation,
  onSubmitted,
  onSelectEvidence,
}: ReportAndReviewProps) {
  const [allEvidence, setAllEvidence] = useState<EvidenceRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [review, setReview] = useState<CaseReview | null>(null);
  const [showReview, setShowReview] = useState(false);

  const [newFindingTitle, setNewFindingTitle] = useState('');
  const [newFindingDesc, setNewFindingDesc] = useState('');
  const [newFindingConf, setNewFindingConf] = useState<ConclusionStatus>('confirmed');
  const [newFindingEv, setNewFindingEv] = useState<string[]>([]);

  const [newStep, setNewStep] = useState('');
  const [newQuestion, setNewQuestion] = useState('');

  useEffect(() => {
    api.queryEvidence(caseDetail.id, { pageSize: 200 }).then((res) => setAllEvidence(res.records));
  }, [caseDetail.id]);

  useEffect(() => {
    setReview(null);
    setShowReview(false);
  }, [caseDetail.id]);

  const draft = investigation.reportDraft;

  const updateDraft = (patch: Partial<typeof draft>) => {
    onUpdateInvestigation({
      reportDraft: { ...draft, ...patch },
    });
  };

  const handleAddFinding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFindingTitle.trim()) return;
    const f: ReportFinding = {
      id: `RF-${Date.now().toString(36).toUpperCase()}`,
      title: newFindingTitle.trim(),
      description: newFindingDesc.trim(),
      confidence: newFindingConf,
      supportingEvidenceIds: newFindingEv,
      contradictingEvidenceIds: [],
    };
    updateDraft({ findings: [...draft.findings, f] });
    setNewFindingTitle('');
    setNewFindingDesc('');
    setNewFindingEv([]);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api.submitInvestigation(caseDetail.id, {
        annotations: investigation.annotations,
        hypotheses: investigation.hypotheses,
        timelinePins: investigation.timelinePins,
        identifiedAssetIds: investigation.identifiedAssetIds,
        identifiedUserIds: investigation.identifiedUserIds,
        reportDraft: draft,
      });
      onSubmitted(res.score, res.investigation);
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadReview = async () => {
    try {
      const data = await api.getReview(caseDetail.id);
      setReview(data);
      setShowReview(true);
    } catch (err) {
      setSubmitError((err as Error).message);
    }
  };

  const handleAutoFillDraft = () => {
    const relevantIds = new Set<string>();
    for (const [id, ann] of Object.entries(investigation.annotations)) {
      if (ann.classification === 'relevant' || ann.pinned) relevantIds.add(id);
    }
    for (const pin of investigation.timelinePins) {
      relevantIds.add(pin.evidenceId);
    }

    const pickedEvidence = allEvidence
      .filter((e) => relevantIds.has(e.id))
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

    const assets = Array.from(
      new Set([
        ...investigation.identifiedAssetIds,
        ...pickedEvidence.map((e) => e.host).filter(Boolean),
      ])
    );
    const users = Array.from(
      new Set([
        ...investigation.identifiedUserIds,
        ...pickedEvidence.map((e) => e.user).filter((u): u is string => Boolean(u && u !== 'unknown')),
      ])
    );

    const timelineText =
      draft.timelineSummary.trim() ||
      pickedEvidence.map((e) => `${e.timestamp} [${e.id}] ${e.summary}`).join('\n');

    const generatedFindings: ReportFinding[] =
      draft.findings.length > 0
        ? draft.findings
        : investigation.hypotheses.length > 0
        ? investigation.hypotheses.map((h) => ({
            id: `RF-${h.id}`,
            title: h.title,
            description: `${h.observation}${h.interpretation ? ` — ${h.interpretation}` : ''}`,
            confidence: h.status,
            supportingEvidenceIds: h.supportingEvidenceIds,
            contradictingEvidenceIds: h.contradictingEvidenceIds,
          }))
        : pickedEvidence.length > 0
        ? [
            {
              id: `RF-${Date.now().toString(36).toUpperCase()}`,
              title: 'Consolidated Incident Activity',
              description: pickedEvidence.map((e) => e.summary).join('; '),
              confidence: 'probable',
              supportingEvidenceIds: pickedEvidence.map((e) => e.id),
              contradictingEvidenceIds: [],
            },
          ]
        : [];

    onUpdateInvestigation({
      identifiedAssetIds: assets,
      identifiedUserIds: users,
      reportDraft: {
        ...draft,
        affectedAssets: assets,
        affectedIdentities: users,
        timelineSummary: timelineText,
        executiveSummary:
          draft.executiveSummary.trim() ||
          (pickedEvidence.length > 0
            ? `Investigation of ${caseDetail.id} identified ${pickedEvidence.length} relevant evidence record(s) involving ${assets.join(', ') || 'internal hosts'}.`
            : ''),
        findings: generatedFindings,
      },
    });
  };

  const score = investigation.lastScoreResult;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="section-header no-print" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="section-title">Findings & Incident Report</h1>
          <p className="section-subtitle">
            Compile evidence-backed findings, export report artifacts, and submit for evaluation.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleAutoFillDraft}
            title="Populate assets, identities, timeline, and findings from your pinned/relevant evidence"
          >
            <Wand2 size={13} />
            Auto-Fill from Evidence
          </button>
          <a
            className="btn btn-sm"
            href={`/api/cases/${encodeURIComponent(caseDetail.id)}/export/markdown`}
            download={`${caseDetail.id}-incident-report.md`}
          >
            <FileDown size={13} />
            Export Markdown
          </a>
          <button className="btn btn-sm" onClick={() => window.print()}>
            <Printer size={13} />
            Print / PDF
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleSubmit}
            disabled={submitting}
          >
            <Send size={13} />
            {submitting ? 'Evaluating...' : score ? 'Re-Submit Investigation' : 'Submit Investigation'}
          </button>
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="panel"
          style={{ borderColor: 'var(--accent-red)', color: '#ff8b85' }}
        >
          {submitError}
        </div>
      )}

      {/* Score Result Banner */}
      {score && (
        <div className="panel" style={{ borderColor: 'var(--accent-blue)' }}>
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={18} color="var(--accent-green)" />
              <h2 className="panel-title">
                Investigation Evaluation — {score.totalScore}/{score.maxScore} ({score.percentage}% · Grade {score.grade})
              </h2>
            </div>
            <button className="btn btn-sm btn-primary no-print" onClick={handleLoadReview}>
              <BookOpen size={13} />
              {showReview ? 'Refresh Solution Review' : 'Open Solution Review'}
            </button>
          </div>

          <div className="grid-3" style={{ marginBottom: 12 }}>
            {score.categories.map((cat) => (
              <div
                key={cat.id}
                style={{
                  padding: '8px 10px',
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 5,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                  <span>{cat.name}</span>
                  <span className="mono" style={{ color: 'var(--accent-blue)' }}>
                    {cat.score}/{cat.maxScore}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {cat.details}
                </div>
              </div>
            ))}
          </div>

          <div className="grid-2" style={{ fontSize: 12 }}>
            <div>
              <strong style={{ color: 'var(--accent-green)' }}>Correctly Identified</strong>
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                {score.correctlyIdentifiedFindings.length === 0 ? (
                  <li style={{ color: 'var(--text-muted)' }}>None yet</li>
                ) : (
                  score.correctlyIdentifiedFindings.map((f, i) => <li key={i}>{f}</li>)
                )}
              </ul>
            </div>
            <div>
              <strong style={{ color: 'var(--accent-amber)' }}>Missed / Unsupported Claims</strong>
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                {[...score.missedFindings, ...score.unsupportedClaims].length === 0 ? (
                  <li style={{ color: 'var(--text-muted)' }}>None</li>
                ) : (
                  [...score.missedFindings, ...score.unsupportedClaims].map((m, i) => (
                    <li key={i}>{m}</li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Post-submission Review Mode */}
      {showReview && review && (
        <div className="panel" style={{ borderColor: 'var(--accent-green)' }}>
          <div className="panel-header">
            <h2 className="panel-title">Case Solution Review (Post-Submission)</h2>
            <span className="badge badge-relevant">{review.pattern}</span>
          </div>
          <p style={{ marginTop: 0, lineHeight: 1.55 }}>{review.narrative}</p>
          <div className="grid-2" style={{ fontSize: 12.5, marginBottom: 12 }}>
            <div>
              <strong>Root Cause:</strong> {review.rootCause}
            </div>
            <div>
              <strong>Attack Vector:</strong> {review.attackVector}
            </div>
          </div>
          <div className="grid-2" style={{ fontSize: 12 }}>
            <div>
              <strong>Relevant Evidence Key</strong>
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                {review.relevantEvidence.map((item) => (
                  <li key={item.evidenceId}>
                    <button
                      className="btn btn-sm mono"
                      style={{ padding: '1px 5px', marginRight: 6 }}
                      onClick={() => onSelectEvidence(item.evidenceId)}
                    >
                      {item.evidenceId}
                    </button>
                    {item.reason}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <strong>Misleading / Benign Leads</strong>
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                {review.misleadingEvidence.map((item) => (
                  <li key={item.evidenceId}>
                    <button
                      className="btn btn-sm mono"
                      style={{ padding: '1px 5px', marginRight: 6 }}
                      onClick={() => onSelectEvidence(item.evidenceId)}
                    >
                      {item.evidenceId}
                    </button>
                    {item.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Report Builder Form */}
      <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="grid-2">
          <div>
            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
              Incident Classification
            </label>
            <select
              aria-label="Incident classification"
              className="select"
              style={{ width: '100%' }}
              value={draft.incidentClassification}
              onChange={(e) =>
                updateDraft({ incidentClassification: e.target.value as IncidentPattern | '' })
              }
            >
              <option value="">-- Select Classification --</option>
              {PATTERN_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
              Overall Confidence Level
            </label>
            <select
              aria-label="Overall confidence"
              className="select"
              style={{ width: '100%' }}
              value={draft.confidenceLevel}
              onChange={(e) =>
                updateDraft({ confidenceLevel: e.target.value as 'high' | 'medium' | 'low' })
              }
            >
              <option value="high">High Confidence</option>
              <option value="medium">Medium Confidence</option>
              <option value="low">Low Confidence</option>
            </select>
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
            Executive Summary
          </label>
          <textarea
            aria-label="Executive summary"
            className="textarea"
            rows={3}
            placeholder="Concise summary of what occurred, root cause, and business impact..."
            value={draft.executiveSummary}
            onChange={(e) => updateDraft({ executiveSummary: e.target.value })}
          />
        </div>

        <div className="grid-2">
          <div>
            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
              Incident Timeline Narrative
            </label>
            <textarea
              aria-label="Timeline narrative"
              className="textarea"
              rows={3}
              placeholder="Chronological reconstruction of attacker actions..."
              value={draft.timelineSummary}
              onChange={(e) => updateDraft({ timelineSummary: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
              Impact Assessment
            </label>
            <textarea
              aria-label="Impact assessment"
              className="textarea"
              rows={3}
              placeholder="Data exposed, systems affected, operational disruption..."
              value={draft.impactAssessment}
              onChange={(e) => updateDraft({ impactAssessment: e.target.value })}
            />
          </div>
        </div>

        <div className="grid-2" style={{ fontSize: 12 }}>
          <div>
            <strong>Affected Assets:</strong>{' '}
            <span className="mono">
              {draft.affectedAssets.length > 0 ? draft.affectedAssets.join(', ') : 'None selected (set in Workspace)'}
            </span>
          </div>
          <div>
            <strong>Affected Identities:</strong>{' '}
            <span className="mono">
              {draft.affectedIdentities.length > 0 ? draft.affectedIdentities.join(', ') : 'None selected (set in Workspace)'}
            </span>
          </div>
        </div>
      </div>

      {/* Add Finding */}
      <div className="panel no-print">
        <div className="panel-header">
          <h2 className="panel-title">Add Evidence-Backed Finding</h2>
        </div>
        <form onSubmit={handleAddFinding} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="grid-2">
            <input
              aria-label="Finding title"
              className="input"
              placeholder="Finding title..."
              value={newFindingTitle}
              onChange={(e) => setNewFindingTitle(e.target.value)}
            />
            <select
              aria-label="Finding confidence"
              className="select"
              value={newFindingConf}
              onChange={(e) => setNewFindingConf(e.target.value as ConclusionStatus)}
            >
              <option value="confirmed">Confirmed</option>
              <option value="probable">Probable</option>
              <option value="inconclusive">Inconclusive</option>
            </select>
          </div>
          <textarea
            aria-label="Finding description"
            className="textarea"
            placeholder="Describe the finding and how the linked evidence proves it..."
            value={newFindingDesc}
            onChange={(e) => setNewFindingDesc(e.target.value)}
          />
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            Link Supporting Evidence ({newFindingEv.length} selected):
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 86, overflowY: 'auto' }}>
            {allEvidence.map((ev) => (
              <button
                key={ev.id}
                type="button"
                className={`btn btn-sm mono ${newFindingEv.includes(ev.id) ? 'btn-primary' : ''}`}
                onClick={() =>
                  setNewFindingEv((prev) =>
                    prev.includes(ev.id) ? prev.filter((x) => x !== ev.id) : [...prev, ev.id]
                  )
                }
              >
                {ev.id}
              </button>
            ))}
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={13} />
              Add Finding to Report
            </button>
          </div>
        </form>
      </div>

      {/* Findings List */}
      {draft.findings.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Recorded Report Findings ({draft.findings.length})</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {draft.findings.map((f) => (
              <div
                key={f.id}
                style={{
                  padding: 10,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 5,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{f.title}</strong>
                    <span className={`badge badge-${f.confidence === 'confirmed' ? 'relevant' : 'inconclusive'}`}>
                      {f.confidence}
                    </span>
                  </div>
                  <button
                    className="btn btn-sm btn-danger no-print"
                    onClick={() =>
                      updateDraft({ findings: draft.findings.filter((x) => x.id !== f.id) })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <p style={{ margin: '6px 0', color: 'var(--text-secondary)' }}>{f.description}</p>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                  {f.supportingEvidenceIds.length === 0 ? (
                    <span style={{ color: 'var(--accent-amber)', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <AlertTriangle size={12} /> No supporting evidence linked
                    </span>
                  ) : (
                    f.supportingEvidenceIds.map((evId) => (
                      <button
                        key={evId}
                        className="btn btn-sm mono"
                        onClick={() => onSelectEvidence(evId)}
                      >
                        {evId}
                      </button>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Containment & Unresolved Questions */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Containment & Remediation Steps</h2>
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }} className="no-print">
            <input
              aria-label="Containment step"
              className="input"
              style={{ flex: 1 }}
              placeholder="Add containment / remediation action..."
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
            />
            <button
              className="btn btn-sm"
              onClick={() => {
                if (!newStep.trim()) return;
                updateDraft({ containmentSteps: [...draft.containmentSteps, newStep.trim()] });
                setNewStep('');
              }}
            >
              Add
            </button>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {draft.containmentSteps.map((s, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>
                {s}
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Unresolved Questions</h2>
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }} className="no-print">
            <input
              aria-label="Unresolved question"
              className="input"
              style={{ flex: 1 }}
              placeholder="Record open question or gap..."
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
            />
            <button
              className="btn btn-sm"
              onClick={() => {
                if (!newQuestion.trim()) return;
                updateDraft({
                  unresolvedQuestions: [...draft.unresolvedQuestions, newQuestion.trim()],
                });
                setNewQuestion('');
              }}
            >
              Add
            </button>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {draft.unresolvedQuestions.map((q, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>
                {q}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
