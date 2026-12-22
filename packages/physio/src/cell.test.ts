import { describe, expect, it } from 'vitest';
import {
  CELL_PRESETS,
  CURRENT_LABELS,
  currents,
  reversals,
  simulateCell,
  type CellMetrics,
  type CurrentId,
} from './cell';

const vent = (params: Parameters<typeof simulateCell>[0] = {}): CellMetrics => simulateCell(params, 2).metrics;
const node = (params: Parameters<typeof simulateCell>[0] = {}): CellMetrics =>
  simulateCell({ kind: 'pacemaker', ...params }, 2).metrics;

describe('ventricular action potential', () => {
  const base = vent();

  it('reproduces the textbook numbers of a working myocyte', () => {
    // Resting potential between −80 and −95 mV.
    expect(base.restingVm).toBeLessThan(-80);
    expect(base.restingVm).toBeGreaterThan(-95);
    // Overshoot between +15 and +45 mV, amplitude over 100 mV.
    expect(base.peakVm).toBeGreaterThan(15);
    expect(base.peakVm).toBeLessThan(45);
    expect(base.amplitude).toBeGreaterThan(100);
    // Maximum upstroke velocity of a few hundred volts per second.
    expect(base.dvdtMax).toBeGreaterThan(150);
    expect(base.dvdtMax).toBeLessThan(400);
    // A real plateau, near 0 mV, and a duration of a quarter of a second.
    expect(base.plateauVm).not.toBeNull();
    expect(base.plateauVm!).toBeGreaterThan(-15);
    expect(base.plateauVm!).toBeLessThan(25);
    expect(base.apd90!).toBeGreaterThan(200);
    expect(base.apd90!).toBeLessThan(330);
    expect(base.fired).toBe(true);
  });

  it('has a plateau rather than a triangle', () => {
    // Half of the repolarisation happens in the last fifth of the potential:
    // a cell with no plateau repolarises steadily and fails this.
    expect(base.apd50! / base.apd90!).toBeGreaterThan(0.8);
  });

  it('is refractory until it has repolarised', () => {
    expect(base.erp).not.toBeNull();
    // The refractory period ends around the end of repolarisation, never well before it.
    expect(base.erp!).toBeGreaterThan(base.apd90! * 0.85);
    expect(base.erp!).toBeLessThan(base.apd90! + 120);
  });

  it('shortens as the rate rises, and so does the refractory period', () => {
    const slow = vent({ paceHz: 0.5 });
    const fast = vent({ paceHz: 3 });
    expect(slow.apd90!).toBeGreaterThan(base.apd90!);
    expect(base.apd90!).toBeGreaterThan(fast.apd90!);
    expect(base.erp!).toBeGreaterThan(fast.erp!);
    // A fast rate also leaves less sodium current available.
    expect(fast.dvdtMax).toBeLessThan(base.dvdtMax);
  });
});

describe('what each current does', () => {
  const base = vent();

  it('I_Na sets the upstroke, not the duration', () => {
    const blocked = vent({ block: { iNa: 0.6 } });
    expect(blocked.dvdtMax).toBeLessThan(base.dvdtMax * 0.7);
    expect(blocked.peakVm).toBeLessThan(base.peakVm);
    // Repolarisation is barely touched: within 20% of the control.
    expect(Math.abs(blocked.apd90! - base.apd90!)).toBeLessThan(base.apd90! * 0.2);
  });

  it('I_to cuts the notch, so blocking it raises the plateau', () => {
    const blocked = vent({ block: { ito: 0.9 } });
    expect(blocked.plateauVm!).toBeGreaterThan(base.plateauVm! + 10);
  });

  it('I_CaL holds the plateau, so blocking it lowers and shortens it', () => {
    const blocked = vent({ block: { iCaL: 0.5 } });
    expect(blocked.plateauVm!).toBeLessThan(base.plateauVm!);
    expect(blocked.apd90!).toBeLessThan(base.apd90!);
    // The upstroke, which the sodium current makes, is unchanged.
    expect(Math.abs(blocked.dvdtMax - base.dvdtMax)).toBeLessThan(10);
  });

  it('I_Kr and I_Ks end repolarisation, so blocking either lengthens it', () => {
    const kr = vent({ block: { iKr: 0.7 } });
    const ks = vent({ block: { iKs: 0.9 } });
    expect(kr.apd90!).toBeGreaterThan(base.apd90! + 30);
    expect(ks.apd90!).toBeGreaterThan(base.apd90! + 30);
    // A longer potential means a longer refractory period.
    expect(kr.erp!).toBeGreaterThan(base.erp!);
  });

  it('I_K1 holds the resting potential and finishes phase 3', () => {
    const blocked = vent({ block: { iK1: 0.8 } });
    expect(blocked.restingVm).toBeGreaterThan(base.restingVm);
    expect(blocked.apd90!).toBeGreaterThan(base.apd90!);
  });

  it('does not fire at all without the sodium current', () => {
    const dead = vent({ block: { iNa: 1 } });
    expect(dead.fired).toBe(false);
    expect(dead.apd90).toBeNull();
    expect(dead.erp).toBeNull();
  });
});

