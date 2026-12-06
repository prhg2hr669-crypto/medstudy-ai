import { answerQuestion, expect, test } from './fixtures';

test('Oggi shows what to do next and why', async ({ page }) => {
  await page.goto('/oggi');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Le prossime cose da fare, con il perché')).toBeVisible();
});

test('the offline professor answers from the curated cards', async ({ page }) => {
  await page.goto('/professore');
  await page.getByLabel('Messaggio per il professore').fill('Spiegami la legge di Frank-Starling');
  await page.getByRole('button', { name: 'Invia', exact: true }).click();
  const log = page.locator('[aria-live="polite"]').filter({ hasText: 'Spiegami la legge di Frank-Starling' });
  await expect(log.getByText('Professore offline · schede curate')).toBeVisible();
});

test('a practice quiz gives feedback and a summary', async ({ page }) => {
  await page.goto('/quiz');
  await page.getByRole('button', { name: /^Inizia/ }).click();
  await answerQuestion(page);
  await expect(page.getByRole('button', { name: /Prossima domanda|Vedi il riepilogo/ })).toBeVisible();
  await page.getByRole('button', { name: /Termina|Concludi/ }).first().click();
  await expect(page.getByText(/corrette su/)).toBeVisible();
});

test('a flashcard can be written and found in the deck', async ({ page }) => {
  await page.goto('/flashcard');
  await page.getByRole('tab', { name: 'Nuova carta' }).click();
  await page.getByLabel('Fronte (domanda)').fill('Che cosa descrive la legge di Frank-Starling?');
  await page.getByLabel('Retro (risposta)').fill('Più riempimento diastolico, più forza di contrazione e gittata sistolica.');
  await page.getByRole('button', { name: 'Aggiungi la carta' }).click();
  await expect(page.getByRole('tab', { name: 'Le mie carte' })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Cerca nelle carte').fill('Frank-Starling');
  await expect(page.getByText('Che cosa descrive la legge di Frank-Starling?')).toBeVisible();
});

test('the oral examiner asks, listens and reports', async ({ page }) => {
  await page.goto('/orale');
  await page.getByRole('button', { name: 'Inizia' }).first().click();
  await expect(page.getByText('Interrogazione in corso')).toBeVisible();
  await page.getByLabel('La tua risposta').fill(
    'Il ciclo cardiaco comprende sistole e diastole: contrazione isovolumetrica, eiezione, rilasciamento isovolumetrico e riempimento ventricolare.',
  );
  await page.getByRole('button', { name: 'Invia la risposta' }).click();
  await page.getByRole('button', { name: /Termina e vedi il resoconto/ }).click();
  await expect(page.getByText('Resoconto dell’interrogazione')).toBeVisible();
});

test('a text document is analysed and linked to the syllabus', async ({ page }) => {
  await page.goto('/documenti');
  const upload = page.getByRole('button', { name: 'Carica e analizza' });
  // A file set before React hydrates the form is lost: set it again until the form has seen it.
  await expect(async () => {
    await page.locator('input[type=file]').setInputFiles({
      name: 'appunti-frank-starling.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'La legge di Frank-Starling. Il precarico è il volume telediastolico del ventricolo. ' +
          'Un aumento del precarico allunga i sarcomeri e aumenta la forza di contrazione, quindi la gittata sistolica. ' +
          'Il postcarico è la resistenza che il ventricolo deve vincere durante l’eiezione.',
      ),
    });
    await expect(upload).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await upload.click();
  await expect(page).toHaveURL(/\/documenti\/[0-9a-f-]+$/);
  await expect(page.getByText('Documento · appunti-frank-starling.txt')).toBeVisible();
  await expect(page.getByText('Collegati al programma')).toBeVisible();
});

test('topics list links to a topic card with sources', async ({ page }) => {
  await page.goto('/argomenti');
  await page.getByRole('link', { name: /Legge di Frank–Starling/ }).first().click();
  await expect(page).toHaveURL(/\/argomenti\/cv\.physio\.frank_starling$/);
  await expect(page.getByRole('heading', { level: 1, name: /Frank–Starling/ })).toBeVisible();
});

test('the knowledge universe finds a topic and shows its prerequisites', async ({ page }) => {
  await page.goto('/universo');
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('combobox', { name: /Cerca un argomento/ }).fill('frank');
  await page.getByRole('combobox', { name: /Cerca un argomento/ }).press('Enter');
  await expect(page).toHaveURL(/topic=cv\.physio\.frank_starling/);
  await expect(page.getByRole('heading', { name: 'Legge di Frank–Starling' })).toBeVisible();
  await expect(page.getByText('Prima di questo')).toBeVisible();
  await page.getByRole('button', { name: /Mostra il percorso/ }).click();
  await expect(page.getByRole('button', { name: 'Nascondi il percorso' })).toBeVisible();
});

test('progress shows the state of every topic with its evidence', async ({ page }) => {
  await page.goto('/progressi');
  await expect(page.getByText('Stato degli argomenti')).toBeVisible();
});
