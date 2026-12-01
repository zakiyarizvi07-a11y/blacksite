import { useState, useEffect } from 'react';
import { Plus, Trash2, CheckSquare, Square } from 'lucide-react';
import { api } from '../api.js';
import type {
  CaseDetail,
  ConclusionStatus,
  EvidenceRecord,
  Hypothesis,
  InvestigationState,
} from '../../shared/types.js';

interface InvestigationWorkspaceProps {
  caseDetail: CaseDetail;
  investigation: InvestigationState;
  onUpdateInvestigation: (patch: Partial<InvestigationState>) => void;
  onSelectEvidence: (evidenceId: string) => void;
}

export function InvestigationWorkspace({
  caseDetail,
  investigation,
  onUpdateInvestigation,
  onSelectEvidence,
}: InvestigationWorkspaceProps) {
  const [allEvidence, setAllEvidence] = useState<EvidenceRecord[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newObservation, setNewObservation] = useState('');
  const [newInterpretation, setNewInterpretation] = useState('');
  const [newStatus, setNewStatus] = useState<ConclusionStatus>('probable');
  const [newConfidence, setNewConfidence] = useState(70);
  const [newSupporting, setNewSupporting] = useState<string[]>([]);
  const [newContradicting, setNewContradicting] = useState<string[]>([]);
  const [newQuestion, setNewQuestion] = useState('');

  useEffect(() => {
    api.queryEvidence(caseDetail.id, { pageSize: 200 }).then((res) => {
      setAllEvidence(res.records);
    });
  }, [caseDetail.id]);

  const toggleAsset = (hostname: string) => {
    const current = new Set(investigation.identifiedAssetIds);
    if (current.has(hostname)) current.delete(hostname);
    else current.add(hostname);
    const arr = Array.from(current);
    onUpdateInvestigation({
      identifiedAssetIds: arr,
      reportDraft: { ...investigation.reportDraft, affectedAssets: arr },
    });
  };

  const toggleUser = (username: string) => {
    const current = new Set(investigation.identifiedUserIds);
    if (current.has(username)) current.delete(username);
    else current.add(username);
    const arr = Array.from(current);
    onUpdateInvestigation({
      identifiedUserIds: arr,
      reportDraft: { ...investigation.reportDraft, affectedIdentities: arr },
    });
  };

  const handleAddHypothesis = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const hyp: Hypothesis = {
      id: `HYP-${Date.now().toString(36).toUpperCase()}`,
      title: newTitle.trim(),
      observation: newObservation.trim(),
      interpretation: newInterpretation.trim(),
      status: newStatus,
      confidence: newConfidence,
      supportingEvidenceIds: newSupporting,
      contradictingEvidenceIds: newContradicting,
      unresolvedQuestions: newQuestion.trim() ? [newQuestion.trim()] : [],
      updatedAt: new Date().toISOString(),
    };
    onUpdateInvestigation({ hypotheses: [...investigation.hypotheses, hyp] });
    setNewTitle('');
    setNewObservation('');
    setNewInterpretation('');
    setNewSupporting([]);
    setNewContradicting([]);
    setNewQuestion('');
  };

  const deleteHypothesis = (id: string) => {
    onUpdateInvestigation({
      hypotheses: investigation.hypotheses.filter((h) => h.id !== id),
    });
  };

  const toggleEvidenceSelection = (list: string[], setList: (v: string[]) => void, id: string) => {
    if (list.includes(id)) setList(list.filter((x) => x !== id));
    else setList([...list, id]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="section-title">Investigation Workspace</h1>
          <p className="section-subtitle">
            Separate direct observations from interpretations, link evidence, and track affected entities.
          </p>
        </div>
      </div>

      {/* Affected Assets & Identities */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Suspected / Compromised Assets</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {caseDetail.assets.map((a) => {
              const checked = investigation.identifiedAssetIds.includes(a.hostname);
              return (
                <button
                  key={a.id}
                  type="button"
                  className="btn"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => toggleAsset(a.hostname)}
                >
                  {checked ? <CheckSquare size={14} color="var(--accent-green)" /> : <Square size={14} />}
                  <span className="mono">{a.hostname}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>({a.role})</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Suspected / Acting Identities</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {caseDetail.users.map((u) => {
              const checked = investigation.identifiedUserIds.includes(u.username);
              return (
                <button
                  key={u.id}
                  type="button"
                  className="btn"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => toggleUser(u.username)}
                >
                  {checked ? <CheckSquare size={14} color="var(--accent-green)" /> : <Square size={14} />}
                  <span className="mono">{u.username}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
                    ({u.displayName} · {u.department})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Create Hypothesis */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Record Investigative Hypothesis</h2>
        </div>
        <form onSubmit={handleAddHypothesis} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input
            aria-label="Hypothesis title"
            className="input"
            placeholder="Hypothesis title (e.g., Initial VPN compromise via MFA push fatigue)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            required
          />
          <div className="grid-2">
            <div>
              <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Direct Observation (What logs strictly show)
              </label>
              <textarea
                aria-label="Direct observation"
                className="textarea"
                placeholder="Observed 3 failed VPN logins followed by MFA push approval from 198.18.44.91..."
                value={newObservation}
                onChange={(e) => setNewObservation(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Interpretation / Assessment (What it means)
              </label>
              <textarea
                aria-label="Interpretation"
                className="textarea"
                placeholder="Indicates external attacker possessed valid password and abused MFA push fatigue..."
                value={newInterpretation}
                onChange={(e) => setNewInterpretation(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-3">
            <div>
              <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Conclusion Status
              </label>
              <select
                aria-label="Hypothesis status"
                className="select"
                style={{ width: '100%' }}
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as ConclusionStatus)}
              >
                <option value="confirmed">Confirmed</option>
                <option value="probable">Probable</option>
                <option value="inconclusive">Inconclusive</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Confidence ({newConfidence}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={newConfidence}
                onChange={(e) => setNewConfidence(Number(e.target.value))}
                style={{ width: '100%', marginTop: 6 }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Unresolved Question (optional)
              </label>
              <input
                className="input"
                style={{ width: '100%' }}
                placeholder="e.g., How was password obtained?"
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-2">
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Supporting Evidence ({newSupporting.length} selected)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 96, overflowY: 'auto' }}>
                {allEvidence.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className={`btn btn-sm mono ${newSupporting.includes(ev.id) ? 'btn-primary' : ''}`}
                    onClick={() => toggleEvidenceSelection(newSupporting, setNewSupporting, ev.id)}
                  >
                    {ev.id}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Contradicting / Caveat Evidence ({newContradicting.length} selected)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 96, overflowY: 'auto' }}>
                {allEvidence.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className={`btn btn-sm mono ${newContradicting.includes(ev.id) ? 'btn-danger' : ''}`}
                    onClick={() => toggleEvidenceSelection(newContradicting, setNewContradicting, ev.id)}
                  >
                    {ev.id}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <button type="submit" className="btn btn-primary">
              <Plus size={14} />
              Add Hypothesis
            </button>
          </div>
        </form>
      </div>

      {/* Existing Hypotheses */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {investigation.hypotheses.map((h) => (
          <div key={h.id} className="panel">
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ color: 'var(--text-muted)' }}>{h.id}</span>
                <strong>{h.title}</strong>
                <span className={`badge badge-${h.status === 'confirmed' ? 'relevant' : 'inconclusive'}`}>
                  {h.status} · {h.confidence}%
                </span>
              </div>
              <button
                className="btn btn-sm btn-danger"
                onClick={() => deleteHypothesis(h.id)}
                aria-label={`Delete hypothesis ${h.title}`}
              >
                <Trash2 size={12} />
              </button>
            </div>
            <div className="grid-2" style={{ fontSize: 12.5 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Observation
                </div>
                <p style={{ margin: '4px 0 0' }}>{h.observation || '—'}</p>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Interpretation
                </div>
                <p style={{ margin: '4px 0 0' }}>{h.interpretation || '—'}</p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              {h.supportingEvidenceIds.map((evId) => (
                <button
                  key={evId}
                  className="btn btn-sm mono"
                  onClick={() => onSelectEvidence(evId)}
                >
                  + {evId}
                </button>
              ))}
              {h.contradictingEvidenceIds.map((evId) => (
                <button
                  key={evId}
                  className="btn btn-sm btn-danger mono"
                  onClick={() => onSelectEvidence(evId)}
                >
                  - {evId}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
