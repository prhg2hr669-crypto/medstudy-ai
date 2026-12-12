import { expect, test } from './fixtures';

/**
 * Third clinical case: atrial fibrillation with a rapid ventricular response.
 * Checks the irregular rhythm on the monitor, the treatment that is blocked
 * until the ejection fraction is known, and the debrief with the model.
 */
test('Virtual hospital: atrial fibrillation, rate control and stroke prevention', async ({ page }) => {
  await page.goto('/ospedale');
  await expect(page.getByText('Pronto soccorso · caso 3')).toBeVisible();

  await page.goto('/ospedale/fibrillazione-atriale');
  await expect(page.getByRole('heading', { name: 'Palpitazioni in pronto soccorso' })).toBeVisible();
  await page.getByRole('button', { name: 'Entra in sala' }).click();
  await expect(page.getByText('Diario clinico')).toBeVisible();

  // The monitor marks the rhythm it is drawing.
  await expect(page.getByTitle('Fibrillazione atriale')).toBeVisible();

  await page.getByLabel('Domanda al paziente').fill('Quando è iniziato il cardiopalmo?');
  await page.getByRole('button', { name: 'Invia la domanda' }).click();
  await expect(page.getByText(/Ieri sera, verso le otto/).first()).toBeVisible();

  // Diltiazem is not available until the ejection fraction is known.
  await page.getByRole('tab', { name: 'Terapia', exact: true }).click();
  await page.getByRole('button', { name: /^Diltiazem e\.v\./ }).click();
  await page.getByRole('button', { name: 'Conferma', exact: true }).click();
  await expect(page.getByText(/frazione di eiezione superiore al 40%/).first()).toBeVisible();

  // Rate control: the rhythm stays irregular, the rate comes down.
  await page.getByRole('button', { name: /^Beta-bloccante e\.v\./ }).click();
  await page.getByRole('button', { name: 'Conferma', exact: true }).click();
  await expect(page.getByText(/la frequenza media scende verso 110/).first()).toBeVisible();
  await expect(page.getByTitle('Fibrillazione atriale')).toBeVisible();

  // The 12-lead tracing of an irregular rhythm.
  await page.getByRole('tab', { name: 'Esami', exact: true }).click();
  await page.getByRole('button', { name: /^ECG a 12 derivazioni/ }).click();
  await page.getByRole('button', { name: 'Apri il tracciato' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img', { name: /frequenza media/ })).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi il tracciato' }).click();

  await page.getByRole('button', { name: /^Ecocardiogramma transtoracico al letto/ }).click();
  await expect(page.getByText(/frazione di eiezione stimata circa 55%/).first()).toBeVisible();

  // Stroke prevention, then the case is closed.
  await page.getByRole('tab', { name: 'Terapia', exact: true }).click();
  for (const name of [/^Anticoagulante orale diretto/, /^Sospendere l’aspirina/]) {
    await page.getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Conferma', exact: true }).click();
    await expect(page.getByRole('button', { name })).toBeDisabled();
  }
  await page.getByRole('tab', { name: 'Diagnosi', exact: true }).click();
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Fibrillazione atriale con risposta ventricolare rapida' })
    .getByRole('button', { name: 'Scegli' })
    .click();
  await expect(page.getByRole('button', { name: 'Diagnosi di lavoro' })).toBeVisible();

  await page.getByRole('tab', { name: 'Terapia', exact: true }).click();
  await page.getByRole('button', { name: /^Ricovero in osservazione/ }).click();
  await page.getByRole('button', { name: 'Conferma', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Paziente in osservazione con un piano completo' })).toBeVisible();
  await expect(page.getByText('Arrivo → controllo della frequenza', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Calcola i due stati sul modello' }).click();
  await expect(page.getByRole('table', { name: /Grandezze del ciclo/ })).toBeVisible();
  await expect(page.getByText('Gittata sistolica').first()).toBeVisible();
});
