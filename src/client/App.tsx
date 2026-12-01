import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldAlert,
  LayoutDashboard,
  Database,
  Clock,
  Share2,
  ClipboardList,
  FileText,
  RotateCcw,
  Menu,
} from 'lucide-react';
import { api } from './api.js';
import { CaseOverview } from './components/CaseOverview.js';
import { EvidenceExplorer } from './components/EvidenceExplorer.js';
import { EventTimeline } from './components/EventTimeline.js';
import { AttackGraph } from './components/AttackGraph.js';
import { InvestigationWorkspace } from './components/InvestigationWorkspace.js';
import { ReportAndReview } from './components/ReportAndReview.js';
import { InspectorDrawer } from './components/InspectorDrawer.js';
import type {
  CaseDetail,
  CaseSummary,
  EvidenceAnnotation,
  EvidenceRecord,
  GraphEdge,
  GraphNode,
  InvestigationState,
  ScoreResult,
  TimelineEvent,
} from '../shared/types.js';

type NavTab = 'overview' | 'evidence' | 'timeline' | 'graph' | 'workspace' | 'report';

export function App() {
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [activeCaseId, setActiveCaseId] = useState<string>('CASE-001');
  const [caseDetail, setCaseDetail] = useState<CaseDetail | null>(null);
  const [investigation, setInvestigation] = useState<InvestigationState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceRecord | null>(null);
  const [relatedEvidence, setRelatedEvidence] = useState<EvidenceRecord[]>([]);
  const [selectedGraphNode, setSelectedGraphNode] = useState<GraphNode | null>(null);
  const [graphEdges, setGraphEdges] = useState<GraphEdge[]>([]);
  const [explorerQuery, setExplorerQuery] = useState('');
  const [highlightedTimelineEvId, setHighlightedTimelineEvId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [loadError, setLoadError] = useState<string | null>(null);

  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    api
      .listCases()
      .then((res) => {
        setCases(res.cases);
        if (res.cases.length > 0 && !res.cases.some((c) => c.id === activeCaseId)) {
          setActiveCaseId(res.cases[0].id);
        }
      })
      .catch((err) => setLoadError((err as Error).message));
  }, []);

  useEffect(() => {
    let active = true;
    setLoadError(null);
    setSelectedEvidence(null);
    setSelectedGraphNode(null);
    setExplorerQuery('');
    Promise.all([api.getCase(activeCaseId), api.getInvestigation(activeCaseId)])
      .then(([detail, inv]) => {
        if (!active) return;
        setCaseDetail(detail);
        setInvestigation(inv);
        setSaveStatus('saved');
      })
      .catch((err) => {
        if (active) setLoadError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [activeCaseId]);

  const persistInvestigation = useCallback(
    (nextState: InvestigationState, immediate = false) => {
      setInvestigation(nextState);
      setSaveStatus('saving');
      if (saveTimer.current) window.clearTimeout(saveTimer.current);

      const doSave = () => {
        api
          .saveInvestigation(nextState.caseId, {
            status: nextState.status === 'not_started' ? 'in_progress' : nextState.status,
            annotations: nextState.annotations,
            hypotheses: nextState.hypotheses,
            timelinePins: nextState.timelinePins,
            identifiedAssetIds: nextState.identifiedAssetIds,
            identifiedUserIds: nextState.identifiedUserIds,
            reportDraft: nextState.reportDraft,
          })
          .then((saved) => {
            setInvestigation(saved);
            setSaveStatus('saved');
          })
          .catch(() => setSaveStatus('error'));
      };

      if (immediate) {
        doSave();
      } else {
        saveTimer.current = window.setTimeout(doSave, 300);
      }
    },
    []
  );

  const handleUpdateInvestigation = useCallback(
    (patch: Partial<InvestigationState>) => {
      if (!investigation) return;
      const next: InvestigationState = {
        ...investigation,
        ...patch,
        status: investigation.status === 'not_started' ? 'in_progress' : investigation.status,
      };
      persistInvestigation(next);
    },
    [investigation, persistInvestigation]
  );

  const handleSelectEvidence = useCallback(
    (evidenceId: string) => {
      setSelectedGraphNode(null);
      api
        .getEvidenceDetail(activeCaseId, evidenceId)
        .then((res) => {
          setSelectedEvidence(res.record);
          setRelatedEvidence(res.related);
        })
        .catch(() => {});
    },
    [activeCaseId]
  );

  const handleUpdateAnnotation = useCallback(
    (
      evidenceId: string,
      patch: Partial<Pick<EvidenceAnnotation, 'pinned' | 'classification' | 'note'>>
    ) => {
      if (!investigation) return;
      const existing = investigation.annotations[evidenceId] || {
        evidenceId,
        pinned: false,
        classification: 'unreviewed' as const,
        note: '',
        updatedAt: new Date().toISOString(),
      };
      const updated: EvidenceAnnotation = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      persistInvestigation(
        {
          ...investigation,
          status: investigation.status === 'not_started' ? 'in_progress' : investigation.status,
          annotations: {
            ...investigation.annotations,
            [evidenceId]: updated,
          },
        },
        true
      );
    },
    [investigation, persistInvestigation]
  );

  const handleToggleTimelinePin = useCallback(
    (ev: TimelineEvent) => {
      if (!investigation) return;
      const exists = investigation.timelinePins.some((p) => p.evidenceId === ev.evidenceId);
      const nextPins = exists
        ? investigation.timelinePins.filter((p) => p.evidenceId !== ev.evidenceId)
        : [
            ...investigation.timelinePins,
            {
              eventId: ev.id,
              evidenceId: ev.evidenceId,
              note: '',
              order: investigation.timelinePins.length,
            },
          ];
      persistInvestigation(
        {
          ...investigation,
          status: investigation.status === 'not_started' ? 'in_progress' : investigation.status,
          timelinePins: nextPins,
        },
        true
      );
    },
    [investigation, persistInvestigation]
  );

  const handleResetCase = async () => {
    const fresh = await api.resetInvestigation(activeCaseId);
    setInvestigation(fresh);
    setSelectedEvidence(null);
    setSelectedGraphNode(null);
    setSaveStatus('saved');
  };

  const navItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard; badge?: string | number }> = [
    { id: 'overview', label: 'Case Overview', icon: LayoutDashboard },
    {
      id: 'evidence',
      label: 'Evidence Explorer',
      icon: Database,
      badge: caseDetail?.evidenceCount,
    },
    {
      id: 'timeline',
      label: 'Event Timeline',
      icon: Clock,
      badge: investigation?.timelinePins.length || undefined,
    },
    { id: 'graph', label: 'Attack Graph', icon: Share2 },
    {
      id: 'workspace',
      label: 'Investigation Workspace',
      icon: ClipboardList,
      badge: investigation?.hypotheses.length || undefined,
    },
    { id: 'report', label: 'Findings & Report', icon: FileText },
  ];

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            className="btn btn-sm mobile-menu-btn"
            onClick={() => setSidebarOpen((s) => !s)}
            aria-label="Toggle navigation"
          >
            <Menu size={15} />
          </button>
          <div className="brand-mark">
            <ShieldAlert size={16} color="var(--accent-blue)" />
            <span>BLACKSITE</span>
          </div>
          <select
            aria-label="Select Case"
            className="select mono"
            value={activeCaseId}
            onChange={(e) => {
              setActiveCaseId(e.target.value);
              setActiveTab('overview');
            }}
          >
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} · {c.codeName}
              </option>
            ))}
          </select>
        </div>

        <div className="topbar-right">
          {investigation && (
            <>
              <span
                className={`badge ${
                  investigation.status === 'submitted'
                    ? 'badge-relevant'
                    : investigation.status === 'in_progress'
                    ? 'badge-medium'
                    : 'badge-info'
                }`}
              >
                {investigation.status.replace('_', ' ')}
              </span>
              <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'error'
                  ? 'Save error'
                  : 'Saved'}
              </span>
              <button
                className="btn btn-sm"
                onClick={handleResetCase}
                title="Reset investigation progress for this case"
              >
                <RotateCcw size={12} />
                Reset
              </button>
            </>
          )}
        </div>
      </header>

      <div className="workspace-body">
        {/* Sidebar */}
        <nav className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={15} />
                <span>{item.label}</span>
                {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
              </button>
            );
          })}
        </nav>

        {/* Main Workspace */}
        <main className="main-content">
          {loadError ? (
            <div className="panel" style={{ borderColor: 'var(--accent-red)', color: '#ff8b85' }}>
              Failed to load case: {loadError}
            </div>
          ) : !caseDetail || !investigation ? (
            <div className="panel" style={{ color: 'var(--text-muted)' }}>
              Loading case environment...
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <CaseOverview
                  caseDetail={caseDetail}
                  investigation={investigation}
                  onRunSuggestedQuery={(q) => {
                    setExplorerQuery(q);
                    setActiveTab('evidence');
                  }}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}
              {activeTab === 'evidence' && (
                <EvidenceExplorer
                  caseDetail={caseDetail}
                  annotations={investigation.annotations}
                  selectedEvidenceId={selectedEvidence?.id ?? null}
                  initialQuery={explorerQuery}
                  onSelectEvidence={handleSelectEvidence}
                  onUpdateAnnotation={handleUpdateAnnotation}
                />
              )}
              {activeTab === 'timeline' && (
                <EventTimeline
                  caseDetail={caseDetail}
                  timelinePins={investigation.timelinePins}
                  highlightedEvidenceId={highlightedTimelineEvId}
                  onSelectEvidence={handleSelectEvidence}
                  onToggleTimelinePin={handleToggleTimelinePin}
                />
              )}
              {activeTab === 'graph' && (
                <AttackGraph
                  caseDetail={caseDetail}
                  selectedNodeId={selectedGraphNode?.id ?? null}
                  onSelectGraphNode={(node, edges) => {
                    setSelectedEvidence(null);
                    setSelectedGraphNode(node);
                    setGraphEdges(edges);
                  }}
                  onSelectEvidence={handleSelectEvidence}
                />
              )}
              {activeTab === 'workspace' && (
                <InvestigationWorkspace
                  caseDetail={caseDetail}
                  investigation={investigation}
                  onUpdateInvestigation={handleUpdateInvestigation}
                  onSelectEvidence={handleSelectEvidence}
                />
              )}
              {activeTab === 'report' && (
                <ReportAndReview
                  caseDetail={caseDetail}
                  investigation={investigation}
                  onUpdateInvestigation={handleUpdateInvestigation}
                  onSubmitted={(_score: ScoreResult, nextState: InvestigationState) => {
                    setInvestigation(nextState);
                    setSaveStatus('saved');
                  }}
                  onSelectEvidence={handleSelectEvidence}
                />
              )}
            </>
          )}
        </main>

        {/* Contextual Details Panel */}
        <InspectorDrawer
          selectedEvidence={selectedEvidence}
          relatedEvidence={relatedEvidence}
          annotation={
            selectedEvidence && investigation
              ? investigation.annotations[selectedEvidence.id]
              : undefined
          }
          selectedGraphNode={selectedGraphNode}
          graphEdges={graphEdges}
          onClose={() => {
            setSelectedEvidence(null);
            setSelectedGraphNode(null);
          }}
          onSelectEvidence={handleSelectEvidence}
          onUpdateAnnotation={handleUpdateAnnotation}
          onJumpToTimeline={(evidenceId) => {
            setHighlightedTimelineEvId(evidenceId);
            setActiveTab('timeline');
          }}
        />
      </div>
    </div>
  );
}
