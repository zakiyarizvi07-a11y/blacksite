import type { EvidenceRecord, TimelineEvent } from './types.js';

export function buildTimelineFromEvidence(records: EvidenceRecord[]): TimelineEvent[] {
  const sorted = [...records].sort((a, b) => {
    const timeDiff = Date.parse(a.timestamp) - Date.parse(b.timestamp);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });

  return sorted.map((rec) => {
    const entities: string[] = [];
    if (rec.host) entities.push(rec.host);
    if (rec.user) entities.push(rec.user);
    if (rec.sourceIp) entities.push(rec.sourceIp);
    if (rec.destinationIp) entities.push(rec.destinationIp);
    if (rec.processName) entities.push(rec.processName);
    if (rec.filePath) entities.push(rec.filePath);

    return {
      id: `TL-${rec.id}`,
      evidenceId: rec.id,
      timestamp: rec.timestamp,
      source: rec.source,
      eventType: rec.eventType,
      severity: rec.severity,
      host: rec.host,
      user: rec.user,
      title: `${rec.eventType.replace(/_/g, ' ')} on ${rec.host}`,
      summary: rec.summary,
      triageLevel: rec.triageLevel,
      entities: Array.from(new Set(entities)),
    };
  });
}
