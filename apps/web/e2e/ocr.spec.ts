import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';

/**
 * One A4 page of notes as an image only (e2e/files/make-scan.py): there is no text to extract. Passed as a
 * buffer, so Playwright fires the change event on every attempt, even for the same file (with a file path,
 * Chromium skips it when the selection did not change).
 */
const SCAN = {
  name: 'scansione.pdf',
  mimeType: 'application/pdf',
  buffer: readFileSync(new URL('./files/scansione.pdf', import.meta.url)),
};

test('a scanned PDF is read in the browser (OCR), without any request to another origin', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const ours = new URL(String(baseURL)).origin;
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== ours) foreign.push(r.url());
  });

  await page.goto('/documenti');
  const notice = page.getByText('Il PDF è una scansione: 1 pagina senza testo selezionabile.');
  // A file set before React hydrates the form is lost: set it again until the form has read it.
  await expect(async () => {
    await page.locator('input[type=file]').setInputFiles(SCAN);
    await expect(notice).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Riconosci il testo e carica' }).click();

  await expect(page).toHaveURL(/\/documenti\/[0-9a-f-]+$/, { timeout: 120_000 });
  await expect(
    page.getByText(/1 pagina è stata letta con il riconoscimento del testo \(OCR\) nel tuo browser/),
  ).toBeVisible();
  // The badge on the page heading (a regex is matched against the raw text, which starts with the space after the icon).
  await expect(page.getByText(/OCR · affidabilità \d+%/)).toBeVisible();
  // The recognised Italian text is there, accents included, and the syllabus link works on it.
  await expect(
    page.getByText(/La gittata sistolica è la differenza tra il volume telediastolico/).first(),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ciclo cardiaco' }).first()).toBeVisible();
  expect(foreign, 'requests to other origins').toEqual([]);
});
