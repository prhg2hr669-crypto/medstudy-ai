import { z } from 'zod';
import { review } from '@/server/flashcards';
import { authed, body, idParam, notFound, ok } from '@/server/api';

const Input = z.object({ rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]), durationMs: z.number().min(0).max(3_600_000).nullable().default(null) });

export const POST = authed(async ({ req, user, params }) => {
  const { rating, durationMs } = await body(req, Input);
  const r = await review(user.id, idParam(params), rating, durationMs);
  if (!r) notFound('Flashcard');
  return ok(r);
});
