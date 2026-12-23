import type * as THREE from 'three';

/** How much of the look of the tissue is drawn: as much as the device can, or as the person chooses. */

export const LEVELS = {
  alta: { relief: true, coat: true, shadows: true, dpr: 2 },
  media: { relief: true, coat: false, shadows: false, dpr: 1.5 },
  leggera: { relief: false, coat: false, shadows: false, dpr: 1 },
} as const;
export type Level = keyof typeof LEVELS;
export type Quality = (typeof LEVELS)[Level];
const ORDER = Object.keys(LEVELS) as Level[];

const CHOICE = 'medstudy:3d';
/** What the person has chosen, once read; null leaves it to the app. */
let choice: Level | null | undefined;
/** Kept while the page lives, so that a scene opened later starts where the last one ended. */
let automatic: Level | null = null;

const watchers = new Set<() => void>();
/** Calls back when the level may have changed, by the person or by the app. */
export function watchLevel(changed: () => void) {
  watchers.add(changed);
  return () => void watchers.delete(changed);
}

export function chosenLevel(): Level | null {
  if (choice === undefined) {
    choice = null;
    try {
      const level = localStorage.getItem(CHOICE);
      if (level && level in LEVELS) choice = level as Level;
    } catch {
      // Storage can be closed to the page: then the app decides.
    }
  }
  return choice;
}

export function chooseLevel(level: Level | null) {
  choice = level;
  automatic = null;
  try {
    if (level) localStorage.setItem(CHOICE, level);
    else localStorage.removeItem(CHOICE);
  } catch {
    // Not remembered, but it holds for this page.
  }
  watchers.forEach((changed) => changed());
}

function firstGuess(renderer: THREE.WebGLRenderer): Level {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  // No graphics card: the processor draws every pixel.
  if (/swiftshader|llvmpipe|software|basic render/i.test(card)) return 'leggera';
  return matchMedia('(pointer: coarse)').matches ? 'media' : 'alta';
}

export function currentLevel(renderer: THREE.WebGLRenderer): Level {
  return chosenLevel() ?? (automatic ??= firstGuess(renderer));
}

/** Slower than this for a while, a scene in motion gets lighter. */
const SLOWEST = 1 / 28;
const WINDOW = 1.5;

/** Watches how long the frames of a scene in motion take. */
export class Pace {
  private time = 0;
  private frames = 0;

  /** Counts a frame; makes the scene lighter if the last ones were slow. */
  tick(dt: number, renderer: THREE.WebGLRenderer) {
    // Not a slow frame but a pause: a page in the background, a scene that was still.
    if (dt > 0.25) {
      this.time = this.frames = 0;
      return;
    }
    this.time += dt;
    this.frames++;
    if (this.time < WINDOW) return;
    const slow = this.time / this.frames > SLOWEST;
    this.time = this.frames = 0;
    const next = ORDER[ORDER.indexOf(currentLevel(renderer)) + 1];
    if (!slow || !next || chosenLevel()) return;
    automatic = next;
    watchers.forEach((changed) => changed());
  }
}
