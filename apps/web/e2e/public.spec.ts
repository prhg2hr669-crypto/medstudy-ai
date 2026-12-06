import { existsSync } from 'node:fs';
import { expect, test } from './fixtures';

test('the landing page presents the platform and its limits', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(/Solo uso didattico|solo per studio|uso didattico/i).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Registrati|Crea|Inizia/ }).first()).toBeVisible();
});

test('pages that need an account send visitors to sign in', async ({ page }) => {
  await page.goto('/oggi');
  await expect(page).toHaveURL(/\/accedi/);
  await expect(page.getByRole('button', { name: 'Accedi' })).toBeVisible();
});

test('a wrong password is refused with a message', async ({ page }) => {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('nessuno@example.com');
  await page.getByLabel('Password').fill('password-sbagliata');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/accedi/);
});

test('the app can be installed: manifest, icons and service worker are served', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'MedStudy AI', start_url: '/oggi', display: 'standalone' });
  for (const icon of manifest.icons as { src: string }[]) expect((await request.get(icon.src)).ok(), icon.src).toBeTruthy();
  const sw = await request.get('/sw.js');
  expect(sw.ok()).toBeTruthy();
  expect(await sw.text()).toContain("caches.match('/offline'");
});

test('unknown addresses get a real 404 page', async ({ page }) => {
  const response = await page.goto('/questa-pagina-non-esiste');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Questa pagina non esiste.' })).toBeVisible();
});

test('without a network the service worker shows the offline page', async ({ page, context }) => {
  test.skip(!existsSync('.next/BUILD_ID') || process.env.E2E_SERVER === 'dev', 'the service worker registers in production builds only');
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.goto('/oggi').catch(() => undefined);
  await expect(page.getByRole('heading', { name: 'Sei offline.' })).toBeVisible();
  await context.setOffline(false);
});

test('pages carry a nonce-based Content Security Policy that matches their scripts', async ({ page, request, browserErrors }) => {
  const first = await page.goto('/');
  const csp = first?.headers()['content-security-policy'] ?? '';
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce, csp).toBeTruthy();
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toContain("frame-ancestors 'none'");
  // Every script Next.js rendered carries this request's nonce (the browser hides the attribute from the DOM, not the property).
  const nonces = await page.locator('script').evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).nonce));
  expect(nonces.length).toBeGreaterThan(0);
  expect(new Set(nonces)).toEqual(new Set([nonce]));
  // A second request gets a different nonce; the JSON API gets no page policy.
  const again = (await request.get('/accedi')).headers()['content-security-policy'] ?? '';
  expect(/'nonce-([^']+)'/.exec(again)?.[1]).not.toBe(nonce);
  expect((await request.get('/api/v1/health')).headers()['content-security-policy']).toBeUndefined();
  // The classic injection, markup with an inline event handler, is refused by the browser.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<img alt="" src="data:image/png;base64,AAAA" onerror="window.__injected = true">');
  });
  await expect.poll(() => browserErrors.join('\n')).toMatch(/Content Security Policy/);
  expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
  browserErrors.length = 0; // the refusal above is the expected outcome, not a page error
});

test('repeated wrong passwords for one account are slowed down, with a Retry-After header', async ({ request }) => {
  const email = `blocco-${Date.now()}@example.com`;
  const statuses: number[] = [];
  let last;
  for (let i = 0; i < 9; i++) {
    last = await request.post('/api/v1/auth/login', { data: { email, password: 'sbagliata' } });
    statuses.push(last.status());
  }
  expect(statuses.slice(0, 8)).toEqual(Array(8).fill(401));
  expect(statuses[8]).toBe(429);
  expect(Number(last!.headers()['retry-after'])).toBeGreaterThan(0);
  expect((await last!.json()).error).toMatch(/Riprova tra/);
});
