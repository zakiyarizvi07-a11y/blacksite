import { describe, it, expect } from 'vitest';
import { buildTimelineFromEvidence } from '../../src/shared/timelineBuilder.js';
import { buildAttackGraph } from '../../src/shared/graphBuilder.js';
import type { EvidenceRecord } from '../../src/shared/types.js';

const sampleRecords: EvidenceRecord[] = [
  {
    id: 'EV-B',
    caseId: 'TEST',
    timestamp: '2026-04-10T08:00:00Z',
    source: 'auth',
    eventType: 'rdp_login',
    severity: 'high',
    host: 'SRV-01',
    user: 'alice',
    sourceIp: '10.0.0.5',
    summary: 'Login B',
    rawLog: 'raw B',
    metadata: {},
    relatedIds: [],
    triageLevel: 'alert',
  },
  {
    id: 'EV-A',
    caseId: 'TEST',
    timestamp: '2026-04-10T08:00:00Z',
    source: 'auth',
    eventType: 'rdp_login',
    severity: 'high',
    host: 'SRV-01',
    user: 'alice',
    sourceIp: '10.0.0.5',
    summary: 'Login A (same timestamp)',
    rawLog: 'raw A',
    metadata: {},
    relatedIds: [],
    triageLevel: 'alert',
  },
  {
    id: 'EV-C',
    caseId: 'TEST',
    timestamp: '2026-04-10T07:55:00Z',
    source: 'endpoint',
    eventType: 'defender_update',
    severity: 'info',
    host: 'ISOLATED-HOST',
    summary: 'Standalone host event',
    rawLog: 'raw C',
    metadata: {},
    relatedIds: [],
    triageLevel: 'routine',
  },
];

describe('Timeline and Attack Graph Builders', () => {
  it('orders timeline deterministically including identical timestamps', () => {
    const timeline = buildTimelineFromEvidence(sampleRecords);
    expect(timeline.map((e) => e.evidenceId)).toEqual(['EV-C', 'EV-A', 'EV-B']);
  });

  it('aggregates duplicate edges and tracks disconnected nodes', () => {
    const graph = buildAttackGraph(sampleRecords);
    const authEdge = graph.edges.find(
      (e) => e.source === 'user:alice' && e.target === 'host:SRV-01' && e.relationship === 'authenticated_to'
    );
    expect(authEdge).toBeDefined();
    expect(authEdge?.count).toBe(2);
    expect(authEdge?.evidenceIds).toEqual(['EV-B', 'EV-A']);
    expect(graph.disconnectedNodeIds).toContain('host:ISOLATED-HOST');
  });
});
