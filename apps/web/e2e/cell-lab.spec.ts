import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** The three numbers a row of the measurement table shows: normal cell, this cell, difference. */
async function metric(page: Page, label: string): Promise<{ normal: number; here: number }> {
  const row = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) });
  const cells = await row.getByRole('cell').allTextContents();
  const num = (t: string) =>
    Number(
      t
        .replace(/[^\d,.-]/g, '')
        .replace(/\./g, '')
        .replace(',', '.'),
    );
  return { normal: num(cells[0]!), here: num(cells[1]!) };
}

test('cell lab: blocking I_Kr lengthens the action potential, and the prediction is graded and saved', async ({
  page,
}) => {
  await page.goto('/biolab/cellula?preset=class_iii');
  await expect(page.getByRole('heading', { level: 2, name: 'Bloccante di I_Kr (classe III)' })).toBeVisible();

  // The simulation waits for a prediction.
  const simulate = page.getByRole('button', { name: 'Simula la cellula' });
  await expect(simulate).toBeDisabled();
  const graded = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/biolab/cellula') && r.request().method() === 'POST',
  );
  await page.getByRole('radio', { name: 'si allunga', exact: true }).click();
  await simulate.click();

  // The answer is graded server-side and counted for the topic.
  const response = await graded;
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ correct: true });
  await expect(page.getByText('Previsione confermata.')).toBeVisible();

  // The trace, the small multiples and the measurements.
  await expect(page.getByRole('img', { name: /^Potenziale d’azione nel tempo\./ })).toBeVisible();
  for (const name of ['I_Na', 'I_CaL', 'I_to', 'I_Kr', 'I_Ks', 'I_K1'])
    await expect(page.getByRole('img', { name: new RegExp(`^${name},`) })).toBeVisible();

  // The strip over the trace names the phases of this cell.
  const phases = page.locator('figure svg title');
  await expect(phases).toHaveText([
    /^Fase 1 · Incisura/,
    /^Fase 2 · Plateau/,
    /^Fase 3 · Ripolarizzazione rapida/,
    /^Fase 4 · Riposo/,
  ]);

  const apd = await metric(page, 'Durata al 90%');
  expect(apd.here).toBeGreaterThan(apd.normal + 30);
  const erp = await metric(page, 'Periodo refrattario efficace');
  expect(erp.here).toBeGreaterThan(erp.normal);
  await expect(page.getByText('I_Kr è la corrente che chiude la ripolarizzazione')).toBeVisible();

  // A control the student moves: faster pacing shortens the action potential again.
  await page.getByRole('slider', { name: 'Frequenza di stimolazione' }).fill('3');
  await expect(page.getByText('180 al minuto')).toBeVisible();
  await expect.poll(async () => (await metric(page, 'Durata al 90%')).here).toBeLessThan(apd.here - 30);

  // The prediction reaches the learner model.
  await page.goto('/progressi');
  await expect(page.getByRole('link', { name: 'Antiaritmici' })).toBeVisible();
});

test('cell lab: the nodal cell beats by itself and ivabradine slows it', async ({ page }) => {
  await page.goto('/biolab/cellula?preset=sa_ivabradine');
  await expect(page.getByRole('heading', { level: 2, name: 'Blocco della corrente «funny»' })).toBeVisible();

  // A wrong prediction is told apart from a right one.
  await page.getByRole('radio', { name: 'sale', exact: true }).click();
  await page.getByRole('button', { name: 'Simula la cellula' }).click();
  await expect(page.getByText('Previsione non confermata.')).toBeVisible();

  // The node has a rate and a phase 4, and no plateau row at all.
  const rate = await metric(page, 'Frequenza propria');
  expect(rate.normal).toBeGreaterThan(60);
  expect(rate.here).toBeLessThan(rate.normal);
  expect((await metric(page, 'Pendenza della fase 4')).here).toBeGreaterThan(0);
  await expect(page.getByRole('rowheader', { name: 'Plateau' })).toHaveCount(0);

  // The node's own phases: the diastolic depolarisation, then repolarisation.
  await expect(page.locator('figure svg title')).toHaveText([
    /^Fase 4 · Depolarizzazione diastolica/,
    /^Fase 3 · Ripolarizzazione/,
  ]);

  // Its own currents, the funny current among them.
  await expect(page.getByRole('img', { name: /^I_f,/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^I_Na,/ })).toHaveCount(0);

  // Blocking the funny current further stops this model's node, and the page says so.
  await page.getByRole('slider', { name: 'Blocco di I_f · ivabradina' }).fill('90');
  await expect(page.getByText('Con questi valori la cellula non produce più un potenziale d’azione.')).toBeVisible();

  // What the model leaves out is stated on the page.
  await page.getByText('Che cosa questo modello non include').click();
  await expect(page.getByText(/^Non ha pompe né scambiatori/)).toBeVisible();
});