describe('potassium and adrenergic tone', () => {
  const base = vent();

  it('hyperkalaemia depolarises the cell, slows the upstroke and shortens the potential', () => {
    const high = vent({ ko: 7 });
    expect(high.restingVm).toBeGreaterThan(base.restingVm + 4);
    expect(high.dvdtMax).toBeLessThan(base.dvdtMax);
    expect(high.apd90!).toBeLessThan(base.apd90!);
    // And it stays refractory past the end of repolarisation.
    expect(high.erp!).toBeGreaterThan(high.apd90!);
  });

  it('hypokalaemia hyperpolarises the cell and lengthens repolarisation', () => {
    const low = vent({ ko: 3 });
    expect(low.restingVm).toBeLessThan(base.restingVm - 4);
    expect(low.apd90!).toBeGreaterThan(base.apd90! + 60);
  });

  it('adrenergic tone raises the plateau and shortens repolarisation', () => {
    const beta = vent({ sympathetic: 2 });
    expect(beta.plateauVm!).toBeGreaterThan(base.plateauVm!);
    expect(beta.apd90!).toBeLessThan(base.apd90!);
  });
});

describe('nodal cell', () => {
  const base = node();

  it('beats by itself, slowly and from a shallow diastolic potential', () => {
    expect(base.fired).toBe(true);
    // An intrinsic rate in the sinus range.
    expect(base.rate!).toBeGreaterThan(70);
    expect(base.rate!).toBeLessThan(130);
    // No true resting potential: the maximum diastolic potential sits near −60 mV.
    expect(base.restingVm).toBeGreaterThan(-70);
    expect(base.restingVm).toBeLessThan(-50);
    // A slow, calcium-driven upstroke, two orders of magnitude below the ventricle.
    expect(base.dvdtMax).toBeLessThan(20);
    // And a diastolic depolarisation that climbs towards threshold.
    expect(base.phase4Slope!).toBeGreaterThan(20);
    expect(base.phase4Slope!).toBeLessThan(150);
  });

  it('has no plateau to report', () => {
    expect(base.plateauVm).toBeNull();
  });

  it('slows when the funny current is blocked', () => {
    const iva = node({ block: { iF: 0.3 } });
    expect(iva.rate!).toBeLessThan(base.rate! * 0.9);
    // The shape of the potential is left alone: it is a rate-only drug.
    expect(Math.abs(iva.peakVm - base.peakVm)).toBeLessThan(10);
    // The cell also sits lower between beats, which is more than ivabradine
    // does in life: here the funny current is the only inward one in diastole.
    expect(iva.restingVm).toBeLessThan(base.restingVm);
  });

  it('follows autonomic tone in both directions', () => {
    expect(node({ sympathetic: 1.5 }).rate!).toBeGreaterThan(base.rate!);
    const vagal = node({ sympathetic: 0.7 });
    expect(vagal.rate!).toBeLessThan(base.rate!);
    expect(vagal.phase4Slope!).toBeLessThan(base.phase4Slope!);
  });

  it('has no refractory period of its own to report', () => {
    expect(base.erp).toBeNull();
  });
});

describe('model bookkeeping', () => {
  it('puts the reversal potentials where the Nernst equation does', () => {
    const { ek, ena } = reversals({ ...simulateParams(), ko: 5.4, ki: 140, nao: 140, nai: 10 });
    expect(ek).toBeLessThan(-80);
    expect(ek).toBeGreaterThan(-95);
    expect(ena).toBeGreaterThan(60);
    expect(ena).toBeLessThan(80);
  });

  it('makes the potassium currents reverse at E_K', () => {
    const p = { ...simulateParams() };
    const { ek } = reversals(p);
    const st = { v: ek, m: 0.5, h: 0.5, j: 0.5, d: 0.5, f: 0.5, r: 0.5, s: 0.5, xr: 0.5, xs: 0.5, y: 0.5 };
    const i = currents(p, st);
    for (const id of ['ito', 'iKr', 'iKs', 'iK1'] as CurrentId[]) expect(Math.abs(i[id])).toBeLessThan(1e-9);
  });

  it('names every current it computes', () => {
    const p = { ...simulateParams() };
    const st = { v: -85, m: 0, h: 1, j: 1, d: 0, f: 1, r: 0, s: 1, xr: 0, xs: 0, y: 0 };
    for (const id of Object.keys(currents(p, st)) as CurrentId[]) expect(CURRENT_LABELS[id]).toBeTruthy();
  });

  it('samples the trace at the step that was asked for', () => {
    const trace = simulateCell({}, 5);
    expect(trace.t.length).toBe(200);
    expect(trace.t[1]! - trace.t[0]!).toBeCloseTo(5, 6);
    expect(trace.currents.iNa.length).toBe(trace.v.length);
    expect(trace.gates.m.length).toBe(trace.v.length);
  });

  it('runs every preset of the laboratory', { timeout: 30_000 }, () => {
    for (const preset of CELL_PRESETS) {
      const m = simulateCell({ kind: preset.kind, ...preset.params }, 4).metrics;
      expect(Number.isFinite(m.restingVm), preset.id).toBe(true);
      expect(m.fired, preset.id).toBe(true);
      expect(preset.note.length, preset.id).toBeGreaterThan(20);
      expect(preset.watch.length, preset.id).toBeGreaterThan(20);
    }
  });
});

/** The default parameters, spelled out so the bookkeeping tests do not depend on a preset. */
function simulateParams() {
  return {
    kind: 'ventricular' as const,
    ko: 5.4,
    ki: 140,
    nao: 140,
    nai: 10,
    block: {},
    sympathetic: 1,
    paceHz: 1,
  };
}
