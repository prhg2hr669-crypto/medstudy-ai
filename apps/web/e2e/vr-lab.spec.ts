import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/**
 * The immersive HeartLab. There is no headset in CI, so the page is tested
 * twice: on a screen, the way most students will meet it, and inside an
 * immersive session run against iwer, Meta's WebXR emulator, which the
 * page installs only with `?emulatore=1`. The emulator proves the session,
 * the controllers and the gestures are wired; it says nothing about how the
 * scene feels on real hardware, which nobody has tried yet.
 */

/** Every request the page makes must stay on this origin: no CDN, no fonts, no controller profiles from elsewhere. */
function watchRequests(page: Page): string[] {
  const outside: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')
      outside.push(r.url());
  });
  return outside;
}

type Side = 'left' | 'right';
type Point = [number, number, number];
interface EmulatedController {
  position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
  quaternion: { set(x: number, y: number, z: number, w: number): void };
  setButtonValueImmediate(id: string, value: number): void;
}
interface Emulated {
  __medstudyXrDevice: { controllers: Record<Side, EmulatedController> };
  __medstudyXrStore: { getState(): { session: { requestAnimationFrame(cb: () => void): number } | null } };
}

/** Puts one emulated controller somewhere in the room (metres, standing frame), pointing straight ahead. */
async function hand(page: Page, side: Side, at: Point) {
  await page.evaluate(
    ({ side, at }) => {
      const c = (window as unknown as Emulated).__medstudyXrDevice.controllers[side];
      c.position.set(at[0], at[1], at[2]);
      c.quaternion.set(0, 0, 0, 1);
    },
    { side, at },
  );
}

/** Squeezes (1) or releases (0) the grip button of one emulated controller. */
async function squeeze(page: Page, side: Side, value: 0 | 1) {
  await page.evaluate(
    ({ side, value }) =>
      (window as unknown as Emulated).__medstudyXrDevice.controllers[side].setButtonValueImmediate('squeeze', value),
    { side, value },
  );
}

/** Waits for `n` frames of the immersive session, so every change above has reached the scene. */
async function frames(page: Page, n = 3) {
  await page.evaluate(
    (n) =>
      new Promise<void>((done) => {
        const session = (window as unknown as Emulated).__medstudyXrStore.getState().session;
        if (!session) return done();
        let left = n;
        const tick = () => (--left <= 0 ? done() : void session.requestAnimationFrame(tick));
        session.requestAnimationFrame(tick);
      }),
    n,
  );
}

/**
 * Moves both controllers from where they are to `to`, a few millimetres in
 * each frame of the session, the way hands move. A controller that leaps
 * further than ten centimetres in a frame (at headset frame rates) is treated
 * as a tracking glitch, not as a gesture.
 */
async function sweep(page: Page, to: Record<Side, Point>, steps = 12) {
  await page.evaluate(
    async ({ to, steps }) => {
      const { __medstudyXrDevice: device, __medstudyXrStore: store } = window as unknown as Emulated;
      const sides = Object.keys(to) as Side[];
      const from = sides.map((side) => {
        const p = device.controllers[side].position;
        return [p.x, p.y, p.z];
      });
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        sides.forEach((side, j) => {
          const a = from[j]!;
          const b = to[side];
          device.controllers[side].position.set(
            a[0]! + (b[0] - a[0]!) * k,
            a[1]! + (b[1] - a[1]!) * k,
            a[2]! + (b[2] - a[2]!) * k,
          );
        });
        await new Promise<void>((next) => store.getState().session!.requestAnimationFrame(() => next()));
      }
    },
    { to, steps },
  );
}

const zoomOf = async (page: Page) =>
  Number((await page.getByText(/× dimensione reale$/).innerText()).replace(/×.*/, '').replace(',', '.'));

