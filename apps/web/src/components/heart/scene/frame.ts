import type * as THREE from 'three';
import type { Sample } from '@medstudy/physio';
import { SAMPLE_DT, type Beat } from '../beat';
import type { BeatClock } from '../clock';
import type { SceneFlash } from '../views';
import type { HeartModel } from './model';
import { CRITICAL, ICE, OK, VALVE_OF } from './palette';
import type { Derived } from './signals';

/** The heart at one instant of the beat. Outside React: plain mutation of three objects, every frame. */

export interface FrameInput {
  beat: Beat | null;
  clock: BeatClock | null;
  derived: Derived | null;
  selected: string | null;
  hovered: string | null;
  flash: SceneFlash | null;
  flashAge: number;
  flow: boolean;
}

/** Volumes of the chambers between two samples of the beat, ml. */
function volumesAt({ samples }: Beat, t: number) {
  const x = Math.max(0, t / SAMPLE_DT);
  const i = Math.floor(x) % samples.length;
  const [a, b] = [samples[i]!, samples[(i + 1) % samples.length]!];
  const mix = (key: 'vlv' | 'vrv' | 'vla' | 'vra') => a[key] + (b[key] - a[key]) * (x - Math.floor(x));
  return { lv: mix('vlv'), rv: mix('vrv'), la: mix('vla'), ra: mix('vra') };
}

/** How long the answer to a quiz stays lit, s. */
export const FLASH = 1.8;

/** Light of their own: open valves, the answer to a quiz, what is pointed at or selected. */
function applyGlow(model: HeartModel, f: FrameInput, s: Sample | null) {
  for (const n of model.nodes.values()) {
    const { uGlow } = n.material.tissue;
    const glow = (colour: THREE.Color, k: number) => uGlow.value.set(colour.r, colour.g, colour.b, k);
    const valve = VALVE_OF[n.id];
    if (f.selected === n.id) glow(ICE, 0.55);
    else if (f.flash && f.flash.id === n.id && f.flashAge < FLASH) glow(f.flash.tone === 'ok' ? OK : CRITICAL, 1 - f.flashAge / FLASH);
    else if (f.hovered === n.id) glow(ICE, 0.28);
    else if (valve && s?.valves[valve]) glow(ICE, 0.4);
    else glow(ICE, 0);
  }
}

/** How strongly the impulse lights the fibres that lead it, and the muscle. */
const SPARK = { fibres: 1.5, muscle: 0.55 };

function applyImpulse(model: HeartModel, t: number, derived: Derived | null) {
  for (const n of model.nodes.values()) {
    const now = derived && model.impulse.now(n.id, t, derived);
    n.material.tissue.uNow.value.set(now ?? 0, now === null ? 0 : n.layer === 'conduction' ? SPARK.fibres : SPARK.muscle);
  }
}

export function updateHeart(model: HeartModel, f: FrameInput) {
  const { beat, clock, derived } = f;
  let s: Sample | null = null;
  let t = 0;
  if (beat && clock && derived && beat.samples.length) {
    t = clock.t;
    s = beat.samples[Math.min(beat.samples.length - 1, Math.max(0, Math.floor(t / SAMPLE_DT)))]!;
  }
  model.movement.follow(s && beat ? volumesAt(beat, t) : null);
  applyGlow(model, f, s);
  applyImpulse(model, t, s && derived);
  model.blood.update(s && derived && f.flow ? { blood: derived.blood, t } : null, (id) => !!model.nodes.get(id)?.mesh.visible);
}
