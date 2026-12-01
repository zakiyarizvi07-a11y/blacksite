import { test, expect } from '@playwright/test';

test.describe('BLACKSITE End-to-End Investigation Journey', () => {
  test('complete 10-step investigation workflow, persistence, and mobile layout', async ({ page }) => {
    await page.goto('/');

    // 1. Open Case Overview & reset to clean state
    await expect(page.getByRole('heading', { name: /Operation Nightfall/ })).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).click();

    const nav = page.getByRole('navigation', { name: 'Main Navigation' });

    // 2. Browse Evidence & run invalid then valid query
    await nav.getByRole('button', { name: /Evidence Explorer/i }).click();
    const queryInput = page.getByLabel('Investigation Query');
    await queryInput.fill('unknown_field:abc');
    await page.getByRole('button', { name: 'Run Query' }).click();
    await expect(page.getByRole('alert')).toContainText('Query Syntax Error');

    await queryInput.fill('source:auth AND result:failed');
    await page.getByRole('button', { name: 'Run Query' }).click();
    await expect(page.getByText('EV-101')).toBeVisible();

    // 3. Inspect evidence, pin, classify Relevant, add note
    await page.getByText('EV-102').click();
    await expect(page.getByLabel('Evidence Inspector')).toBeVisible();
    await page.getByRole('button', { name: 'Relevant', exact: true }).click();
    await page.getByRole('button', { name: 'Pin', exact: true }).click();
    const noteBox = page.getByLabel('Investigator Note');
    await noteBox.fill('Confirmed MFA fatigue sequence');
    await noteBox.blur();

    // Clear query so all records show
    await page.getByRole('button', { name: 'Clear' }).click();

    // 4. Event Timeline: pin event
    await nav.getByRole('button', { name: /Event Timeline/i }).click();
    await expect(page.getByText('Event Timeline').first()).toBeVisible();
    await page.getByRole('button', { name: 'Pin', exact: true }).first().click();

    // 5. Attack Graph: inspect graph & accessible List View
    await nav.getByRole('button', { name: /Attack Graph/i }).click();
    await expect(page.getByRole('img', { name: 'Interactive Attack Graph' })).toBeVisible();
    await page.getByRole('button', { name: 'List View' }).click();
    await expect(page.getByLabel('Filter graph relationships')).toBeVisible();

    // 6. Investigation Workspace: select assets/users & record hypothesis
    await nav.getByRole('button', { name: /Investigation Workspace/i }).click();
    await page.getByRole('button', { name: /FILE-SRV-02/i }).click();
    await page.getByRole('button', { name: 'm.chen (Marcus Chen · Finance)' }).click();
    await page.getByLabel('Hypothesis title').fill('VPN MFA fatigue leading to exfiltration');
    await page.getByLabel('Direct observation').fill('EV-102 and EV-103 show MFA push approval from 198.18.44.91');
    await page.getByLabel('Interpretation').fill('Attacker compromised m.chen VPN credentials');
    await page.getByRole('button', { name: 'EV-103', exact: true }).first().click();
    await page.getByRole('button', { name: 'Add Hypothesis' }).click();
    await expect(page.getByText('VPN MFA fatigue leading to exfiltration')).toBeVisible();

    // 7. Findings & Report: fill report, add finding, submit
    await nav.getByRole('button', { name: /Findings & Report/i }).click();
    await page.getByLabel('Incident classification').selectOption('credential_compromise_exfiltration');
    await page.getByLabel('Executive summary').fill('External attacker compromised m.chen VPN and exfiltrated 420 MB.');
    await page.getByLabel('Timeline narrative').fill('07:36Z VPN login -> 08:11Z RDP -> 08:34Z 7z exfil to 185.220.101.44.');
    await page.getByLabel('Finding title').fill('Exfiltration of finance archive');
    await page.getByLabel('Finding description').fill('7z.exe staged archive and curl.exe uploaded 420 MB to 185.220.101.44.');
    await page.getByRole('button', { name: 'EV-111', exact: true }).click();
    await page.getByRole('button', { name: 'EV-113', exact: true }).click();
    await page.getByRole('button', { name: 'Add Finding to Report' }).click();

    // 8. Submit & receive evaluation
    await page.getByRole('button', { name: /Submit Investigation/i }).click();
    await expect(page.getByText(/Investigation Evaluation/i)).toBeVisible();

    // 9. Open Solution Review
    await page.getByRole('button', { name: /Open Solution Review/i }).click();
    await expect(page.getByText(/Case Solution Review/i)).toBeVisible();

    // 10. Reload & verify persistence
    await page.reload();
    await nav.getByRole('button', { name: /Findings & Report/i }).click();
    await expect(page.getByText(/Investigation Evaluation/i)).toBeVisible();

    // Mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('button', { name: 'Toggle navigation' })).toBeVisible();
  });
});
