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
