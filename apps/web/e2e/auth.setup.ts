import { expect, test as setup } from '@playwright/test';
import { STUDENT_STATE } from '../playwright.config';

setup('a new student registers, completes onboarding and the initial check', async ({ page }) => {
  await page.goto('/registrati');
  await page.getByLabel('Nome').fill('Giulia');
  await page.getByLabel('Email').fill(`studente.${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('una-password-lunga');
  await page.getByRole('checkbox').nth(0).check();
  await page.getByRole('checkbox').nth(1).check();
  await page.getByRole('button', { name: 'Crea l’account' }).click();

  await expect(page.getByRole('heading', { name: /partiamo dal tuo corso/ })).toBeVisible();
  await page.getByRole('button', { name: '2°', exact: true }).click();
  for (let step = 0; step < 3; step++) await page.getByRole('button', { name: /Avanti/ }).click();
  await page.getByRole('button', { name: /Completa e fai la verifica iniziale/ }).click();

  await expect(page.getByRole('heading', { name: 'Da dove partiamo?' })).toBeVisible();
  await page.getByRole('button', { name: /^Inizia/ }).click();
  const done = page.getByRole('heading', { name: 'Ecco il punto di partenza.' });
  const counter = page.getByText(/^Domanda 1 di \d+$/);
  await expect(counter).toBeVisible();
  const total = Number((await counter.textContent())!.match(/di (\d+)/)![1]);
  for (let k = 1; k <= total; k++) {
    await expect(page.getByText(`Domanda ${k} di ${total}`, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Non lo so' }).click();
  }
  await expect(done).toBeVisible();
  await page.getByRole('button', { name: /Vai a Oggi/ }).click();
  await expect(page).toHaveURL(/\/oggi$/);
  await page.context().storageState({ path: STUDENT_STATE });
});
