import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  KIND_LABELS,
  REVIEW_KINDS,
  REVIEW_STATES,
  STATE_LABELS,
  diffItems,
  reviewMarkOf,
  reviewStateOf,
  validateDecision,
  type Decision,
  type LatestDecision,
  type ReviewKind,
  type ReviewMark,
  type ReviewState,
} from '@/lib/review';
import { ApiError } from './api';
import { getDb, schema as s } from './db';
import { reviewItem, reviewItems, topicTitle, type ReviewItem } from './review-items';

type Latest = LatestDecision & { notes: string | null; snapshot: unknown };

/** The newest decision on every item that has one (any version). */
async function latestDecisions(kind?: ReviewKind, ids?: string[]): Promise<Map<string, Latest>> {
  const db = await getDb();
  const rows = await db
    .selectDistinctOn([s.contentReviews.itemKind, s.contentReviews.itemId], {
      itemKind: s.contentReviews.itemKind,
      itemId: s.contentReviews.itemId,
      decision: s.contentReviews.decision,
      contentHash: s.contentReviews.contentHash,
      reviewerName: s.contentReviews.reviewerName,
      createdAt: s.contentReviews.createdAt,
      notes: s.contentReviews.notes,
      snapshot: s.contentReviews.snapshot,
    })
    .from(s.contentReviews)
    .where(
      and(
        kind ? eq(s.contentReviews.itemKind, kind) : undefined,
        ids?.length ? inArray(s.contentReviews.itemId, ids) : undefined,
      ),
    )
    .orderBy(
      s.contentReviews.itemKind,
      s.contentReviews.itemId,
      desc(s.contentReviews.createdAt),
      desc(s.contentReviews.id),
    );
  return new Map(rows.map((r) => [`${r.itemKind}:${r.itemId}`, r]));
}

/**
 * Review marks for the items a student-facing screen shows. Items that are
 * not curated content (a student's own questions) are simply absent.
 */
export async function reviewMarks(kind: ReviewKind, ids?: string[]): Promise<Record<string, ReviewMark>> {
  const wanted =
    ids ??
    reviewItems()
      .list.filter((i) => i.kind === kind)
      .map((i) => i.id);
  if (!wanted.length) return {};
  const latest = await latestDecisions(kind, ids);
  const out: Record<string, ReviewMark> = {};
  for (const id of wanted) {
    const it = reviewItem(kind, id);
    if (it) out[id] = reviewMarkOf(latest.get(`${kind}:${id}`), it.hash);
  }
  return out;
}

export async function reviewMark(kind: ReviewKind, id: string): Promise<ReviewMark | null> {
  return (await reviewMarks(kind, [id]))[id] ?? null;
}

export interface ReviewRow {
  kind: ReviewKind;
  id: string;
  title: string;
  topic: string | null;
  state: ReviewState;
  lastAt: string | null;
  lastBy: string | null;
}

/** Every item with its state, and the counts the console opens with. */
export async function reviewOverview() {
  const latest = await latestDecisions();
  const rows: ReviewRow[] = reviewItems().list.map((it) => {
    const l = latest.get(`${it.kind}:${it.id}`);
    return {
      kind: it.kind,
      id: it.id,
      title: it.title,
      topic: topicTitle(it.topicId),
      state: reviewStateOf(l, it.hash),
      lastAt: l ? new Date(l.createdAt).toISOString() : null,
      lastBy: l?.reviewerName ?? null,
    };
  });
  const count = (pred: (r: ReviewRow) => boolean) => rows.filter(pred).length;
  const byKind = REVIEW_KINDS.map((kind) => ({
    kind,
    label: KIND_LABELS[kind].many,
    total: count((r) => r.kind === kind),
    ...Object.fromEntries(REVIEW_STATES.map((st) => [st, count((r) => r.kind === kind && r.state === st)])),
  })) as ({ kind: ReviewKind; label: string; total: number } & Record<ReviewState, number>)[];
  const totals = Object.fromEntries(REVIEW_STATES.map((st) => [st, count((r) => r.state === st)])) as Record<
    ReviewState,
    number
  >;
  return { rows, byKind, totals, total: rows.length };
}

