import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // A fresh in-memory database for this file, and the code of its administrator.
  process.env.MEDSTUDY_DATA_DIR = 'memory://';
  process.env.MEDSTUDY_ADMIN_CODE = 'codice-di-prova-lungo-abbastanza';
});

import { REVIEW_KINDS, checklistFor, stableJson, type ReviewKind } from '@/lib/review';
import { claimAdmin } from './admin';
import { getDb, schema as s } from './db';
import {
  exportReviewTodo,
  listReviewers,
  nextInQueue,
  reviewDetail,
  reviewMarks,
  reviewOverview,
  reviewQueue,
  setReviewer,
  submitDecision,
} from './review';
import { reviewItem, reviewItems, type ReviewItem } from './review-items';
import { registerUser } from './users';

const allChecks = (kind: ReviewKind) => Object.fromEntries(checklistFor(kind).map((c) => [c.id, true]));
const firstOf = (kind: ReviewKind, n = 0): ReviewItem => reviewItems().list.filter((i) => i.kind === kind)[n]!;

async function account(email: string, displayName: string) {
  const r = await registerUser({
    email,
    password: 'una-password-lunga',
    displayName,
    acceptTerms: true,
    acceptEducational: true,
    aiProcessing: false,
  });
  if (!r.ok) throw new Error(r.error);
  return { id: r.userId, displayName };
}

describe('reviewable content', () => {
  it('covers every kind, one entry per item, hashed from its stable JSON', () => {
    const { list, byKey } = reviewItems();
    expect(new Set(list.map((i) => i.kind))).toEqual(new Set(REVIEW_KINDS));
    expect(byKey.size).toBe(list.length);
    for (const it of list) expect(createHash('sha256').update(stableJson(it.data)).digest('hex')).toBe(it.hash);
  });

  it('leaves the authoring status out of what is signed', () => {
    expect(firstOf('scenario').data).not.toHaveProperty('status');
    expect(firstOf('card').data).not.toHaveProperty('status');
    const about = (reviewItem('model', 'cardio0d')!.data as { about: object }).about;
    expect(about).not.toHaveProperty('status');
    expect(about).not.toHaveProperty('referencesNote');
  });
});

describe('decisions', () => {
  let reviewer: { id: string; displayName: string };
  beforeAll(async () => {
    reviewer = await account('rossi@example.com', 'Dott.ssa Rossi');
  });

  it('refuses unknown items, a version that changed meanwhile, a missing check and a missing note', async () => {
    const card = firstOf('card');
    const base = { kind: 'card' as const, id: card.id, hash: card.hash, checklist: allChecks('card') };
    await expect(submitDecision({ ...base, id: 'card.nope', decision: 'approved' }, reviewer)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      submitDecision({ ...base, hash: 'f'.repeat(64), decision: 'approved' }, reviewer),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      submitDecision(
        { ...base, checklist: { ...base.checklist, misconceptions: false }, decision: 'approved' },
        reviewer,
      ),
    ).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      submitDecision({ ...base, decision: 'changes_requested', notes: 'no' }, reviewer),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('approves one exact version, signed, with an audit entry', async () => {
    const card = firstOf('card');
    const r = await submitDecision(
      { kind: 'card', id: card.id, hash: card.hash, decision: 'approved', checklist: allChecks('card') },
      reviewer,
    );
    expect(r.state).toBe('approved');
    expect((await reviewMarks('card', [card.id]))[card.id]).toMatchObject({
      state: 'approved',
      reviewerName: 'Dott.ssa Rossi',
    });
    const db = await getDb();
    const audit = await db
      .select()
      .from(s.auditLog)
      .where(eq(s.auditLog.target, `card:${card.id}`));
    expect(audit.map((a) => a.action)).toEqual(['review.approve']);
  });

  it('shows an item as changed when the files no longer match the reviewed version, field by field', async () => {
    const card = firstOf('card', 1);
    const data = card.data as Record<string, unknown>;
    const older = { ...data, summary: 'Una sintesi precedente, poi corretta dal team dei contenuti.' };
    const db = await getDb();
    await db.insert(s.contentReviews).values({
      itemKind: 'card',
      itemId: card.id,
      contentHash: 'a'.repeat(64),
      decision: 'approved',
      checklist: allChecks('card'),
      reviewerId: reviewer.id,
      reviewerName: reviewer.displayName,
      snapshot: older,
    });
    const detail = await reviewDetail('card', card.id);
    expect(detail!.state).toBe('stale');
    expect(detail!.changes).toEqual([{ path: 'summary', before: older.summary, after: data.summary }]);
    expect(detail!.history.map((h) => h.current)).toEqual([false]);
    expect((await reviewMarks('card', [card.id]))[card.id]).toEqual({ state: 'stale' });
  });

  it('queues changed items first, then the unreviewed, and exports requested changes with the notes', async () => {
    const q = firstOf('question');
    const notes = 'Anche il distrattore C è corretto: va riformulato.';
    await submitDecision(
      { kind: 'question', id: q.id, hash: q.hash, decision: 'changes_requested', checklist: {}, notes },
      reviewer,
    );

    const { rows, totals, total } = await reviewOverview();
    expect(total).toBe(reviewItems().list.length);
    expect(totals).toMatchObject({ approved: 1, stale: 1, changes_requested: 1, unreviewed: total - 3 });
    const queue = reviewQueue(rows);
    expect(queue).toHaveLength(total - 2);
    expect(queue[0]).toMatchObject({ kind: 'card', id: firstOf('card', 1).id, state: 'stale' });
    expect(queue.slice(1).every((r) => r.state === 'unreviewed')).toBe(true);
    expect(nextInQueue(rows, queue[0]!.kind, queue[0]!.id)).toEqual(queue[1]);
    expect(nextInQueue(rows, 'question', q.id)).toEqual(queue[0]);
    expect(nextInQueue(rows, queue.at(-1)!.kind, queue.at(-1)!.id)).toEqual(queue[0]);

    const md = await exportReviewTodo();
    expect(md).toContain(`\`question:${q.id}\``);
    expect(md).toContain(`> ${notes}`);
    expect(md).toContain(`\`card:${firstOf('card', 1).id}\``);
  });
});

describe('reviewers', () => {
  it('are existing accounts named by an admin, never an admin account, and can be revoked', async () => {
    const admin = await account('admin@example.com', 'Amministrazione');
    expect(await claimAdmin(admin.id, process.env.MEDSTUDY_ADMIN_CODE!)).toBe(true);
    await account('bianchi@example.com', 'Dott. Luca Bianchi');
    await expect(setReviewer('nessuno@example.com', true, admin.id)).rejects.toMatchObject({ status: 404 });
    await expect(setReviewer('ADMIN@example.com', true, admin.id)).rejects.toMatchObject({ status: 409 });

    await setReviewer(' Bianchi@Example.com ', true, admin.id);
    expect((await listReviewers()).map((r) => [r.displayName, r.decisions])).toEqual([['Dott. Luca Bianchi', 0]]);
    await setReviewer('bianchi@example.com', false, admin.id);
    expect(await listReviewers()).toEqual([]);
  });
});
