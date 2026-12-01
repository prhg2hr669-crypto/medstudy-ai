import { z } from 'zod';
import { createCards, listCards, reviewQueue } from '@/server/flashcards';
import { authed, body, fail, ok } from '@/server/api';

export const GET = authed(async ({ req, user }) => {
  if (req.nextUrl.searchParams.get('view') === 'all') return ok({ cards: await listCards(user.id) });
  return ok({ queue: await reviewQueue(user.id) });
});

const CardInput = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().trim().min(3, 'Il fronte deve avere almeno 3 caratteri.').max(600),
        back: z.string().trim().min(1, 'Scrivi la risposta sul retro.').max(1200),
        topicId: z.string().max(80).nullable().optional(),
      }),
    )
    .min(1)
    .max(20),
  origin: z.enum(['manual', 'professor']).default('manual'),
});

export const POST = authed(async ({ req, user }) => {
  const input = await body(req, CardInput);
  const created = await createCards(user.id, input.cards.map((c) => ({ ...c, origin: input.origin })));
  if (!created) return fail(409, 'Hai già una flashcard con questo fronte.');
  return ok({ created }, { status: 201 });
});