/**
 * The reviewer's queue: items changed since their last review first (a
 * physician already knows them, and students meanwhile see them as drafts
 * again), then those never reviewed, in content order. Requested changes wait
 * on the content team, not on the reviewer.
 */
export function reviewQueue<T extends { state: ReviewState }>(rows: T[]): T[] {
  return [...rows.filter((r) => r.state === 'stale'), ...rows.filter((r) => r.state === 'unreviewed')];
}

/** The next item to review after this one (or the first, when this one is not in the queue). */
export function nextInQueue<T extends { kind: ReviewKind; id: string; state: ReviewState }>(
  rows: T[],
  kind: ReviewKind,
  id: string,
): T | null {
  const queue = reviewQueue(rows);
  const at = queue.findIndex((r) => r.kind === kind && r.id === id);
  const rest = queue.filter((_, i) => i !== at);
  return rest[Math.max(0, at)] ?? rest[0] ?? null;
}

/** One item for the console: what it says now, its history and what changed since the last decision. */
export async function reviewDetail(kind: ReviewKind, id: string) {
  const it = reviewItem(kind, id);
  if (!it) return null;
  const db = await getDb();
  const history = await db
    .select({
      id: s.contentReviews.id,
      decision: s.contentReviews.decision,
      contentHash: s.contentReviews.contentHash,
      notes: s.contentReviews.notes,
      reviewerName: s.contentReviews.reviewerName,
      createdAt: s.contentReviews.createdAt,
      snapshot: s.contentReviews.snapshot,
    })
    .from(s.contentReviews)
    .where(and(eq(s.contentReviews.itemKind, kind), eq(s.contentReviews.itemId, id)))
    .orderBy(desc(s.contentReviews.createdAt), desc(s.contentReviews.id));
  const latest = history[0];
  const state = reviewStateOf(latest, it.hash);
  return {
    item: it,
    topic: topicTitle(it.topicId),
    state,
    changes: latest && state === 'stale' ? diffItems(latest.snapshot, it.data) : [],
    history: history.map((h) => ({
      id: h.id,
      decision: h.decision,
      notes: h.notes,
      reviewerName: h.reviewerName,
      at: h.createdAt.toISOString(),
      current: h.contentHash === it.hash,
    })),
  };
}

export interface DecisionInput {
  kind: ReviewKind;
  id: string;
  /** The version the reviewer read; refused if the content changed meanwhile. */
  hash: string;
  decision: Decision;
  checklist: Record<string, boolean>;
  notes?: string | null;
}

/** Records a decision. Only reviewers sign; the row is never updated or deleted afterwards. */
export async function submitDecision(input: DecisionInput, reviewer: { id: string; displayName: string }) {
  const it = reviewItem(input.kind, input.id);
  if (!it) throw new ApiError(404, 'Contenuto non trovato.');
  if (input.hash !== it.hash)
    throw new ApiError(
      409,
      'Il contenuto è cambiato mentre lo stavi rivedendo: ricarica la pagina e rileggilo prima di decidere.',
    );
  const problem = validateDecision(input.kind, input.decision, input.checklist, input.notes);
  if (problem) throw new ApiError(400, problem);
  const db = await getDb();
  const notes = input.notes?.trim() || null;
  const [row] = await db
    .insert(s.contentReviews)
    .values({
      itemKind: it.kind,
      itemId: it.id,
      contentHash: it.hash,
      decision: input.decision,
      checklist: input.checklist,
      notes,
      reviewerId: reviewer.id,
      reviewerName: reviewer.displayName,
      snapshot: it.data,
    })
    .returning({ id: s.contentReviews.id, createdAt: s.contentReviews.createdAt });
  await db.insert(s.auditLog).values({
    actorUserId: reviewer.id,
    action: input.decision === 'approved' ? 'review.approve' : 'review.request_changes',
    target: `${it.kind}:${it.id}`,
    payload: { hash: it.hash, reviewId: row!.id },
  });
  return { id: row!.id, at: row!.createdAt.toISOString(), state: input.decision as ReviewState };
}

