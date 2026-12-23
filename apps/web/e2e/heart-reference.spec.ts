import type { Locator, Page } from '@playwright/test';
import { PHASES, type Phase } from '@medstudy/physio';
import { VIEW_LABELS } from '../src/components/heart/views';
import { expect, test as base } from './fixtures';

/**
 * Reference pictures of the 3D heart (e2e/reference). The other tests check
 * that the scene opens and reacts; only these notice a coronary artery that
 * leaves its groove or a valve that disappears.
 *
 * Everything that moves is stopped first: the beat is paused on a phase, and
 * the camera lands at once for whoever asks for reduced motion, as this project
 * does (playwright.config.ts). A change that is meant to alter the heart
 * updates the pictures in the same commit
 * (`pnpm --filter @medstudy/web e2e:reference`), so the review shows the heart
 * before and after.
 */

declare global {
  interface Window {
    /** Hold the page's animation frames, or let them go again. */
    holdFrames: (hold: boolean) => void;
    /** Resolves once no 3D scene of the page has drawn for a few frames. */
    drawingDone: () => Promise<void>;
  }
}

/**
 * The heart is drawn in full detail, which without a graphics card takes
 * seconds a frame, and one capture waits for a dozen of them. The page's
 * frames can be held once the picture is the right one: the canvas keeps what
 * it last drew and the capture is immediate.
 */
const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      localStorage.setItem('medstudy:3d', 'alta');
      const request = window.requestAnimationFrame.bind(window);
      let held: FrameRequestCallback[] | null = null;
      window.requestAnimationFrame = (callback) => (held ? held.push(callback) : request(callback));
      window.holdFrames = (hold) => {
        const waiting = held ?? [];
        held = hold ? waiting : null;
        if (!hold) for (const callback of waiting) request(callback);
      };
      // Every frame of a scene begins by clearing its canvas.
      let still = 0;
      const clear = WebGL2RenderingContext.prototype.clear;
      WebGL2RenderingContext.prototype.clear = function (mask) {
        still = 0;
        clear.call(this, mask);
      };
      window.drawingDone = () =>
        new Promise((done) => {
          still = 0;
          const look = () => (++still > 8 ? done() : request(look));
          request(look);
        });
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

/** Compares with the reference once the scene has drawn its last change. */
async function matches(page: Page, target: Locator, name: string) {
  // A heart that a click has scrolled out of sight is drawn again only when it comes back.
  await target.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.drawingDone());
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
    await matches(page, heart(page), `rest-${view}`);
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
  await page.getByRole('button', { name: 'Interno' }).click();
  await sceneReady(page);
  for (const phase of PHASES) {
    await phaseButton(page, phase).click();
    await matches(page, heart(page), `beat-${phase.replaceAll('_', '-')}`);
  }
});

test('HeartLab: blood flow at peak ejection and at peak filling', async ({ page }) => {
  await page.goto('/heartlab?phase=atrial_systole');
  await page.getByRole('button', { name: 'Interno' }).click();
  await sceneReady(page);
  const time = page.getByRole('slider', { name: 'Posizione nel ciclo cardiaco' });
  await time.fill('0.35');
  await matches(page, heart(page), 'flow-ejection');
  await time.fill('0.65');
  await matches(page, heart(page), 'flow-filling');
});

test('HeartLab: the outer surface with full and with empty ventricles', async ({ page }) => {
  await page.goto('/heartlab?phase=isovolumetric_contraction');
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
  const plane = page.getByRole('region', { name: 'Il piano nel cuore 3D' });
  // The heart is below the echo image, and nothing is drawn of it out of sight.
  await plane.scrollIntoViewIfNeeded();
  await sceneReady(page);
  // The heart turns to face the plane as the echo screen shows it.
  await matches(page, plane.locator('canvas'), 'echo-four-chamber');
});