test('immersive heart on a screen: the probe lands where you click and finds the nearest standard view', async ({
  page,
}) => {
  const outside = watchRequests(page);
  await page.goto('/heartlab/vr');
  await expect(page.getByRole('heading', { level: 1, name: 'Il cuore, nella stanza.' })).toBeVisible();
  await expect(page.getByText('Prototipo WebXR')).toBeVisible();
  await expect(page.getByRole('link', { name: /Cuore immersivo/ }).first()).toBeVisible();

  // This browser has no headset: both ways in say so, and say what is needed.
  await expect(page.getByText('VR non disponibile')).toBeVisible();
  await expect(page.getByText('AR non disponibile')).toBeVisible();
  await expect(page.getByText(/Serve un telefono Android con Chrome/)).toBeVisible();

  const room = page.getByTestId('room');
  await expect(room).toHaveAttribute('data-state', 'live', { timeout: 30_000 });
  await expect(page.getByText('Prendi la sonda per sapere a quale vista standard somiglia')).toBeVisible();

  // Take the probe and put it on the heart with a click.
  await page.getByRole('checkbox', { name: 'Prendi la sonda' }).check();
  await expect(page.getByText('Clicca sul cuore per appoggiarci la sonda.')).toBeVisible();
  const canvas = room.locator('canvas');
  const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
  await expect(page.getByText(/^Vista (riconosciuta|più vicina)$/)).toBeVisible();

  // Aligning puts the transducer exactly on the standard pose of that view.
  await page.getByRole('button', { name: 'Allinea alla vista standard' }).click();
  await expect(page.getByText('Allineata alla posizione standard.')).toBeVisible();
  await expect(page.getByText('Vista riconosciuta')).toBeVisible();
  await expect(page.getByText('0.0 cm')).toBeVisible();

  // Turning the probe on its axis leaves the standard plane.
  await page.getByRole('slider', { name: 'Rotazione' }).fill('40');
  await expect(page.getByText('Allineata alla posizione standard.')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Allinea alla vista standard' })).toBeVisible();

  // What is simulated, what is not, and what has never been tried on a headset.
  await page.getByText('Che cosa è simulato, e che cosa non è ancora provato').click();
  await expect(page.getByText('Non provato su un dispositivo.')).toBeVisible();
  await expect(page.getByText(/Guyton e Hall.*cap\. 9/)).toBeVisible();
  await expect(page.getByText(/HuBMAP Human Reference Atlas, cuore maschile/)).toBeVisible();

  expect(outside, 'requests that left the site').toEqual([]);
});

test('immersive heart in an emulated headset: the left controller is the probe, two hands resize the heart', async ({
  page,
}) => {
  const outside = watchRequests(page);
  await page.goto('/heartlab/vr?emulatore=1');
  await expect(page.getByText('Visore emulato.')).toBeVisible();

  const enter = page.getByRole('button', { name: 'Entra in VR' });
  await expect(enter).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('checkbox', { name: 'Prendi la sonda' }).check();
  await enter.click();
  await expect(page.getByText(/^Sessione immersiva in corso\./)).toBeVisible();
  // No error under the buttons (the empty alert is Next.js's route announcer).
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);

  // The heart floats at arm's length, twice life size.
  await expect(page.getByText('2.0× dimensione reale')).toBeVisible();

  // The left controller is the transducer: away from the heart it reads nothing...
  await hand(page, 'left', [-0.7, 0.9, 0.3]);
  await expect(page.getByText('Avvicina al cuore il controller sinistro: è la sonda.')).toBeVisible();
  // ...held against it, the plane it cuts is compared with the standard views.
  await hand(page, 'left', [0, 1.3, -0.35]);
  await expect(page.getByText(/^Vista (riconosciuta|più vicina)$/)).toBeVisible();
  // In the headset the hand does the aligning, so the page does not offer to.
  await expect(page.getByRole('button', { name: 'Allinea alla vista standard' })).toHaveCount(0);

  // Hands in place 20 cm apart, then both grips squeezed, as a person does.
  // (The emulator teleports a controller; squeezed in the same instant, it
  // can be read at its old place for a frame, which no real hand does.)
  await hand(page, 'left', [-0.1, 1.3, -0.5]);
  await hand(page, 'right', [0.1, 1.3, -0.5]);
  await frames(page);
  await squeeze(page, 'left', 1);
  await squeeze(page, 'right', 1);
  await expect(page.getByText('In mano', { exact: true })).toBeVisible();
  const before = await zoomOf(page);
  expect(before).toBeCloseTo(2, 1);

  // Hands drawn apart to twice the distance: the heart doubles.
  await sweep(page, { left: [-0.2, 1.3, -0.5], right: [0.2, 1.3, -0.5] });
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(before * 1.8);
  expect(await zoomOf(page)).toBeLessThan(before * 2.2);

  // Let go: the heart stays where it was left, at its new size.
  await squeeze(page, 'left', 0);
  await squeeze(page, 'right', 0);
  await expect(page.getByText('In mano', { exact: true })).toBeHidden();
  expect(await zoomOf(page)).toBeGreaterThan(before * 1.8);

  expect(outside, 'requests that left the site').toEqual([]);
});
