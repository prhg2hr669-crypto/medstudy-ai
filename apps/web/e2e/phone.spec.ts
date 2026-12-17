import { expect, test } from './fixtures';

test('on a phone the main screens fit the width', async ({ page }) => {
  for (const path of [
    '/oggi',
    '/universo',
    '/ospedale',
    '/biolab',
    '/argomenti',
    '/heartlab/ecg',
    '/heartlab/ecg?mode=lettura',
    '/heartlab/eco?vista=psax_av',
    '/heartlab/eco?mode=riconosci&seed=4242',
    '/heartlab/vr',
    '/argomenti/cv.clin.stroke_prevention_af',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
  }
});

test('on a phone the case room splits into patient, actions and results', async ({ page }) => {
  await page.goto('/ospedale/stemi');
  await page.getByRole('button', { name: 'Entra in sala' }).click();
  await expect(page.getByRole('tab', { name: 'Paziente' })).toBeVisible();
  await page.getByRole('tab', { name: 'Azioni' }).click();
  await page.getByRole('tab', { name: 'Esami', exact: true }).click();
  await page.getByRole('button', { name: /^ECG a 12 derivazioni/ }).click();
  await page.getByRole('tab', { name: 'Referti' }).click();
  await expect(page.getByRole('button', { name: 'Apri il tracciato' }).first()).toBeVisible();
});

test('on a phone the universe opens a star card below the map', async ({ page }) => {
  await page.goto('/universo?topic=cv.physio.frank_starling');
  await expect(page.getByRole('button', { name: /Dettagli/ })).toBeVisible();
  await page.getByRole('button', { name: /Dettagli/ }).click();
  await expect(page.getByRole('link', { name: 'Apri la scheda' })).toBeInViewport();
});
