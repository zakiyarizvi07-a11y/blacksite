import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/server/app.js';

describe('BLACKSITE Integration API', () => {
  let app: ReturnType<typeof createApp>['app'];
  let store: ReturnType<typeof createApp>['store'];

  beforeEach(() => {
    const created = createApp(':memory:');
    app = created.app;
    store = created.store;
  });

  afterEach(() => {
    store.close();
  });

  it('lists 3 cases and never exposes answerKey or review in case/evidence APIs', async () => {
    const listRes = await request(app).get('/api/cases');
    expect(listRes.status).toBe(200);
    expect(listRes.body.cases.length).toBe(3);

    const detailRes = await request(app).get('/api/cases/CASE-001');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.answerKey).toBeUndefined();
    expect(detailRes.body.review).toBeUndefined();

    const evRes = await request(app).get('/api/cases/CASE-001/evidence?q=source:auth');
    expect(evRes.status).toBe(200);
    expect(evRes.body.total).toBeGreaterThan(0);
    expect(JSON.stringify(evRes.body)).not.toContain('expectedPattern');
  });

  it('locks review mode before submission and unlocks after submission with deterministic score', async () => {
    const locked = await request(app).get('/api/cases/CASE-001/review');
    expect(locked.status).toBe(403);

    const saveRes = await request(app)
      .put('/api/cases/CASE-001/investigation')
      .send({
        identifiedAssetIds: ['FILE-SRV-02'],
        identifiedUserIds: ['m.chen'],
        reportDraft: {
          executiveSummary: 'VPN compromise and exfiltration',
          incidentClassification: 'credential_compromise_exfiltration',
          impactAssessment: 'Finance archive exfiltrated',
          confidenceLevel: 'high',
          affectedAssets: ['FILE-SRV-02'],
          affectedIdentities: ['m.chen'],
          timelineSummary: '07:36Z VPN login -> 08:11Z RDP -> 08:34Z exfil',
          findings: [
            {
              id: 'RF-1',
              title: 'Exfiltration to 185.220.101.44',
              description: '7z archive exfiltrated via curl.exe',
              confidence: 'confirmed',
              supportingEvidenceIds: ['EV-111', 'EV-113'],
              contradictingEvidenceIds: [],
            },
          ],
          unresolvedQuestions: [],
          containmentSteps: ['Reset credentials'],
        },
      });
    expect(saveRes.status).toBe(200);

    // Reload persistence check
    const reloadRes = await request(app).get('/api/cases/CASE-001/investigation');
    expect(reloadRes.status).toBe(200);
    expect(reloadRes.body.identifiedUserIds).toEqual(['m.chen']);

    const submitRes = await request(app).post('/api/cases/CASE-001/submit').send({});
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.score.totalScore).toBeGreaterThan(0);

    const unlocked = await request(app).get('/api/cases/CASE-001/review');
    expect(unlocked.status).toBe(200);
    expect(unlocked.body.pattern).toBe('credential_compromise_exfiltration');

    const exportRes = await request(app).get('/api/cases/CASE-001/export/markdown');
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('Exfiltration to 185.220.101.44');
  });

  it('rejects unsupported import formats safely', async () => {
    const res = await request(app)
      .post('/api/cases/CASE-001/evidence/import')
      .send({ format: 'xml', records: [] });
    expect(res.status).toBe(400);
  });
});
