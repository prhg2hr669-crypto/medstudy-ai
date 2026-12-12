import { STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import { echoQuizCase } from '../src/lib/echo/quiz';
import { ECHO_VIEW_BY_ID } from '../src/lib/echo/views';
import { expect, test } from './fixtures';

test('Echo planes: a standard view, the transducer sliders and the nearest view', async ({ page }) => {
  await page.goto('/heartlab/eco?vista=a4c');
  await expect(page.getByRole('heading', { level: 2, name: 'Apicale 4 camere' })).toBeVisible();
  // The image is drawn from the 3D model, labelled with what the plane cuts.
  await expect(
    page.getByRole('img', {
      name: /^Immagine ecografica sintetica, Apicale 4 camere\. Nel piano: .*Ventricolo sinistro/,
    }),
  ).toBeVisible();
  await expect(page.getByText('Vista standard: Apicale 4 camere')).toBeVisible();
  // The cut heart beside it.
  await expect(page.getByRole('region', { name: 'Il piano nel cuore 3D' }).locator('canvas')).toBeVisible();

  // About 60° counterclockwise: the two-chamber view, found by hand.
  const rotation = page.getByRole('slider', { name: 'Rotazione' });
  await rotation.fill('-61');
  await expect(page.getByText('Vista standard: Apicale 2 camere')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Apicale 2 camere' })).toBeVisible();
  await expect(page).toHaveURL(/vista=a2c/);
  // The right heart leaves the plane.
  await expect(page.getByRole('img', { name: /Apicale 2 camere\. Nel piano:/ })).not.toHaveAccessibleName(
    /Ventricolo destro/,
  );

  // Between two views: off the standard poses, with a way back to the nearest.
  await rotation.fill('-95');
  await expect(page.getByText(/^Vista più vicina: Apicale 3 camere/)).toBeVisible();
  await page.getByRole('button', { name: 'Vai alla vista' }).click();
  await expect(page.getByText('Vista standard: Apicale 3 camere (asse lungo apicale)')).toBeVisible();

  // Another window from the list; the short-axis levels by tilting.
  await page
    .getByRole('navigation', { name: 'Viste standard' })
    .getByRole('button', { name: 'Parasternale asse corto, valvola aortica' })
    .click();
  await expect(page.getByRole('heading', { level: 2, name: 'Parasternale asse corto, valvola aortica' })).toBeVisible();
  await expect(page).toHaveURL(/vista=psax_av/);
  await page.getByRole('slider', { name: 'Inclinazione' }).fill('-16');
  await expect(page.getByText('Vista standard: Parasternale asse corto, muscoli papillari')).toBeVisible();
  await expect(page.getByRole('img', { name: /Muscolo papillare anterolaterale/ })).toBeVisible();
});

test('Riconosci la vista: an unlabelled image, graded again on the server and saved', async ({ page }) => {
  const seed = 4242;
  const kase = echoQuizCase(seed);
  const view = ECHO_VIEW_BY_ID.get(kase.viewId)!;
  const target = STRUCTURE_BY_ID.get(kase.target)!.names.it;

  await page.goto(`/heartlab/eco?mode=riconosci&seed=${seed}`);
  await expect(page.getByRole('tab', { name: 'Riconosci la vista' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('img', { name: /senza etichette/ })).toBeVisible();

  const quiz = page.getByRole('complementary', { name: 'Riconosci la vista' });
  await quiz.getByRole('radiogroup', { name: 'Vista' }).getByRole('radio', { name: view.title, exact: true }).click();
  await quiz
    .getByRole('radiogroup', { name: 'Struttura indicata dalla freccia' })
    .getByRole('radio', { name: target, exact: true })
    .click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/v1/echo/quiz') && r.request().method() === 'POST');
  await quiz.getByRole('button', { name: 'Verifica' }).click();
  const response = await saved;
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ viewId: kase.viewId, target: kase.target, score: 2, max: 2 });

  const outcome = quiz.getByRole('region', { name: 'Esito' });
  await expect(outcome.getByText('Salvata nei tuoi progressi.')).toBeVisible();
  await expect(outcome.getByText('Corretto', { exact: true })).toHaveCount(2);
  // Now labelled, with the plane in the 3D heart.
  await expect(
    page.getByRole('img', { name: `Immagine ecografica sintetica, ${view.title}; la freccia indica ${target}.` }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: view.title })).toBeVisible();

  // The same view, open in Esplora.
  await outcome.getByRole('button', { name: 'Apri questa vista in Esplora' }).click();
  await expect(page).toHaveURL(new RegExp(`vista=${view.id}`));

  // The answer counts for the topic in the learner model.
  await page.goto('/progressi');
  await expect(page.getByRole('link', { name: 'Ecocardiografia: finestre e viste standard' })).toBeVisible();
});