/** The content team's to-do list: requested changes with the reviewer's notes, and items changed since review. */
export async function exportReviewTodo(): Promise<string> {
  const { rows } = await reviewOverview();
  const latest = await latestDecisions();
  const date = new Date().toISOString().slice(0, 10);
  const lines = [`# Revisione medica: cose da fare (${date})`, ''];
  const section = (state: ReviewState, intro: string) => {
    const list = rows.filter((r) => r.state === state);
    lines.push(`## ${STATE_LABELS[state]} (${list.length})`, '', intro, '');
    if (!list.length) lines.push('Nessuno.', '');
    for (const r of list) {
      const l = latest.get(`${r.kind}:${r.id}`);
      lines.push(`### ${KIND_LABELS[r.kind].one}: ${r.title}`, '', `- ID: \`${r.kind}:${r.id}\``);
      if (r.topic) lines.push(`- Argomento: ${r.topic}`);
      if (l) lines.push(`- Ultima decisione: ${new Date(l.createdAt).toISOString().slice(0, 10)}, ${l.reviewerName}`);
      if (state === 'changes_requested' && l?.notes) lines.push('', ...l.notes.split('\n').map((n) => `> ${n}`));
      lines.push('');
    }
  };
  section('changes_requested', 'Il revisore ha chiesto modifiche: correggere il file e farlo rivedere.');
  section('stale', 'Il file è cambiato dopo la revisione: la nuova versione va riletta.');
  return lines.join('\n');
}

/* ────────────────────────────── Reviewers ─────────────────────────────── */

export async function listReviewers() {
  const db = await getDb();
  const reviewers = await db
    .select({ id: s.users.id, email: s.users.email, displayName: s.users.displayName })
    .from(s.users)
    .where(and(eq(s.users.role, 'reviewer'), sql`${s.users.deletedAt} is null`))
    .orderBy(s.users.displayName);
  const counts = await db
    .select({ reviewerId: s.contentReviews.reviewerId, n: sql<number>`count(*)::int` })
    .from(s.contentReviews)
    .groupBy(s.contentReviews.reviewerId);
  const byId = new Map(counts.map((c) => [c.reviewerId, c.n]));
  return reviewers.map((r) => ({ ...r, decisions: byId.get(r.id) ?? 0 }));
}

/** Make an existing account a reviewer, or back to a student. Admins keep their role. */
export async function setReviewer(email: string, on: boolean, actorId: string) {
  const db = await getDb();
  const [u] = await db
    .select({ id: s.users.id, role: s.users.role, displayName: s.users.displayName })
    .from(s.users)
    .where(and(sql`lower(${s.users.email}) = ${email.trim().toLowerCase()}`, sql`${s.users.deletedAt} is null`));
  if (!u) throw new ApiError(404, 'Nessun account con questa email: chiedi al revisore di registrarsi prima.');
  if (u.role === 'admin')
    throw new ApiError(
      409,
      'Questo account è un amministratore: il ruolo di revisore è separato, usa un account dedicato.',
    );
  await db
    .update(s.users)
    .set({ role: on ? 'reviewer' : 'student' })
    .where(eq(s.users.id, u.id));
  await db
    .insert(s.auditLog)
    .values({
      actorUserId: actorId,
      action: on ? 'reviewer.add' : 'reviewer.remove',
      target: u.id,
      payload: { email },
    });
  return { id: u.id, displayName: u.displayName, role: on ? 'reviewer' : 'student' };
}

export type { ReviewItem };
