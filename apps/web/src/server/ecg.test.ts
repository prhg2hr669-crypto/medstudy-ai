import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // A fresh in-memory database for this file.
  process.env.MEDSTUDY_DATA_DIR = 'memory://';
});

import {
  ECG_PATTERNS,
  axisCategory,
  defaultValues,
  gradeReading,
  patternFacts,
  readingKeyFor,
  type ReadingAnswers,
} from '@medstudy/sim/ecg-lab';
import { readingEvents, recordReading } from './ecg';
import { loadEvents } from './learning';
import { reviewItem, reviewItems } from './review-items';
import { registerUser } from './users';

/** The answers of a careful reader for a pattern at its default values. */
function perfect(patternId: string): ReadingAnswers {
  const p = ECG_PATTERNS.find((x) => x.id === patternId)!;
  const values = defaultValues(p);
  const f = patternFacts(p, values, 1);
  const key = readingKeyFor(p, values);
  return {
    rate: f.ventricularRate,
    rhythm: f.regularity,
    p: key.p[0],
    pr: key.pr[0],
    qrs: key.qrs[0],
    axis: axisCategory(f.axis),
    st: key.st[0],
    diagnosis: p.id,
  };
}

describe('guided ECG readings', () => {
  let userId: string;
  beforeAll(async () => {
    const r = await registerUser({
      email: 'ecg@example.com',
      password: 'una-password-lunga',
      displayName: 'Studente',
      acceptTerms: true,
      acceptEducational: true,
      aiProcessing: false,
    });
    if (!r.ok) throw new Error(r.error);
    userId = r.userId;
  });

  it('records the conclusion on the pattern topic and the systematic reading on the normal ECG', async () => {
    const r = await recordReading(userId, {
      patternId: 'wenckebach',
      values: { rate: 80, ratio: '4' },
      seed: 1,
      answers: perfect('wenckebach'),
    });
    expect(r?.score).toBe(8);
    const events = await loadEvents(userId);
    expect(events.map((e) => [e.topicId, e.kind, e.outcome, e.weight])).toEqual([
      ['cv.ep.av_block', 'ecg_reading', 'correct', 0.8],
      ['cv.ep.normal_ecg', 'ecg_reading', 'correct', 0.5],
    ]);
  });

  it('grades on the server: a wrong conclusion and a sloppy reading count as such', () => {
    // Rate, rhythm, atria and axis right (4 of 7), QRS, PR, ST and conclusion wrong.
    const answers = { ...perfect('vt'), diagnosis: 'lbbb', qrs: 'lbbb', pr: 'pr_normal', st: 'normal' };
    const events = readingEvents(gradeOf('vt', answers));
    expect(events.map((e) => e.outcome)).toEqual(['incorrect', 'partial']);
  });

  it('writes a single event for the normal ECG pattern, and nothing for an unknown pattern', async () => {
    expect(readingEvents(gradeOf('sinus_normal', perfect('sinus_normal'))).map((e) => e.topicId)).toEqual([
      'cv.ep.normal_ecg',
    ]);
    expect(await recordReading(userId, { patternId: 'nessuno', values: {}, seed: 1, answers: {} })).toBeNull();
  });

  it('puts every pattern in the medical review console, with what students see', () => {
    const lab = reviewItems().list.filter((i) => i.kind === 'ecg' && i.id.startsWith('lab.'));
    expect(lab).toHaveLength(ECG_PATTERNS.length);
    const af = reviewItem('ecg', 'lab.af')!;
    expect(af.studentHref).toBe('/heartlab/ecg?pattern=af');
    expect(af.topicId).toBe('cv.ep.atrial_fibrillation');
    expect(JSON.stringify(af.data)).toContain('readingKey');
    expect(JSON.stringify(af.data)).toContain('measured');
  });
});

function gradeOf(patternId: string, answers: ReadingAnswers) {
  const p = ECG_PATTERNS.find((x) => x.id === patternId)!;
  return gradeReading(patternId, defaultValues(p), 1, answers)!;
}
