import { useState, useEffect, useMemo } from 'react';
import { Pin, Layers, List } from 'lucide-react';
import { api } from '../api.js';
import type {
  CaseDetail,
  TimelineEvent,
  TimelinePin,
  TriageLevel,
} from '../../shared/types.js';

interface EventTimelineProps {
  caseDetail: CaseDetail;
  timelinePins: TimelinePin[];
  highlightedEvidenceId?: string | null;
  onSelectEvidence: (evidenceId: string) => void;
  onToggleTimelinePin: (event: TimelineEvent) => void;
}

const TRIAGE_BORDER: Record<TriageLevel, string> = {
  alert: 'var(--accent-red)',
  anomalous: 'var(--accent-amber)',
  routine: 'var(--border-strong)',
};

export function EventTimeline({
  caseDetail,
  timelinePins,
  highlightedEvidenceId,
  onSelectEvidence,
  onToggleTimelinePin,
}: EventTimelineProps) {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [hostFilter, setHostFilter] = useState('');
  const [triageFilter, setTriageFilter] = useState('');
  const [groupByHour, setGroupByHour] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getTimeline(caseDetail.id)
      .then((res) => {
        if (active) setEvents(res.events);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [caseDetail.id]);

  const pinnedSet = useMemo(
    () => new Set(timelinePins.map((p) => p.evidenceId)),
    [timelinePins]
  );

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      if (sourceFilter && ev.source !== sourceFilter) return false;
      if (severityFilter && ev.severity !== severityFilter) return false;
      if (hostFilter && ev.host !== hostFilter) return false;
      if (triageFilter && ev.triageLevel !== triageFilter) return false;
      return true;
    });
  }, [events, sourceFilter, severityFilter, hostFilter, triageFilter]);

  const grouped = useMemo(() => {
    if (!groupByHour) return [['All Chronological Events', filtered] as const];
    const map = new Map<string, TimelineEvent[]>();
    for (const ev of filtered) {
      const hourBucket = `${ev.timestamp.slice(0, 13)}:00Z`;
      const arr = map.get(hourBucket) || [];
      arr.push(ev);
      map.set(hourBucket, arr);
    }
    return Array.from(map.entries());
  }, [filtered, groupByHour]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="section-title">Event Timeline</h1>
          <p className="section-subtitle">
            Deterministic chronological sequence derived from {events.length} case evidence records.
          </p>
        </div>
        <button className="btn btn-sm" onClick={() => setGroupByHour((g) => !g)}>
          {groupByHour ? <List size={13} /> : <Layers size={13} />}
          {groupByHour ? 'Flat View' : 'Group by Hour'}
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <select
          aria-label="Timeline source filter"
          className="select"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
        >
          <option value="">All Sources</option>
          <option value="auth">auth</option>
          <option value="network">network</option>
          <option value="endpoint">endpoint</option>
          <option value="file">file</option>
          <option value="email">email</option>
          <option value="cloud">cloud</option>
        </select>
        <select
          aria-label="Timeline severity filter"
          className="select"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
        >
          <option value="">All Severities</option>
          <option value="critical">critical</option>
          <option value="high">high</option>
          <option value="medium">medium</option>
          <option value="low">low</option>
          <option value="info">info</option>
        </select>
        <select
          aria-label="Timeline host filter"
          className="select"
          value={hostFilter}
          onChange={(e) => setHostFilter(e.target.value)}
        >
          <option value="">All Hosts</option>
          {caseDetail.assets.map((a) => (
            <option key={a.id} value={a.hostname}>
              {a.hostname}
            </option>
          ))}
        </select>
        <select
          aria-label="Timeline signal filter"
          className="select"
          value={triageFilter}
          onChange={(e) => setTriageFilter(e.target.value)}
        >
          <option value="">All Signals</option>
          <option value="alert">Alert Signal</option>
          <option value="anomalous">Anomalous</option>
          <option value="routine">Routine</option>
        </select>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-secondary)' }}>
          Pinned to sequence: <span className="mono">{timelinePins.length}</span>
        </span>
      </div>

      {loading ? (
        <div className="panel" style={{ color: 'var(--text-muted)' }}>Loading timeline...</div>
      ) : filtered.length === 0 ? (
        <div className="panel" style={{ color: 'var(--text-muted)' }}>
          No timeline events match the selected filters.
        </div>
      ) : (
        grouped.map(([groupLabel, items]) => (
          <div key={groupLabel} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {groupByHour && (
              <div
                className="mono"
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: 'var(--accent-blue)',
                  padding: '4px 0',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                {groupLabel} ({items.length})
              </div>
            )}
            {items.map((ev) => {
              const isPinned = pinnedSet.has(ev.evidenceId);
              const isHighlighted = highlightedEvidenceId === ev.evidenceId;
              return (
                <div
                  key={ev.id}
                  className="panel"
                  style={{
                    padding: '10px 14px',
                    borderLeft: `3px solid ${TRIAGE_BORDER[ev.triageLevel]}`,
                    background: isHighlighted ? 'rgba(88, 166, 255, 0.08)' : undefined,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    cursor: 'pointer',
                  }}
                  onClick={() => onSelectEvidence(ev.evidenceId)}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {ev.timestamp}
                      </span>
                      <span className="mono" style={{ fontWeight: 600, color: 'var(--accent-blue)' }}>
                        {ev.evidenceId}
                      </span>
                      <span className={`badge badge-${ev.severity}`}>{ev.severity}</span>
                      <span className="badge badge-info">{ev.source}</span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {ev.host}
                        {ev.user ? ` · ${ev.user}` : ''}
                      </span>
                    </div>
                    <div style={{ marginTop: 4, fontWeight: 500 }}>{ev.summary}</div>
                  </div>
                  <button
                    className={`btn btn-sm ${isPinned ? 'btn-primary' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleTimelinePin(ev);
                    }}
                    title={isPinned ? 'Unpin from timeline' : 'Pin to timeline'}
                  >
                    <Pin size={12} />
                    {isPinned ? 'Pinned' : 'Pin'}
                  </button>
                </div>
              );
            })}
          </div>
        ))
      )}
    </div>
  );
}
