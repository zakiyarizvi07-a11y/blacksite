import type {
  AttackGraphData,
  EvidenceRecord,
  GraphEdge,
  GraphNode,
  GraphNodeType,
  GraphRelationship,
  SeverityLevel,
} from './types.js';

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

function maxSeverity(a: SeverityLevel, b: SeverityLevel): SeverityLevel {
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

function isExternalIp(ip: string): boolean {
  return !(
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    ip === '127.0.0.1'
  );
}

const RELATIONSHIP_LABELS: Record<GraphRelationship, string> = {
  authenticated_to: 'authenticated to',
  connected_to: 'connected to',
  executed_on: 'executed on',
  created_or_modified: 'created / modified',
  accessed: 'accessed',
  transferred_data_to: 'transferred data to',
};

export function buildAttackGraph(records: EvidenceRecord[]): AttackGraphData {
  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  const upsertNode = (
    id: string,
    type: GraphNodeType,
    label: string,
    sublabel: string | undefined,
    rec: EvidenceRecord
  ) => {
    const existing = nodeMap.get(id);
    if (existing) {
      if (!existing.evidenceIds.includes(rec.id)) {
        existing.evidenceIds.push(rec.id);
      }
      existing.eventCount += 1;
      existing.maxSeverity = maxSeverity(existing.maxSeverity, rec.severity);
      return;
    }
    nodeMap.set(id, {
      id,
      type,
      label,
      sublabel,
      evidenceIds: [rec.id],
      eventCount: 1,
      maxSeverity: rec.severity,
    });
  };

  const upsertEdge = (
    source: string,
    target: string,
    relationship: GraphRelationship,
    rec: EvidenceRecord
  ) => {
    if (source === target) return;
    const key = `${source}-->${relationship}-->${target}`;
    const existing = edgeMap.get(key);
    if (existing) {
      if (!existing.evidenceIds.includes(rec.id)) {
        existing.evidenceIds.push(rec.id);
      }
      existing.count += 1;
      if (Date.parse(rec.timestamp) < Date.parse(existing.firstSeen)) {
        existing.firstSeen = rec.timestamp;
      }
      if (Date.parse(rec.timestamp) > Date.parse(existing.lastSeen)) {
        existing.lastSeen = rec.timestamp;
      }
      return;
    }
    edgeMap.set(key, {
      id: key,
      source,
      target,
      relationship,
      label: RELATIONSHIP_LABELS[relationship],
      evidenceIds: [rec.id],
      firstSeen: rec.timestamp,
      lastSeen: rec.timestamp,
      count: 1,
    });
  };

  for (const rec of records) {
    const hostId = rec.host ? `host:${rec.host}` : undefined;
    if (hostId && rec.host) {
      upsertNode(hostId, 'host', rec.host, 'Endpoint / Server', rec);
    }

    const userId = rec.user ? `user:${rec.user}` : undefined;
    if (userId && rec.user) {
      upsertNode(userId, 'user', rec.user, 'Identity', rec);
    }

    const srcIpId = rec.sourceIp ? `ip:${rec.sourceIp}` : undefined;
    if (srcIpId && rec.sourceIp) {
      upsertNode(
        srcIpId,
        isExternalIp(rec.sourceIp) ? 'external' : 'ip',
        rec.sourceIp,
        isExternalIp(rec.sourceIp) ? 'External IP' : 'Internal IP',
        rec
      );
    }

    const dstIpId = rec.destinationIp ? `ip:${rec.destinationIp}` : undefined;
    if (dstIpId && rec.destinationIp) {
      upsertNode(
        dstIpId,
        isExternalIp(rec.destinationIp) ? 'external' : 'ip',
        rec.destinationIp,
        isExternalIp(rec.destinationIp) ? 'External IP' : 'Internal IP',
        rec
      );
    }

    const procId = rec.processName ? `process:${rec.host}:${rec.processName}` : undefined;
    if (procId && rec.processName) {
      upsertNode(procId, 'process', rec.processName, rec.host, rec);
    }

    const fileId = rec.filePath ? `file:${rec.host}:${rec.filePath}` : undefined;
    if (fileId && rec.filePath) {
      const fileLabel = rec.filePath.split(/[/\\]/).pop() || rec.filePath;
      upsertNode(fileId, 'file', fileLabel, rec.filePath, rec);
    }

    // Derive edges strictly from present fields
    if (userId && hostId) {
      const rel: GraphRelationship =
        rec.source === 'auth' || rec.eventType.includes('login') || rec.eventType.includes('auth')
          ? 'authenticated_to'
          : 'accessed';
      upsertEdge(userId, hostId, rel, rec);
    }

    if (srcIpId && hostId) {
      upsertEdge(srcIpId, hostId, 'connected_to', rec);
    }

    if (hostId && dstIpId) {
      const isTransfer =
        rec.eventType.includes('exfil') ||
        rec.eventType.includes('transfer') ||
        rec.eventType.includes('upload') ||
        (typeof rec.metadata?.bytesOut === 'number' && rec.metadata.bytesOut > 1_000_000);
      upsertEdge(hostId, dstIpId, isTransfer ? 'transferred_data_to' : 'connected_to', rec);
    } else if (srcIpId && dstIpId) {
      upsertEdge(srcIpId, dstIpId, 'connected_to', rec);
    }

    if (procId && hostId) {
      upsertEdge(procId, hostId, 'executed_on', rec);
    }

    if (procId && fileId) {
      const isWrite =
        rec.eventType.includes('write') ||
        rec.eventType.includes('create') ||
        rec.eventType.includes('archive') ||
        rec.eventType.includes('modify') ||
        rec.eventType.includes('drop') ||
        rec.eventType.includes('encrypt');
      upsertEdge(procId, fileId, isWrite ? 'created_or_modified' : 'accessed', rec);
    } else if (userId && fileId) {
      upsertEdge(userId, fileId, 'accessed', rec);
    }
  }

  const nodes = Array.from(nodeMap.values());
  const edges = Array.from(edgeMap.values());
  const connectedIds = new Set<string>();
  for (const edge of edges) {
    connectedIds.add(edge.source);
    connectedIds.add(edge.target);
  }
  const disconnectedNodeIds = nodes.filter((n) => !connectedIds.has(n.id)).map((n) => n.id);

  return { nodes, edges, disconnectedNodeIds };
}
