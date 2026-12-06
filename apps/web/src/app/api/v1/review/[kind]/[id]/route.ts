import { z } from 'zod';
import { isReviewKind, type ReviewKind } from '@/lib/review';
import { ApiError, body, ok, reviewer } from '@/server/api';
import { reviewDetail, submitDecision } from '@/server/review';

function target(params: Record<string, string>): { kind: ReviewKind; id: string } {
  const kind = params.kind ?? '';
  const id = params.id ?? '';
  if (!isReviewKind(kind) || !id) throw new ApiError(404, 'Contenuto non trovato.');
  return { kind, id };
}

/** The item as it is now, its history and, when it changed after a decision, what changed. */
export const GET = reviewer(async ({ params }) => {
  const { kind, id } = target(params);
  const detail = await reviewDetail(kind, id);
  if (!detail) throw new ApiError(404, 'Contenuto non trovato.');
  return ok(detail);
});

const Decision = z.object({
  hash: z.string().regex(/^[0-9a-f]{64}$/, 'Versione del contenuto non valida.'),
  decision: z.enum(['approved', 'changes_requested']),
  checklist: z.record(z.string().max(40), z.boolean()).default({}),
  notes: z.string().max(4000, 'Le note superano i 4000 caratteri.').nullish(),
});

/** A reviewer's decision on the version they read. Admins cannot sign. */
export const POST = reviewer(
  async ({ req, params, user }) => {
    const { kind, id } = target(params);
    const input = await body(req, Decision);
    return ok(await submitDecision({ kind, id, ...input }, user), { status: 201 });
  },
  { sign: true },
);
