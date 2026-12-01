import { z } from 'zod';
import { deleteCard, updateCard } from '@/server/flashcards';
import { authed, body, idParam, ok } from '@/server/api';

const Patch = z.object({ front: z.string().trim().min(3).max(600).optional(), back: z.string().trim().min(1).max(1200).optional(), suspended: z.boolean().optional() });

export const PATCH = authed(async ({ req, user, params }) => {
  await updateCard(user.id, idParam(params), await body(req, Patch));
  return ok({ ok: true });
});

export const DELETE = authed(async ({ user, params }) => {
  await deleteCard(user.id, idParam(params));
  return ok({ ok: true });
});
