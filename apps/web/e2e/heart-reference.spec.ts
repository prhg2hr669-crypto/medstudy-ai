import type { Locator, Page } from '@playwright/test';
import { PHASES, type Phase } from '@medstudy/physio';
import { VIEW_LABELS } from '../src/components/heart/views';
import { expect, test as base } from './fixtures';

/**
 * Reference pictures of the 3D heart (e2e/reference). The other tests check
 * that the scene opens and reacts; only these notice a coronary artery that
 * leaves its groove or a valve that disappears.
 *
 * Everything that moves is stopped first: the beat is paused on a phase and
 * the camera has landed. A change that is meant to alter the heart updates the
 * pictures in the same commit (`pnpm --filter @medstudy/web e2e:reference`),
 * so the review shows the heart before and after.
 */

declare global {
  interface Window {
    /** Hold the page's animation frames, or let them go again. */
    holdFrames: (hold: boolean) => void;
  }
}

/**
 * Software rendering draws five or six frames a second, and one capture waits
 * for a dozen. The page's frames can be held once the picture is the right
 * one: the canvas keeps what it last drew and the capture is immediate.
 */
const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      const request = window.requestAnimationFrame.bind(window);
      let held: FrameRequestCallback[] | null = null;
      window.requestAnimationFrame = (callback) => (held ? held.push(callback) : request(callback));
      window.holdFrames = (hold) => {
        const waiting = held ?? [];
        held = hold ? waiting : null;
        if (!hold) for (const callback of waiting) request(callback);
      };
    });
    await provide(page);
  },
});

const heart = (page: Page) => page.getByRole('region', { name: 'Cuore 3D' }).locator('canvas');
const phaseButton = (page: Page, phase: Phase) =>
  page.getByRole('navigation', { name: 'Fasi del ciclo cardiaco' }).getByRole('button').nth(PHASES.indexOf(phase));

async function sceneReady(page: Page) {
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect(page.getByText('Carico il cuore 3D…')).toHaveCount(0);
}

/** Compares with the reference once the scene has redrawn; a camera flight takes 0.85 s of scene time. */
async function matches(page: Page, target: Locator, name: string, { flight = false } = {}) {
  if (flight) await page.waitForTimeout(1_000);
  await page.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
  await page.evaluate(() => window.holdFrames(true));
  await expect.soft(target).toHaveScreenshot(`${name}.png`);
  await page.evaluate(() => window.holdFrames(false));
}

test('Anatomia: the heart at rest from every side', async ({ page }) => {
  await page.goto('/anatomia');
  await sceneReady(page);
  await matches(page, heart(page), 'rest-hero');
  for (const [view, { label }] of Object.entries(VIEW_LABELS)) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await matches(page, heart(page), `rest-${view}`, { flight: true });
  }
});

test('Anatomia: transparent walls show the valves and the conduction system', async ({ page }) => {
  await page.goto('/anatomia');
  await page.getByRole('button', { name: 'Trasparenza' }).click();
  await sceneReady(page);
  await matches(page, heart(page), 'rest-transparent');
});

test('HeartLab: the heart in each phase of the beat', async ({ page }) => {
  await page.goto('/heartlab?phase=atrial_systole');
  await sceneReady(page);
  for (const phase of PHASES) {
    await phaseButton(page, phase).click();
    await matches(page, heart(page), `beat-${phase.replaceAll('_', '-')}`);
  }
});

test('HeartLab: blood flow at peak ejection and at peak filling', async ({ page }) => {
  await page.goto('/heartlab?phase=atrial_systole');
  await sceneReady(page);
  const time = page.getByRole('slider', { name: 'Posizione nel ciclo cardiaco' });
  await time.fill('0.35');
  await matches(page, heart(page), 'flow-ejection');
  await time.fill('0.65');
  await matches(page, heart(page), 'flow-filling');
});

test('HeartLab: the outer surface with full and with empty ventricles', async ({ page }) => {
  await page.goto('/heartlab?phase=isovolumetric_contraction');
  await page.getByRole('button', { name: 'Interno' }).click();
  await page.getByRole('button', { name: 'Flusso' }).click();
  await sceneReady(page);
  await matches(page, heart(page), 'surface-full');
  await phaseButton(page, 'isovolumetric_relaxation').click();
  await matches(page, heart(page), 'surface-empty');
});

test('HeartLab: the diagrams of the healthy heart', async ({ page }) => {
  await page.goto('/heartlab?phase=reduced_ejection');
  await sceneReady(page);
  const wiggers = page.locator('#diagram-wiggers svg').last();
  await matches(page, wiggers, 'diagram-wiggers');
  for (const label of ['CM', 'AA', 'CA', 'AM', 'S1', 'S2']) await expect(wiggers).toContainText(label);
  const loop = page.locator('#diagram-pv_loop svg').last();
  await matches(page, loop, 'diagram-pv-loop');
  for (const label of ['CM', 'AA', 'CA', 'AM', 'ESPVR', 'EDPVR', /GS \d+ mL/]) await expect(loop).toContainText(label);
});

test('Piani eco: the heart cut along the four-chamber plane', async ({ page }) => {
  await page.goto('/heartlab/eco?vista=a4c');
  await sceneReady(page);
  // The heart turns to face the plane as the echo screen shows it.
  await matches(page, page.getByRole('region', { name: 'Il piano nel cuore 3D' }).locator('canvas'), 'echo-four-chamber', {
    flight: true,
  });
});
