import { describe, it, expect } from 'vitest';
import { parseInvestigationQuery, runInvestigationQuery } from '../../src/shared/queryEngine.js';
import { case001 } from '../../src/server/cases/case001.js';

describe('Investigation Query Language', () => {
  it('filters by exact field match', () => {
    const res = runInvestigationQuery('source:auth', case001.evidence);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.matches.length).toBeGreaterThan(0);
      expect(res.matches.every((r) => r.source === 'auth')).toBe(true);
    }
  });

  it('respects AND binding tighter than OR and parentheses', () => {
    const res1 = runInvestigationQuery('source:auth AND result:failed OR host:FILE-SRV-02', case001.evidence);
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(
        res1.matches.every((r) => (r.source === 'auth' && r.result === 'failed') || r.host === 'FILE-SRV-02')
      ).toBe(true);
    }

    const res2 = runInvestigationQuery('(source:auth OR source:network) AND severity>=high', case001.evidence);
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.matches.length).toBeGreaterThan(0);
      expect(
        res2.matches.every(
          (r) =>
            (r.source === 'auth' || r.source === 'network') &&
            (r.severity === 'high' || r.severity === 'critical')
        )
      ).toBe(true);
    }
  });

  it('supports NOT operator and ISO-8601 timestamp comparisons', () => {
    const res = runInvestigationQuery(
      'timestamp >= "2026-04-10T08:30:00Z" AND NOT severity:info',
      case001.evidence
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.matches.length).toBeGreaterThan(0);
      expect(
        res.matches.every(
          (r) => Date.parse(r.timestamp) >= Date.parse('2026-04-10T08:30:00Z') && r.severity !== 'info'
        )
      ).toBe(true);
    }
  });

  it('rejects malformed queries with helpful error messages', () => {
    const empty = parseInvestigationQuery('   ');
    expect(empty.ok).toBe(false);

    const unknownField = parseInvestigationQuery('bogus_field:123');
    expect(unknownField.ok).toBe(false);
    if (!unknownField.ok) expect(unknownField.error.message).toContain('Unknown field');

    const badQuote = parseInvestigationQuery('host:"WORKSTATION-07');
    expect(badQuote.ok).toBe(false);

    const badParen = parseInvestigationQuery('(source:auth');
    expect(badParen.ok).toBe(false);

    const badTimestamp = parseInvestigationQuery('timestamp >= "not-a-date"');
    expect(badTimestamp.ok).toBe(false);

    const badSeverity = parseInvestigationQuery('severity:extreme');
    expect(badSeverity.ok).toBe(false);
  });
});
