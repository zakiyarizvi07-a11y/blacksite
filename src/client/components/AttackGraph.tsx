import { useState, useEffect, useMemo } from 'react';
import { ZoomIn, ZoomOut, Maximize2, List, Network } from 'lucide-react';
import { api } from '../api.js';
import type {
  AttackGraphData,
  CaseDetail,
  GraphEdge,
  GraphNode,
  GraphNodeType,
} from '../../shared/types.js';

interface AttackGraphProps {
  caseDetail: CaseDetail;
  selectedNodeId: string | null;
  onSelectGraphNode: (node: GraphNode, edges: GraphEdge[]) => void;
  onSelectEvidence: (evidenceId: string) => void;
}

const NODE_COLORS: Record<GraphNodeType, string> = {
  external: '#f85149',
  ip: '#d29922',
  user: '#58a6ff',
  host: '#3fb950',
  process: '#a371f7',
  file: '#8b949e',
};

const TYPE_COLUMN: Record<GraphNodeType, number> = {
  external: 0,
  ip: 1,
  user: 2,
  host: 3,
  process: 4,
  file: 5,
};

export function AttackGraph({
  caseDetail,
  selectedNodeId,
  onSelectGraphNode,
  onSelectEvidence,
}: AttackGraphProps) {
  const [graph, setGraph] = useState<AttackGraphData>({
    nodes: [],
    edges: [],
    disconnectedNodeIds: [],
  });
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 20, y: 20 });
  const [dragging, setDragging] = useState<{ x: number; y: number } | null>(null);
  const [listFilter, setListFilter] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getGraph(caseDetail.id)
      .then((data) => {
        if (active) setGraph(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [caseDetail.id]);

  // Deterministic layered coordinates
  const layout = useMemo(() => {
    const columns = new Map<number, GraphNode[]>();
    for (const node of graph.nodes) {
      const col = TYPE_COLUMN[node.type] ?? 3;
      const arr = columns.get(col) || [];
      arr.push(node);
      columns.set(col, arr);
    }

    const positions = new Map<string, { x: number; y: number }>();
    const activeCols = Array.from(columns.keys()).sort((a, b) => a - b);
    const colSpacing = 210;
    const rowSpacing = 84;

    activeCols.forEach((colKey, colIdx) => {
      const colNodes = columns.get(colKey)!.sort((a, b) => a.label.localeCompare(b.label));
      colNodes.forEach((n, rowIdx) => {
        positions.set(n.id, {
          x: 90 + colIdx * colSpacing,
          y: 60 + rowIdx * rowSpacing,
        });
      });
    });

    const maxRows = Math.max(1, ...Array.from(columns.values()).map((c) => c.length));
    const width = Math.max(760, activeCols.length * colSpacing + 120);
    const height = Math.max(420, maxRows * rowSpacing + 80);

    return { positions, width, height };
  }, [graph.nodes]);

  const neighborSet = useMemo(() => {
    if (!selectedNodeId) return null;
    const set = new Set<string>([selectedNodeId]);
    for (const e of graph.edges) {
      if (e.source === selectedNodeId) set.add(e.target);
      if (e.target === selectedNodeId) set.add(e.source);
    }
    return set;
  }, [selectedNodeId, graph.edges]);

  const fitToView = () => {
    setZoom(1);
    setPan({ x: 20, y: 20 });
  };

  const filteredEdges = useMemo(() => {
    if (!listFilter.trim()) return graph.edges;
    const q = listFilter.toLowerCase();
    return graph.edges.filter(
      (e) =>
        e.source.toLowerCase().includes(q) ||
        e.target.toLowerCase().includes(q) ||
        e.label.toLowerCase().includes(q)
    );
  }, [graph.edges, listFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="section-title">Attack Graph</h1>
          <p className="section-subtitle">
            Data-driven entity relationships ({graph.nodes.length} nodes, {graph.edges.length} edges).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`btn btn-sm ${viewMode === 'graph' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('graph')}
          >
            <Network size={13} />
            Graph View
          </button>
          <button
            className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <List size={13} />
            List View
          </button>
        </div>
      </div>

      {/* Legend */}
      <div
        className="panel"
        style={{ padding: '8px 12px', display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}
      >
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>LEGEND:</span>
        {(Object.entries(NODE_COLORS) as Array<[GraphNodeType, string]>).map(([type, color]) => (
          <span key={type} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: color,
                display: 'inline-block',
              }}
            />
            <span className="mono">{type}</span>
          </span>
        ))}
        {viewMode === 'graph' && (
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))} aria-label="Zoom in">
              <ZoomIn size={13} />
            </button>
            <button className="btn btn-sm" onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))} aria-label="Zoom out">
              <ZoomOut size={13} />
            </button>
            <button className="btn btn-sm" onClick={fitToView} aria-label="Fit to view">
              <Maximize2 size={13} />
              Fit
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="panel" style={{ color: 'var(--text-muted)' }}>Building attack graph...</div>
      ) : viewMode === 'list' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input
            aria-label="Filter graph relationships"
            className="input"
            placeholder="Filter relationships by entity or action..."
            value={listFilter}
            onChange={(e) => setListFilter(e.target.value)}
          />
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Source Entity</th>
                  <th>Relationship</th>
                  <th>Target Entity</th>
                  <th>Count</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {filteredEdges.map((edge) => (
                  <tr key={edge.id}>
                    <td className="mono">{edge.source}</td>
                    <td style={{ color: 'var(--accent-blue)' }}>{edge.label}</td>
                    <td className="mono">{edge.target}</td>
                    <td className="mono">{edge.count}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {edge.evidenceIds.map((evId) => (
                          <button
                            key={evId}
                            className="btn btn-sm mono"
                            onClick={() => onSelectEvidence(evId)}
                          >
                            {evId}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div
          className="panel"
          style={{
            padding: 0,
            overflow: 'hidden',
            height: 520,
            position: 'relative',
            background: '#090c11',
            cursor: dragging ? 'grabbing' : 'grab',
          }}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).tagName === 'svg' || (e.target as HTMLElement).dataset.bg) {
              setDragging({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            }
          }}
          onMouseMove={(e) => {
            if (dragging) {
              setPan({ x: e.clientX - dragging.x, y: e.clientY - dragging.y });
            }
          }}
          onMouseUp={() => setDragging(null)}
          onMouseLeave={() => setDragging(null)}
        >
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            role="img"
            aria-label="Interactive Attack Graph"
          >
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="18"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#4c5b78" />
              </marker>
            </defs>

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Edges */}
              {graph.edges.map((edge) => {
                const s = layout.positions.get(edge.source);
                const t = layout.positions.get(edge.target);
                if (!s || !t) return null;
                const isNeighbor =
                  !neighborSet ||
                  (neighborSet.has(edge.source) && neighborSet.has(edge.target) &&
                    (edge.source === selectedNodeId || edge.target === selectedNodeId));
                const midX = (s.x + t.x) / 2;
                const midY = (s.y + t.y) / 2 - 8;
                return (
                  <g key={edge.id} opacity={isNeighbor ? 1 : 0.18}>
                    <line
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={isNeighbor && selectedNodeId ? '#58a6ff' : '#3a465e'}
                      strokeWidth={isNeighbor && selectedNodeId ? 2 : 1.3}
                      markerEnd="url(#arrow)"
                    />
                    <text
                      x={midX}
                      y={midY}
                      textAnchor="middle"
                      fill="#8b949e"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                    >
                      {edge.label}
                    </text>
                  </g>
                );
              })}

              {/* Nodes */}
              {graph.nodes.map((node) => {
                const pos = layout.positions.get(node.id);
                if (!pos) return null;
                const isSelected = node.id === selectedNodeId;
                const isDimmed = neighborSet && !neighborSet.has(node.id);
                const color = NODE_COLORS[node.type] || '#8b949e';

                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    opacity={isDimmed ? 0.25 : 1}
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectGraphNode(node, graph.edges);
                    }}
                  >
                    <circle
                      r={isSelected ? 19 : 15}
                      fill="#131924"
                      stroke={isSelected ? '#ffffff' : color}
                      strokeWidth={isSelected ? 2.5 : 2}
                    />
                    <text
                      y="3"
                      textAnchor="middle"
                      fill={color}
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {node.type.slice(0, 3).toUpperCase()}
                    </text>
                    <text
                      y="28"
                      textAnchor="middle"
                      fill="#e6edf3"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                    >
                      {node.label.length > 22 ? `${node.label.slice(0, 20)}..` : node.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      )}
    </div>
  );
}
