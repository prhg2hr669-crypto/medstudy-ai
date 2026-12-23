import type { Browser, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const ADMIN_EMAIL = 'admin.e2e@medstudy.test';
/** Must match MEDSTUDY_ADMIN_CODE in playwright.config.ts. */
const ADMIN_CODE = 'codice-delle-prove-nel-browser';
const PASSWORD = 'una-password-lunga';

/** A second person in the same test: own browser context, signed up (or back in, on a retry), console errors collected. */
async function person(browser: Browser, baseURL: string, email: string, displayName: string) {
  const context = await browser.newContext({
    baseURL,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    viewport: { width: 1440, height: 900 },
  });
  const reg = await context.request.post('/api/v1/auth/register', {
    data: { email, password: PASSWORD, displayName, acceptTerms: true, acceptEducational: true },
  });
  if (reg.status() === 409)
    expect((await context.request.post('/api/v1/auth/login', { data: { email, password: PASSWORD } })).ok()).toBe(true);
  else expect(reg.status()).toBe(201);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  return { context, page, errors };
}

async function tickAll(page: Page) {
  for (const box of await page.getByRole('checkbox').all()) await box.check();
}

test('an admin names a physician reviewer, who signs off a card that students then see as reviewed', async ({
  page,
  browser,
}, testInfo) => {
  const baseURL = String(testInfo.project.use.baseURL);
  const reviewerEmail = `revisore.${Date.now()}@example.com`;

  // The admin completes a minimal study profile (the admin page lives inside the app) and names the reviewer.
  const admin = await person(browser, baseURL, ADMIN_EMAIL, 'Amministrazione');
  expect(
    (
      await admin.context.request.patch('/api/v1/profile', { data: { academicYear: 2, completeOnboarding: true } })
    ).ok(),
  ).toBe(true);
  const reviewer = await person(browser, baseURL, reviewerEmail, 'Dott.ssa Elena Bianchi');

  // The role goes to whoever knows the code of the server (on a retry this account has it already).
  await admin.page.goto('/admin');
  const code = admin.page.getByLabel('Codice');
  const panel = admin.page.locator('#revisori');
  await expect(code.or(panel)).toBeVisible();
  if (await code.isVisible()) {
    await code.fill('un-codice-sbagliato-qualsiasi');
    await admin.page.getByRole('button', { name: 'Diventa amministratore' }).click();
    await expect(admin.page.getByText('Il codice non è quello impostato sul server.')).toBeVisible();
    await code.fill(ADMIN_CODE);
    await admin.page.getByRole('button', { name: 'Diventa amministratore' }).click();
  }
  await panel.getByPlaceholder('Email dell’account del revisore').fill(reviewerEmail);
  await panel.getByRole('button', { name: 'Nomina revisore' }).click();
  await expect(panel.getByText('Dott.ssa Elena Bianchi')).toBeVisible();

  // Without a study profile, the reviewer lands in the console.
  await reviewer.page.goto('/oggi');
  await expect(reviewer.page).toHaveURL(/\/revisione$/);
  await expect(
    reviewer.page.getByRole('heading', { name: 'Firmato da un medico, versione per versione.' }),
  ).toBeVisible();
  await expect(reviewer.page.getByRole('button', { name: /^Da fare \d+$/ })).toHaveAttribute('aria-pressed', 'true');

  // Requesting changes needs a note; approving needs every check.
  await reviewer.page.goto('/revisione/card/card.left_ventricle');
  await expect(reviewer.page.getByRole('heading', { name: 'Ventricolo sinistro', level: 1 })).toBeVisible();
  await expect(reviewer.page.getByText('Cosa stai firmando')).toBeVisible();
  const ask = reviewer.page.getByRole('button', { name: 'Richiedi modifiche' });
  const approve = reviewer.page.getByRole('button', { name: 'Approva questa versione' });
  await expect(ask).toBeDisabled();
  await expect(approve).toBeDisabled();
  await reviewer.page
    .getByLabel('Note per il team contenuti')
    .fill('Verificare lo spessore della parete sul capitolo citato.');
  await ask.click();
  await expect(reviewer.page.getByRole('status')).toHaveText(/Modifiche richieste/);

  await reviewer.page.reload();
  await expect(reviewer.page.getByText(/Modifiche richieste da Dott.ssa Elena Bianchi/)).toBeVisible();
  await tickAll(reviewer.page);
  await approve.click();
  await expect(reviewer.page.getByRole('status')).toHaveText(/Approvato con la tua firma/);
  await expect(reviewer.page.getByRole('link', { name: /^Prossimo:/ })).toBeVisible();

  // The history keeps both decisions; the content team's list is a Markdown download.
  await reviewer.page.reload();
  await expect(reviewer.page.getByText('2 decisioni')).toBeVisible();
  const md = await reviewer.context.request.get('/api/v1/review/export');
  expect(md.headers()['content-type']).toContain('text/markdown');
  expect(await md.text()).toContain('# Revisione medica: cose da fare');

  // The student sees the signature on the card, while the topic itself is still a draft.
  await page.goto('/argomenti/cv.heart.left_ventricle');
  await expect(page.getByText(/Rivisto da Dott\.ssa Elena Bianchi/)).toBeVisible();
  await expect(page.getByText('Bozza · in attesa di revisione medica')).toBeVisible();

  // Students cannot reach the console; admins read it but cannot sign.
  expect((await page.request.get('/api/v1/review')).status()).toBe(403);
  // Nor does the code of the server open anything to them, once there is an administrator.
  expect((await page.request.post('/api/v1/admin/claim', { data: { code: ADMIN_CODE } })).status()).toBe(404);
  const card = await admin.context.request.get('/api/v1/review/card/card.left_ventricle');
  expect(card.ok()).toBe(true);
  const signed = await admin.context.request.post('/api/v1/review/card/card.left_ventricle', {
    data: { hash: (await card.json()).item.hash, decision: 'approved', checklist: {} },
  });
  expect(signed.status()).toBe(403);
  expect((await signed.json()).error).toBe('Solo i revisori medici possono firmare una decisione.');

  expect([...admin.errors, ...reviewer.errors], 'errors in the browser console').toEqual([]);
  await admin.context.close();
  await reviewer.context.close();
});
