import { Server, Users, Terminal, ArrowRight } from 'lucide-react';
import type { CaseDetail, InvestigationState } from '../../shared/types.js';

interface CaseOverviewProps {
  caseDetail: CaseDetail;
  investigation: InvestigationState;
  onRunSuggestedQuery: (query: string) => void;
  onNavigate: (tab: 'evidence' | 'timeline' | 'graph' | 'workspace' | 'report') => void;
}

export function CaseOverview({
  caseDetail,
  investigation,
  onRunSuggestedQuery,
  onNavigate,
}: CaseOverviewProps) {
  const reviewedCount = Object.values(investigation.annotations).filter(
    (a) => a.classification !== 'unreviewed'
  ).length;
  const pinnedCount = Object.values(investigation.annotations).filter((a) => a.pinned).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="section-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ color: 'var(--accent-blue)', fontWeight: 700 }}>
              {caseDetail.id}
            </span>
            <span className={`badge badge-${caseDetail.severity}`}>{caseDetail.severity}</span>
            <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              {caseDetail.timeframe}
            </span>
          </div>
          <h1 className="section-title" style={{ marginTop: 4 }}>
            {caseDetail.codeName}: {caseDetail.title}
          </h1>
          <p className="section-subtitle">{caseDetail.summary}</p>
        </div>
        <button className="btn btn-primary" onClick={() => onNavigate('evidence')}>
          Start Investigation
          <ArrowRight size={14} />
        </button>
      </div>

      {/* Simple 3-Step Guide */}
      <div className="panel" style={{ padding: '12px 16px' }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-blue)', marginBottom: 8 }}>
          HOW TO INVESTIGATE THIS CASE
        </div>
        <div className="grid-3" style={{ gap: 12, fontSize: 12.5 }}>
          <div>
            <strong>1. Triage Evidence</strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              Open <strong>Evidence Explorer</strong>, mark suspicious logs as <em>Relevant</em> and routine noise as <em>Irrelevant</em>.
            </div>
          </div>
          <div>
            <strong>2. Trace the Attack</strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              Pin key moments in <strong>Event Timeline</strong> and view connections in <strong>Attack Graph</strong>.
            </div>
          </div>
          <div>
            <strong>3. Submit Report</strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              Go to <strong>Findings & Report</strong>, click <em>Auto-Fill from Pinned Evidence</em>, review, and submit for your score.
            </div>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid-4">
        <div className="stat-card">
          <div className="stat-label">Evidence Records</div>
          <div className="stat-value">{caseDetail.evidenceCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Triaged / Pinned</div>
          <div className="stat-value">
            {reviewedCount} / {pinnedCount}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Hypotheses</div>
          <div className="stat-value">{investigation.hypotheses.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Timeline Pins</div>
          <div className="stat-value">{investigation.timelinePins.length}</div>
        </div>
      </div>

      {/* Objective + Starter Queries */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Investigation Objective</h2>
          </div>
          <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            {caseDetail.objective}
          </p>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Terminal size={14} color="var(--accent-blue)" />
              Suggested Investigation Queries
            </h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {caseDetail.suggestedQueries.map((q) => (
              <button
                key={q}
                className="btn btn-sm mono"
                onClick={() => onRunSuggestedQuery(q)}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Assets & Users */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Server size={14} color="var(--accent-blue)" />
              Environment Assets ({caseDetail.assets.length})
            </h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Hostname</th>
                  <th>IP</th>
                  <th>Role</th>
                  <th>Criticality</th>
                </tr>
              </thead>
              <tbody>
                {caseDetail.assets.map((a) => (
                  <tr key={a.id} onClick={() => onRunSuggestedQuery(`host:${a.hostname}`)}>
                    <td className="mono" style={{ fontWeight: 600 }}>{a.hostname}</td>
                    <td className="mono">{a.ip}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{a.role}</td>
                    <td>
                      <span className={`badge badge-${a.criticality}`}>{a.criticality}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Users size={14} color="var(--accent-blue)" />
              Directory Identities ({caseDetail.users.length})
            </h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Name / Dept</th>
                  <th>Privilege</th>
                </tr>
              </thead>
              <tbody>
                {caseDetail.users.map((u) => (
                  <tr key={u.id} onClick={() => onRunSuggestedQuery(`user:${u.username}`)}>
                    <td className="mono" style={{ fontWeight: 600 }}>{u.username}</td>
                    <td>
                      <div>{u.displayName}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {u.department} · {u.role}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-info">{u.privilegeLevel}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
