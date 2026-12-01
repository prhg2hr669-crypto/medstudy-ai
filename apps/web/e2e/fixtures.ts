import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every test fails on an uncaught exception or a console error in the page:
 * a screen that "works" while throwing is not working. Failed resource loads
 * are left to the tests that expect them (404 pages).
 */
export const test = base.extend<{ browserErrors: string[] }>({
  browserErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
      });
      await use(errors);
      expect(errors, 'errors in the browser console').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Answers whatever question the card shows: first option, "true", or a short written answer. */
export async function answerQuestion(page: Page) {
  const submit = page.getByRole('button', { name: /^(Conferma|Registra e prosegui)$/ });
  await expect(submit).toBeVisible();
  const radios = page.getByRole('radio');
  if (await radios.count()) await radios.first().click();
  else if (await page.getByRole('button', { name: 'Vero', exact: true }).count()) await page.getByRole('button', { name: 'Vero', exact: true }).click();
  else await page.getByLabel('Risposta').fill('Aumenta il precarico e quindi la gittata sistolica.');
  await submit.click();
}
