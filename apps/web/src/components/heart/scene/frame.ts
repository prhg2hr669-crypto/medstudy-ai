import * as THREE from 'three';
import type { Sample } from '@medstudy/physio';
import { SAMPLE_DT, type Beat } from '../beat';
import type { BeatClock } from '../clock';
import type { SceneFlash } from '../views';
import { updateJets, updateParticles } from './flow';
import type { HeartModel } from './model';
import { BLACK, CRITICAL, GOLD, ICE, OK, VALVE_OF } from './palette';
import { activationGlow, type Derived } from './signals';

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

const K_SCALE = 0.75;
/** Size of a chamber for a volume relative to its mean over the beat. */
export const scaleFor = (ratio: number) =>
  Math.min(1.16, Math.max(0.84, 1 + K_SCALE * (Math.cbrt(Math.max(0.05, ratio)) - 1)));
const residual = (own: number, group: number) => Math.min(1.08, Math.max(0.92, own / group));

/** Volumes → size of the chambers. */
function applyVolumes(model: HeartModel, beat: Beat | null, s: Sample | null) {
  const { ventricles, atria, pivots } = model;
  if (!s || !beat) {
    for (const g of [ventricles, atria, pivots.lv, pivots.rv, pivots.la, pivots.ra]) g.scale.setScalar(1);
    return;
  }
  const mv = beat.meanVolume;
  const sv = scaleFor((s.vlv + s.vrv) / (mv.lv + mv.rv));
  const sa = scaleFor((s.vla + s.vra) / (mv.la + mv.ra));
  ventricles.scale.setScalar(sv);
  atria.scale.setScalar(sa);
  pivots.lv.scale.setScalar(residual(scaleFor(s.vlv / mv.lv), sv));
  pivots.rv.scale.setScalar(residual(scaleFor(s.vrv / mv.rv), sv));
  pivots.la.scale.setScalar(residual(scaleFor(s.vla / mv.la), sa));
  pivots.ra.scale.setScalar(residual(scaleFor(s.vra / mv.ra), sa));
}

const _color = new THREE.Color();

/** Emissive light: open valves, electrical activation, quiz flash, hover and selection. */
function applyGlow(model: HeartModel, f: FrameInput, s: Sample | null, t: number) {
  for (const n of model.nodes.values()) {
    _color.copy(BLACK);
    let k = 0;
    if (n.layer === 'conduction') {
      _color.copy(GOLD);
      k = 0.28;
    }
    if (s && f.derived) {
      const valve = VALVE_OF[n.id];
      if (valve && s.valves[valve]) {
        _color.copy(ICE);
        k = 0.6;
      }
      const g = activationGlow(n.id, t, f.derived);
      if (g > 0) {
        _color.copy(GOLD);
        k = Math.max(k, n.layer === 'conduction' ? 0.28 + 1.5 * g : 0.24 * g);
      }
    }
    if (f.flash && f.flash.id === n.id && f.flashAge < 1.8) {
      _color.copy(f.flash.tone === 'ok' ? OK : CRITICAL);
      k = Math.max(k, 0.8 * (1 - f.flashAge / 1.8));
    }
    if (f.hovered === n.id && f.selected !== n.id) {
      _color.lerp(ICE, 0.7);
      k = Math.max(k, 0.22);
    }
    if (f.selected === n.id) {
      _color.copy(ICE);
      k = Math.max(k, 0.5);
    }
    n.material.emissive.copy(_color);
    n.material.emissiveIntensity = k;
  }
}

export function updateHeart(model: HeartModel, f: FrameInput, mem: { prevT: number | null }) {
  const { beat, clock, derived } = f;
  let s: Sample | null = null;
  let t = 0;
  let index = 0;
  if (beat && clock && derived && beat.samples.length) {
    t = clock.t;
    index = Math.min(beat.samples.length - 1, Math.max(0, Math.floor(t / SAMPLE_DT)));
    s = beat.samples[index]!;
  }
  applyVolumes(model, beat, s);
  applyGlow(model, f, s, t);
  updateJets(model.jets, s, f.flow);
  updateParticles(model, s && derived ? { sample: s, index, t, derived } : null, f.flow, mem);
}
