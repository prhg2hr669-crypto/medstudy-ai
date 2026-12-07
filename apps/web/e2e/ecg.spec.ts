import type { Page } from '@playwright/test';
import {
  ECG_PATTERN_BY_ID,
  STEP_BY_ID,
  axisCategory,
  patternFacts,
  readingCase,
  readingKeyFor,
  type StepId,
} from '@medstudy/sim/ecg-lab';
import { expect, test } from './fixtures';

/** The text of an answer of a step of the guided reading. */
const option = (step: StepId, value: string) => STEP_BY_ID.get(step)!.options!.find((o) => o.value === value)!.label;

/** The interval the calipers show, in ms. */
async function caliperMs(page: Page): Promise<number> {
  const text = await page.getByText(/^Compasso: \d+ ms/).textContent();
  return Number(/(\d+) ms/.exec(text ?? '')![1]);
}

test('ECG lab: a pattern, its parameters, the calipers and the ladder diagram', async ({ page }) => {
  await page.goto('/heartlab/ecg?pattern=avb1');
  await expect(page.getByRole('heading', { level: 2, name: 'Blocco AV di primo grado' })).toBeVisible();
  await expect(page.getByRole('img', { name: /ECG sintetico didattico a 12 derivazioni/ })).toBeVisible();
  // What the model measures on the drawing.
  const facts = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Che cosa leggerebbe un lettore attento' }) });
  await expect(facts.getByText('280 ms', { exact: true })).toBeVisible();

  // A longer PR on the slider: the drawing and the measurements follow, and the link keeps it.
  await page.getByRole('slider', { name: 'Intervallo PR' }).fill('340');
  await expect(facts.getByText('340 ms', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/pattern=avb1.*pr=340/);

  // The calipers start on the first R–R; an arrow moves an arm by one small square (40 ms).
  const before = await caliperMs(page);
  await page.getByRole('slider', { name: 'Braccio destro del compasso' }).press('ArrowRight');
  await expect.poll(() => caliperMs(page)).toBe(before + 40);

  // The ladder diagram under the strip is on by default; its button hides it.
  const ladder = page.getByRole('button', { name: 'Diagramma a scala' });
  await expect(ladder).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: /con il diagramma a scala/ })).toBeVisible();
  await ladder.click();
  await expect(page.getByRole('group', { name: 'Striscia del ritmo in II, 10 secondi', exact: true })).toBeVisible();

  // Another pattern from the list, with a choice parameter.
  await page.getByRole('navigation', { name: 'Quadri ECG' }).getByRole('button', { name: 'Flutter atriale' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Flutter atriale' })).toBeVisible();
  await page
    .getByRole('radiogroup', { name: 'Conduzione atrioventricolare' })
    .getByRole('radio', { name: '4:1' })
    .click();
  await expect(facts.getByText('75 al minuto', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/pattern=flutter.*ratio=4/);
});

test('ECG lab: a guided reading answered step by step, graded again and saved', async ({ page }) => {
  const seed = 424242;
  const kase = readingCase(seed, ['av']);
  const pattern = ECG_PATTERN_BY_ID.get(kase.patternId)!;
  const key = readingKeyFor(pattern, kase.values);
  const facts = patternFacts(pattern, kase.values, seed);

  await page.goto(`/heartlab/ecg?mode=lettura&seed=${seed}&gruppo=av`);
  await expect(page.getByRole('tab', { name: 'Lettura guidata' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText(`tracciato n. ${seed}`)).toBeVisible();

  const reading = page.getByRole('complementary', { name: 'Lettura guidata' });
  const confirm = async () => {
    await reading.getByRole('button', { name: 'Verifica' }).click();
    await expect(reading.getByText('Corretto', { exact: true })).toBeVisible();
  };

  // The reading is sent as soon as the last step is checked.
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/ecg/readings') && r.request().method() === 'POST',
  );
  await reading.getByRole('spinbutton', { name: 'Frequenza ventricolare' }).fill(String(facts.ventricularRate));
  await confirm();
  const answers: [StepId, string][] = [
    ['rhythm', option('rhythm', facts.regularity)],
    ['p', option('p', key.p[0]!)],
    ['pr', option('pr', key.pr[0]!)],
    ['qrs', option('qrs', key.qrs[0]!)],
    ['axis', option('axis', axisCategory(facts.axis))],
    ['st', option('st', key.st[0]!)],
    ['diagnosis', pattern.title],
  ];
  for (const [, label] of answers) {
    await reading.getByRole('button', { name: 'Avanti' }).click();
    await reading.getByRole('radio', { name: label, exact: true }).click();
    await confirm();
  }

  const response = await saved;
  await reading.getByRole('button', { name: 'Vedi l’esito' }).click();
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ patternId: pattern.id, score: 8, max: 8 });

  const outcome = page.getByRole('region', { name: 'Esito della lettura' });
  await expect(outcome.getByText(pattern.title, { exact: true })).toBeVisible();
  await expect(outcome.getByText('Salvata nei tuoi progressi.')).toBeVisible();
  await outcome.getByRole('button', { name: 'Rivedi con diagramma e mappa' }).click();
  await expect(page.getByRole('group', { name: /con il diagramma a scala/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Schema del sistema di conduzione/ })).toBeVisible();

  // The reading counts for the topic in the learner model.
  await page.goto('/progressi');
  await expect(page.getByRole('link', { name: 'Blocchi atrioventricolari' })).toBeVisible();
});
