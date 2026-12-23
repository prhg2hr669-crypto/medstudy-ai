import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/**
 * How far the page runs off the right edge, in CSS pixels. Measured against
 * the width of the document, not window.innerWidth: a phone browser widens the
 * latter to fit whatever overflows, so the difference would always be zero.
 */
async function overflowOf(page: Page, path: string): Promise<number> {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test('on a phone the main screens fit the width', async ({ page }) => {
  for (const path of [
    '/oggi',
    '/professore',
    '/piano',
    '/esami',
    '/universo',
    '/ospedale',
    '/biolab',
    '/biolab/cellula',
    '/anatomia',
    '/argomenti',
    '/argomenti/cv.clin.stroke_prevention_af',
    '/progressi',
    '/profilo',
    '/heartlab',
    '/heartlab/ecg',
    '/heartlab/ecg?mode=lettura',
    '/heartlab/eco?vista=psax_av',
    '/heartlab/eco?mode=riconosci&seed=4242',
    '/heartlab/vr',
    '/quiz',
    '/flashcard',
    '/orale',
    '/documenti',
  ]) {
    expect.soft(await overflowOf(page, path), `${path} scrolls sideways`).toBeLessThanOrEqual(1);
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

test('on a phone HeartLab pauses, jumps to a phase and applies a pathology', async ({ page }) => {
  await page.goto('/heartlab');
  await expect(page.getByRole('region', { name: 'Cuore 3D' }).locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: /^Metti in pausa/ }).tap();
  await expect(page.getByRole('button', { name: /^Avvia/ })).toBeVisible();
  await page.getByRole('button', { name: 'Vista posteriore' }).tap();
  const ejection = page
    .getByRole('navigation', { name: 'Fasi del ciclo cardiaco' })
    .getByRole('button', { name: /Eiezione rapida/ });
  await ejection.tap();
  await expect(ejection).toHaveAttribute('aria-current', 'step');
  await page.getByRole('button', { name: 'Stenosi aortica' }).tap();
  await expect(page.getByText(/differenza dal normale/).first()).toBeVisible();
});

test('on a phone Anatomia opens a structure card and starts the quiz', async ({ page }) => {
  await page.goto('/anatomia?structure=aorta');
  await expect(page.getByRole('region', { name: 'Cuore 3D' }).locator('canvas')).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Aorta' })).toBeVisible();
  await page.getByRole('button', { name: 'Mettiti alla prova' }).tap();
  await expect(page.getByText(/Trova la struttura · 1\//)).toBeVisible();
});

test('on a phone the navigation is always at hand', async ({ page }) => {
  await page.goto('/oggi');
  const bar = page.getByRole('navigation', { name: 'Navigazione principale' });
  await expect(bar.getByRole('link', { name: 'Oggi' })).toHaveAttribute('aria-current', 'page');
  await bar.getByRole('link', { name: 'HeartLab' }).tap();
  await expect(page).toHaveURL(/\/heartlab$/);
  // Everything else is in the sheet, that keeps the keyboard and gives it back.
  const more = bar.getByRole('button', { name: 'Altro' });
  await more.tap();
  const sheet = page.getByRole('dialog', { name: 'Tutti gli ambienti' });
  for (let i = 0; i < 25; i++) await page.keyboard.press('Tab');
  await expect(sheet.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(more).toBeFocused();
  await more.tap();
  await sheet.getByRole('link', { name: 'Progressi' }).tap();
  await expect(page).toHaveURL(/\/progressi$/);
  await expect(sheet).toBeHidden();
});

test('on a phone the cardiac cycle is drawn whole, in letters that can be read', async ({ page }) => {
  await page.goto('/heartlab');
  const diagram = page.getByRole('img', { name: /^Diagramma di Wiggers/ });
  await diagram.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      diagram.evaluate((svg: SVGSVGElement) => {
        const text = [...svg.querySelectorAll('text')].find((t) => t.textContent === 'Pressioni (mmHg)')!;
        return { cut: svg.scrollWidth > svg.parentElement!.clientWidth, letters: parseFloat(text.getAttribute('font-size')!) * svg.getScreenCTM()!.a };
      }),
    )
    .toEqual({ cut: false, letters: expect.closeTo(10.5, 0) });
});

test('on a phone nothing covers the credit of the anatomical atlas', async ({ page }) => {
  for (const path of ['/heartlab', '/anatomia']) {
    await page.goto(path);
    const scene = page.getByRole('region', { name: 'Cuore 3D' });
    const credit = (await scene.getByRole('link', { name: /HuBMAP Human Reference Atlas/ }).boundingBox())!;
    for (const button of await scene.getByRole('button', { name: /^Vista / }).all()) {
      const box = (await button.boundingBox())!;
      const apart =
        box.x >= credit.x + credit.width ||
        box.x + box.width <= credit.x ||
        box.y >= credit.y + credit.height ||
        box.y + box.height <= credit.y;
      expect(apart, `${path}: ${await button.getAttribute('aria-label')} covers the credit`).toBe(true);
    }
  }
});
