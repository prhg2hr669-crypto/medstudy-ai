import { describe, expect, it } from 'vitest';
import { simulateCell } from '@medstudy/physio';
import { phasesOf } from './CellCharts';

/**
 * The phase strip is the one piece of the cell laboratory that reads the
 * trace rather than the measurements, so its boundaries are tested here.
 */
describe('le fasi marcate sul tracciato', () => {
  const vent = simulateCell({ kind: 'ventricular' }, 1);

  it('divide il potenziale ventricolare in cinque fasi consecutive', () => {
    const phases = phasesOf(vent, 'ventricular');
    expect(phases.map((p) => p.n)).toEqual(['0', '1', '2', '3', '4']);
    // Contiguous: each phase starts where the one before ends.
    for (let i = 1; i < phases.length; i++) expect(phases[i]!.from).toBeCloseTo(phases[i - 1]!.to, 5);
    // Phase 4 opens at full repolarisation and runs to the end of the cycle.
    expect(phases[4]!.from).toBe(vent.metrics.apd90);
    expect(phases[4]!.to).toBe(Infinity);
    for (const p of phases) expect(p.title.length).toBeGreaterThan(15);
  });

  it('colloca il ginocchio fra incisura e plateau subito dopo il picco', () => {
    const [, notch, plateau] = phasesOf(vent, 'ventricular');
    expect(notch!.to).toBeGreaterThan(10);
    expect(notch!.to).toBeLessThan(80);
    expect(plateau!.to).toBe(vent.metrics.apd50);
  });

  it('senza I_to non c’è incisura, e la fase 1 si annulla', () => {
    const noIto = simulateCell({ kind: 'ventricular', block: { ito: 0.95 } }, 1);
    const [, notch] = phasesOf(noIto, 'ventricular');
    expect(notch!.to - notch!.from).toBeLessThan(5);
  });

  it('marca un solo ciclo del nodo, con la fase 3 dopo il picco', () => {
    const node = simulateCell({ kind: 'pacemaker' }, 2);
    const phases = phasesOf(node, 'pacemaker');
    expect(phases.map((p) => p.n)).toEqual(['4', '0', '3']);
    const cycle = 60000 / node.metrics.rate!;
    // The diastolic depolarisation and the upstroke belong to the first beat.
    expect(phases[1]!.to).toBeLessThan(cycle * 1.05);
    expect(phases[2]!.to).toBe(phases[1]!.to + node.metrics.apd90!);
    expect(phases[2]!.to).toBeLessThan(node.t[node.t.length - 1]!);
  });

  it('non marca niente se la cellula non parte', () => {
    const silent = simulateCell({ kind: 'ventricular', block: { iNa: 1 } }, 1);
    expect(silent.metrics.fired).toBe(false);
    expect(phasesOf(silent, 'ventricular')).toEqual([]);
  });
});
