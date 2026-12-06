import { describe, expect, it } from 'vitest';
import {
  canonical,
  checklistFor,
  diffItems,
  reviewMarkOf,
  reviewStateOf,
  stableJson,
  validateDecision,
} from './review';

describe('review states', () => {
  const approved = {
    decision: 'approved' as const,
    contentHash: 'h1',
    reviewerName: 'Dott.ssa Rossi',
    createdAt: '2027-01-12T09:00:00Z',
  };

  it('approves only the exact version that was reviewed', () => {
    expect(reviewStateOf(undefined, 'h1')).toBe('unreviewed');
    expect(reviewStateOf(approved, 'h1')).toBe('approved');
    expect(reviewStateOf(approved, 'h2')).toBe('stale');
    expect(reviewStateOf({ ...approved, decision: 'changes_requested' }, 'h1')).toBe('changes_requested');
  });

  it('tells students who approved and when, and nothing for other states', () => {
    expect(reviewMarkOf(approved, 'h1')).toEqual({
      state: 'approved',
      reviewerName: 'Dott.ssa Rossi',
      at: '2027-01-12T09:00:00.000Z',
    });
    expect(reviewMarkOf(approved, 'h2')).toEqual({ state: 'stale' });
  });
});

describe('decisions', () => {
  it('needs every check for an approval, specific checks included', () => {
    const all = Object.fromEntries(checklistFor('question').map((c) => [c.id, true]));
    expect(validateDecision('question', 'approved', all, null)).toBeNull();
    expect(validateDecision('question', 'approved', { ...all, key: false }, null)).toMatch(/unica corretta/);
    expect(checklistFor('scenario').map((c) => c.id)).toEqual(
      expect.arrayContaining(['accurate', 'sources', 'findings', 'simulation']),
    );
  });

  it('needs a note to request changes', () => {
    expect(validateDecision('card', 'changes_requested', {}, 'troppo')).toMatch(/almeno 10/);
    expect(validateDecision('card', 'changes_requested', {}, 'La soglia del NT-proBNP va aggiornata.')).toBeNull();
  });
});

describe('stable JSON', () => {
  it('ignores key order, undefined values and functions', () => {
    const a = { b: 1, a: { y: [1, 2], x: 'z' }, f: () => 1, u: undefined };
    const b = { a: { x: 'z', y: [1, 2] }, b: 1 };
    expect(stableJson(a)).toBe(stableJson(b));
    expect(canonical([() => 1, undefined, 3])).toEqual([null, null, 3]);
  });

  it('lists what changed, field by field', () => {
    const before = {
      title: 'Precarico',
      keyPoints: ['a', 'b'],
      sources: [{ sourceId: 'src.guyton14', locator: 'cap. 9' }],
    };
    const after = {
      title: 'Precarico',
      keyPoints: ['a', 'b2', 'c'],
      sources: [{ sourceId: 'src.guyton14', locator: 'cap. 10' }],
    };
    expect(diffItems(before, after)).toEqual([
      { path: 'keyPoints[1]', before: 'b', after: 'b2' },
      { path: 'keyPoints[2]', before: null, after: 'c' },
      { path: 'sources[0].locator', before: 'cap. 9', after: 'cap. 10' },
    ]);
    expect(diffItems(before, before)).toEqual([]);
  });
});
