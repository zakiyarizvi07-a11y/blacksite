import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Terminal,
  HelpCircle,
  ArrowUpDown,
  Pin,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api } from '../api.js';
import { QUERY_LANGUAGE_DOCS } from '../../shared/queryEngine.js';
import type {
  CaseDetail,
  EvidenceAnnotation,
  EvidenceClassification,
  EvidenceRecord,
} from '../../shared/types.js';

interface EvidenceExplorerProps {
  caseDetail: CaseDetail;
  annotations: Record<string, EvidenceAnnotation>;
  selectedEvidenceId: string | null;
  initialQuery?: string;
  onSelectEvidence: (evidenceId: string) => void;
  onUpdateAnnotation: (
    evidenceId: string,
    patch: Partial<Pick<EvidenceAnnotation, 'pinned' | 'classification' | 'note'>>
  ) => void;
}

export function EvidenceExplorer({
  caseDetail,
  annotations,
  selectedEvidenceId,
  initialQuery = '',
  onSelectEvidence,
  onUpdateAnnotation,
}: EvidenceExplorerProps) {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [severity, setSeverity] = useState('');
  const [host, setHost] = useState('');
  const [triageFilter, setTriageFilter] = useState<'all' | 'pinned' | EvidenceClassification>('all');
  const [sortBy, setSortBy] = useState<'timestamp' | 'severity' | 'source' | 'host' | 'eventType'>('timestamp');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [records, setRecords] = useState<EvidenceRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [executionMs, setExecutionMs] = useState<number | null>(null);
  const [queryError, setQueryError] = useState<{ message: string; suggestion?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDocs, setShowDocs] = useState(false);

  useEffect(() => {
    setQueryInput(initialQuery);
    setActiveQuery(initialQuery);
    setPage(1);
  }, [initialQuery, caseDetail.id]);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    setQueryError(null);
    try {
      const res = await api.queryEvidence(caseDetail.id, {
        q: activeQuery || undefined,
        search: search || undefined,
        source: source || undefined,
        severity: severity || undefined,
        host: host || undefined,
        sortBy,
        sortDir,
        page,
        pageSize,
      });
      setRecords(res.records);
      setTotal(res.total);
      setExecutionMs(res.executionMs);
    } catch (err) {
      const e = err as Error & { payload?: { queryError?: { message: string; suggestion?: string } } };
      if (e.payload?.queryError) {
        setQueryError(e.payload.queryError);
        setRecords([]);
        setTotal(0);
      } else {
        setQueryError({ message: e.message });
      }
    } finally {
      setLoading(false);
    }
  }, [caseDetail.id, activeQuery, search, source, severity, host, sortBy, sortDir, page]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const handleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const displayedRecords = records.filter((r) => {
    if (triageFilter === 'all') return true;
    const ann = annotations[r.id];
    if (triageFilter === 'pinned') return Boolean(ann?.pinned);
    const cls = ann?.classification ?? 'unreviewed';
    return cls === triageFilter;
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="section-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="section-title">Evidence Explorer</h1>
          <p className="section-subtitle">
            Query, filter, and inspect raw logs and structured forensic artifacts for {caseDetail.id}.
          </p>
        </div>
        <button className="btn btn-sm" onClick={() => setShowDocs((s) => !s)}>
          <HelpCircle size={13} />
          Query Syntax
        </button>
      </div>

      {/* Investigation Query Language Bar */}
      <div className="panel" style={{ padding: 12 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setActiveQuery(queryInput);
          }}
          style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
        >
          <div style={{ position: 'relative', flex: 1, minWidth: 260, display: 'flex', alignItems: 'center' }}>
            <Terminal
              size={14}
              color="var(--accent-blue)"
              style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}
            />
            <input
              aria-label="Investigation Query"
              className="input mono"
              style={{ width: '100%', paddingLeft: 32 }}
              placeholder='e.g. source:auth AND result:failed OR host:FILE-SRV-02'
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Run Query
          </button>
          {(activeQuery || queryInput) && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setQueryInput('');
                setActiveQuery('');
                setQueryError(null);
                setPage(1);
              }}
            >
              Clear
            </button>
          )}
        </form>

        {queryError && (
          <div
            role="alert"
            style={{
              marginTop: 10,
              padding: '8px 10px',
              borderRadius: 5,
              background: 'rgba(248, 81, 73, 0.1)',
              border: '1px solid rgba(248, 81, 73, 0.35)',
              color: '#ff938d',
              fontSize: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <AlertTriangle size={14} />
              Query Syntax Error: {queryError.message}
            </div>
            {queryError.suggestion && (
              <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>
                Suggestion: {queryError.suggestion}
              </div>
            )}
          </div>
        )}

        {showDocs && (
          <div
            style={{
              marginTop: 10,
              padding: 10,
              borderRadius: 5,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 6 }}>
              BLACKSITE Investigation Query Language (IQL)
            </div>
            <div style={{ color: 'var(--text-secondary)', marginBottom: 6 }}>
              <strong>Fields:</strong>{' '}
              <span className="mono">{QUERY_LANGUAGE_DOCS.fields.join(', ')}</span>
            </div>
            <div style={{ color: 'var(--text-secondary)', marginBottom: 6 }}>
              <strong>Operators:</strong>{' '}
              <span className="mono">{QUERY_LANGUAGE_DOCS.operators.join('  ')}</span> ·{' '}
              <strong>Boolean:</strong>{' '}
              <span className="mono">{QUERY_LANGUAGE_DOCS.booleanOperators.join('  ')}</span> ·{' '}
              <strong>Quoting:</strong> wrap values with spaces or colons in <span className="mono">"..."</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {QUERY_LANGUAGE_DOCS.examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="btn btn-sm mono"
                  onClick={() => {
                    setQueryInput(ex);
                    setActiveQuery(ex);
                    setPage(1);
                  }}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Facet Filters */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', minWidth: 200, flex: 1 }}>
          <Search
            size={13}
            color="var(--text-muted)"
            style={{ position: 'absolute', left: 9, top: 9 }}
          />
          <input
            aria-label="Search evidence"
            className="input"
            style={{ width: '100%', paddingLeft: 28 }}
            placeholder="Filter text (IP, hash, user, summary)..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <select
          aria-label="Filter by source"
          className="select"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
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
          aria-label="Filter by severity"
          className="select"
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Severities</option>
          <option value="critical">critical</option>
          <option value="high">high</option>
          <option value="medium">medium</option>
          <option value="low">low</option>
          <option value="info">info</option>
        </select>

        <select
          aria-label="Filter by host"
          className="select"
          value={host}
          onChange={(e) => {
            setHost(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Hosts</option>
          {caseDetail.assets.map((a) => (
            <option key={a.id} value={a.hostname}>
              {a.hostname}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by triage status"
          className="select"
          value={triageFilter}
          onChange={(e) => setTriageFilter(e.target.value as typeof triageFilter)}
        >
          <option value="all">All Triage</option>
          <option value="pinned">Pinned Only</option>
          <option value="relevant">Relevant</option>
          <option value="irrelevant">Irrelevant</option>
          <option value="inconclusive">Inconclusive</option>
          <option value="unreviewed">Unreviewed</option>
        </select>
      </div>

      {/* Status bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 12,
          color: 'var(--text-secondary)',
        }}
      >
        <div>
          {loading ? (
            'Executing query...'
          ) : (
            <>
              Showing <span className="mono">{displayedRecords.length}</span> of{' '}
              <span className="mono">{total}</span> matching records
              {executionMs !== null && (
                <span className="mono" style={{ color: 'var(--text-muted)' }}>
                  {' '}
                  ({executionMs} ms)
                </span>
              )}
            </>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="btn btn-sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={13} />
          </button>
          <span className="mono">
            Page {page} / {totalPages}
          </span>
          <button
            className="btn btn-sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th onClick={() => handleSort('timestamp')} style={{ cursor: 'pointer' }}>
                Timestamp <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
              </th>
              <th onClick={() => handleSort('source')} style={{ cursor: 'pointer' }}>
                Source
              </th>
              <th onClick={() => handleSort('severity')} style={{ cursor: 'pointer' }}>
                Severity
              </th>
              <th onClick={() => handleSort('host')} style={{ cursor: 'pointer' }}>
                Host
              </th>
              <th>User</th>
              <th>Summary</th>
              <th>Triage</th>
            </tr>
          </thead>
          <tbody>
            {displayedRecords.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                  No evidence records matched the current query and filters.
                </td>
              </tr>
            ) : (
              displayedRecords.map((rec) => {
                const ann = annotations[rec.id];
                const isSelected = rec.id === selectedEvidenceId;
                return (
                  <tr
                    key={rec.id}
                    className={isSelected ? 'selected-row' : undefined}
                    onClick={() => onSelectEvidence(rec.id)}
                  >
                    <td className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {ann?.pinned && (
                        <Pin
                          size={11}
                          color="var(--accent-blue)"
                          style={{ marginRight: 4, verticalAlign: 'middle' }}
                        />
                      )}
                      {rec.id}
                    </td>
                    <td className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {rec.timestamp.replace('T', ' ').replace('Z', 'Z')}
                    </td>
                    <td className="mono">{rec.source}</td>
                    <td>
                      <span className={`badge badge-${rec.severity}`}>{rec.severity}</span>
                    </td>
                    <td className="mono">{rec.host}</td>
                    <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {rec.user || '—'}
                    </td>
                    <td>{rec.summary}</td>
                    <td>
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className={`btn btn-sm ${ann?.classification === 'relevant' ? 'btn-primary' : ''}`}
                          title="Mark Relevant"
                          aria-label={`Mark ${rec.id} relevant`}
                          style={{ padding: '2px 5px' }}
                          onClick={() =>
                            onUpdateAnnotation(rec.id, {
                              classification:
                                ann?.classification === 'relevant' ? 'unreviewed' : 'relevant',
                            })
                          }
                        >
                          <CheckCircle2 size={12} color="var(--accent-green)" />
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${ann?.classification === 'irrelevant' ? 'btn-primary' : ''}`}
                          title="Mark Irrelevant"
                          aria-label={`Mark ${rec.id} irrelevant`}
                          style={{ padding: '2px 5px' }}
                          onClick={() =>
                            onUpdateAnnotation(rec.id, {
                              classification:
                                ann?.classification === 'irrelevant' ? 'unreviewed' : 'irrelevant',
                            })
                          }
                        >
                          <XCircle size={12} color="var(--text-muted)" />
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${ann?.pinned ? 'btn-primary' : ''}`}
                          title="Pin Evidence"
                          aria-label={`Pin ${rec.id}`}
                          style={{ padding: '2px 5px' }}
                          onClick={() => onUpdateAnnotation(rec.id, { pinned: !ann?.pinned })}
                        >
                          <Pin size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}