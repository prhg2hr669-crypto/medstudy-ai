import { expect, test } from './fixtures';

test('HeartLab: the 3D heart follows the model and pathologies change the numbers', async ({ page }) => {
  await page.goto('/heartlab');
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Insufficienza aortica' }).click();
  await expect(page.getByText(/differenza dal normale/).first()).toBeVisible();
});

test('Anatomia 3D: a structure card, then the "find the structure" quiz', async ({ page }) => {
  await page.goto('/anatomia?structure=lad');
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: /discendente anteriore/i })).toBeVisible();
  await page.getByRole('button', { name: 'Mettiti alla prova' }).click();
  await expect(page.getByText(/Trova la struttura · 1\//)).toBeVisible();
});

test('BioLab: a prediction is tested on the model and explained', async ({ page }) => {
  await page.goto('/biolab?experiment=afterload');
  await page.getByLabel('aumenta').check();
  await page.getByRole('button', { name: /Esegui l’esperimento/ }).click();
  await expect(page.getByText(/Ipotesi (non )?confermata/)).toBeVisible();
  await expect(page.getByText('Grandezze del ciclo').first()).toBeVisible();
});

test('Virtual hospital: history, a 12-lead ECG on paper and the debrief', async ({ page }) => {
  await page.goto('/ospedale');
  await page.getByRole('link', { name: /Entra in sala/ }).first().click();
  await expect(page).toHaveURL(/\/ospedale\/stemi/);
  await page.getByRole('button', { name: 'Entra in sala' }).click();
  await expect(page.getByText('Diario clinico')).toBeVisible();

  await page.getByLabel('Domanda al paziente').fill('Da quanto tempo ha questo dolore?');
  await page.getByRole('button', { name: 'Invia la domanda' }).click();
  await expect(page.getByText('Da quanto tempo ha questo dolore?')).toBeVisible();

  await page.getByRole('tab', { name: 'Esami', exact: true }).click();
  await page.getByRole('button', { name: /^ECG a 12 derivazioni/ }).click();
  await page.getByRole('button', { name: 'Apri il tracciato' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img', { name: /ECG sintetico didattico a 12 derivazioni/ })).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi il tracciato' }).click();

  await page.getByRole('button', { name: 'Termina', exact: true }).click();
  await page.getByRole('button', { name: 'Sì, vai al debriefing' }).click();
  await expect(page.getByText(/Debriefing · /)).toBeVisible();
});

test('Virtual hospital: pulmonary oedema, therapy that acts over time and the model behind it', async ({ page }) => {
  await page.goto('/ospedale');
  await expect(page.getByText('Pronto soccorso · caso 2')).toBeVisible();
  await page.goto('/ospedale/edema-polmonare');
  await page.getByRole('button', { name: 'Entra in sala' }).click();
  await expect(page.getByText('Diario clinico')).toBeVisible();

  await page.getByLabel('Domanda al paziente').fill('Riesce a stare sdraiata?');
  await page.getByRole('button', { name: 'Invia la domanda' }).click();
  await expect(page.getByText(/soffoco/).first()).toBeVisible();

  await page.getByRole('tab', { name: 'Terapia', exact: true }).click();
  for (const name of [/^Ossigeno ad alto flusso/, /^Ventilazione non invasiva/, /^Nitroglicerina e\.v\./]) {
    await page.getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Conferma' }).click();
    await expect(page.getByRole('button', { name })).toBeDisabled();
  }
  // The titration of the infusion arrives ten minutes later on the case clock.
  await page.getByRole('button', { name: '10′' }).click();
  await expect(page.getByText(/Nitroglicerina titolata/).first()).toBeVisible();

  await page.getByRole('tab', { name: 'Esami', exact: true }).click();
  await page.getByRole('button', { name: /^ECG a 12 derivazioni/ }).click();
  await expect(page.getByRole('button', { name: /^Ripeti: ECG a 12 derivazioni/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Terapia', exact: true }).click();
  await page.getByRole('button', { name: /^Ricovero in UTIC/ }).click();
  await page.getByRole('button', { name: 'Conferma' }).click();

  await expect(page.getByRole('heading', { name: 'La paziente è ricoverata in UTIC.' })).toBeVisible();
  await expect(page.getByText('Arrivo → supporto respiratorio', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Calcola i due stati sul modello' }).click();
  await expect(page.getByRole('table', { name: /Grandezze del ciclo/ })).toBeVisible();
  await expect(page.getByText('Pressione media atrio sinistro')).toBeVisible();
});
