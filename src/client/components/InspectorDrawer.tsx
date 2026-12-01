import { useState, useEffect } from 'react';
import { X, Pin, Link2, Clock, CheckCircle2, XCircle, HelpCircle } from 'lucide-react';
import type {
  EvidenceAnnotation,
  EvidenceClassification,
  EvidenceRecord,
  GraphEdge,
  GraphNode,
} from '../../shared/types.js';

interface InspectorDrawerProps {
  selectedEvidence: EvidenceRecord | null;
  relatedEvidence: EvidenceRecord[];
  annotation?: EvidenceAnnotation;
  selectedGraphNode: GraphNode | null;
  graphEdges: GraphEdge[];
  onClose: () => void;
  onSelectEvidence: (evidenceId: string) => void;
  onUpdateAnnotation: (
    evidenceId: string,
    patch: Partial<Pick<EvidenceAnnotation, 'pinned' | 'classification' | 'note'>>
  ) => void;
  onJumpToTimeline: (evidenceId: string) => void;
}

export function InspectorDrawer({
  selectedEvidence,
  relatedEvidence,
  annotation,
  selectedGraphNode,
  graphEdges,
  onClose,
  onSelectEvidence,
  onUpdateAnnotation,
  onJumpToTimeline,
}: InspectorDrawerProps) {
  const [noteDraft, setNoteDraft] = useState(annotation?.note ?? '');

  useEffect(() => {
    setNoteDraft(annotation?.note ?? '');
  }, [selectedEvidence?.id, annotation?.note]);

  if (!selectedEvidence && !selectedGraphNode) return null;

  if (selectedGraphNode && !selectedEvidence) {
    const connectedEdges = graphEdges.filter(
      (e) => e.source === selectedGraphNode.id || e.target === selectedGraphNode.id
    );
    return (
      <aside className="inspector-drawer" aria-label="Entity Details">
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Graph Entity ({selectedGraphNode.type})
            </div>
            <h3 className="panel-title mono" style={{ marginTop: 2 }}>
              {selectedGraphNode.label}
            </h3>
          </div>
          <button className="btn btn-sm" onClick={onClose} aria-label="Close details panel">
            <X size={14} />
          </button>
        </div>

        <div className="panel" style={{ padding: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Events</span>
            <span className="mono">{selectedGraphNode.eventCount}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Max Severity</span>
            <span className={`badge badge-${selectedGraphNode.maxSeverity}`}>
              {selectedGraphNode.maxSeverity}
            </span>
          </div>
          {selectedGraphNode.sublabel && (
            <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--text-muted)' }}>
              {selectedGraphNode.sublabel}
            </div>
          )}
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            Relationships ({connectedEdges.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {connectedEdges.map((edge) => (
              <div
                key={edge.id}
                className="panel"
                style={{ padding: '8px 10px', fontSize: 12 }}
              >
                <div className="mono" style={{ fontSize: 11, color: 'var(--accent-blue)' }}>
                  {edge.source} → {edge.label} → {edge.target}
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 3 }}>
                  {edge.count} event(s) · {edge.firstSeen}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            Linked Evidence ({selectedGraphNode.evidenceIds.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {selectedGraphNode.evidenceIds.map((evId) => (
              <div key={evId} style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-sm"
                  style={{ flex: 1, justifyContent: 'flex-start' }}
                  onClick={() => onSelectEvidence(evId)}
                >
                  <span className="mono">{evId}</span>
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => onJumpToTimeline(evId)}
                  title="Jump to timeline"
                >
                  <Clock size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </aside>
    );
  }

  if (!selectedEvidence) return null;

  const classification: EvidenceClassification = annotation?.classification ?? 'unreviewed';
  const pinned = annotation?.pinned ?? false;

  return (
    <aside className="inspector-drawer" aria-label="Evidence Inspector">
      <div className="panel-header" style={{ marginBottom: 0 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-blue)' }}>
              {selectedEvidence.id}
            </span>
            <span className={`badge badge-${selectedEvidence.severity}`}>
              {selectedEvidence.severity}
            </span>
          </div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {selectedEvidence.timestamp}
          </div>
        </div>
        <button className="btn btn-sm" onClick={onClose} aria-label="Close details panel">
          <X size={14} />
        </button>
      </div>

      <div style={{ fontSize: 13, fontWeight: 500 }}>{selectedEvidence.summary}</div>

      {/* Investigator Triage Actions */}
      <div className="panel" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
            Investigator Triage
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`btn btn-sm ${pinned ? 'btn-primary' : ''}`}
              onClick={() => onUpdateAnnotation(selectedEvidence.id, { pinned: !pinned })}
            >
              <Pin size={12} />
              {pinned ? 'Pinned' : 'Pin'}
            </button>
            <button
              className="btn btn-sm"
              onClick={() => onJumpToTimeline(selectedEvidence.id)}
              title="View in Timeline"
            >
              <Clock size={12} />
              Timeline
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            className={`btn btn-sm ${classification === 'relevant' ? 'btn-primary' : ''}`}
            onClick={() =>
              onUpdateAnnotation(selectedEvidence.id, {
                classification: classification === 'relevant' ? 'unreviewed' : 'relevant',
              })
            }
          >
            <CheckCircle2 size={12} color="var(--accent-green)" />
            Relevant
          </button>
          <button
            className={`btn btn-sm ${classification === 'irrelevant' ? 'btn-primary' : ''}`}
            onClick={() =>
              onUpdateAnnotation(selectedEvidence.id, {
                classification: classification === 'irrelevant' ? 'unreviewed' : 'irrelevant',
              })
            }
          >
            <XCircle size={12} color="var(--text-muted)" />
            Irrelevant
          </button>
          <button
            className={`btn btn-sm ${classification === 'inconclusive' ? 'btn-primary' : ''}`}
            onClick={() =>
              onUpdateAnnotation(selectedEvidence.id, {
                classification: classification === 'inconclusive' ? 'unreviewed' : 'inconclusive',
              })
            }
          >
            <HelpCircle size={12} color="var(--accent-amber)" />
            Inconclusive
          </button>
        </div>

        <div>
          <label
            htmlFor="inspector-note"
            style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}
          >
            Investigator Note
          </label>
          <textarea
            id="inspector-note"
            className="textarea"
            rows={3}
            placeholder="Record why this evidence matters or why it is benign..."
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onBlur={() => {
              if (noteDraft !== (annotation?.note ?? '')) {
                onUpdateAnnotation(selectedEvidence.id, { note: noteDraft });
              }
            }}
          />
        </div>
      </div>

      {/* Structured Fields */}
      <div className="panel" style={{ padding: 10, fontSize: 12 }}>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
          Structured Metadata
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '105px 1fr', gap: '4px 8px' }}>
          <span style={{ color: 'var(--text-muted)' }}>Source</span>
          <span className="mono">{selectedEvidence.source}</span>
          <span style={{ color: 'var(--text-muted)' }}>Event Type</span>
          <span className="mono">{selectedEvidence.eventType}</span>
          <span style={{ color: 'var(--text-muted)' }}>Host</span>
          <span className="mono">{selectedEvidence.host}</span>
          {selectedEvidence.user && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>User</span>
              <span className="mono">{selectedEvidence.user}</span>
            </>
          )}
          {selectedEvidence.sourceIp && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>Source IP</span>
              <span className="mono">{selectedEvidence.sourceIp}</span>
            </>
          )}
          {selectedEvidence.destinationIp && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>Dest IP</span>
              <span className="mono">{selectedEvidence.destinationIp}</span>
            </>
          )}
          {selectedEvidence.processName && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>Process</span>
              <span className="mono">{selectedEvidence.processName}</span>
            </>
          )}
          {selectedEvidence.filePath && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>File</span>
              <span className="mono" style={{ wordBreak: 'break-all' }}>{selectedEvidence.filePath}</span>
            </>
          )}
          {selectedEvidence.sha256 && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>SHA-256</span>
              <span className="mono" style={{ wordBreak: 'break-all', fontSize: 11 }}>
                {selectedEvidence.sha256}
              </span>
            </>
          )}
          {selectedEvidence.result && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>Result</span>
              <span className="mono">{selectedEvidence.result}</span>
            </>
          )}
          {Object.entries(selectedEvidence.metadata).map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <span style={{ color: 'var(--text-muted)' }}>{k}</span>
              <span className="mono">{String(v)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Raw Log */}
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
          Raw Log Entry
        </div>
        <div className="raw-log-box">{selectedEvidence.rawLog}</div>
      </div>

      {/* Related Evidence */}
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
          Related Evidence ({relatedEvidence.length})
        </div>
        {relatedEvidence.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>No directly linked records.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {relatedEvidence.map((rel) => (
              <button
                key={rel.id}
                className="panel"
                style={{
                  padding: '8px 10px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  color: 'inherit',
                }}
                onClick={() => onSelectEvidence(rel.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Link2 size={12} color="var(--accent-blue)" />
                  <span className="mono" style={{ fontWeight: 600, color: 'var(--accent-blue)' }}>
                    {rel.id}
                  </span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {rel.timestamp}
                  </span>
                </div>
                <div style={{ fontSize: 12, marginTop: 3, color: 'var(--text-secondary)' }}>
                  {rel.summary}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
