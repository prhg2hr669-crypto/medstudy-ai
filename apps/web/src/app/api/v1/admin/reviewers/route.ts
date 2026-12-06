import { z } from 'zod';
import { admin, body, ok } from '@/server/api';
import { listReviewers, setReviewer } from '@/server/review';

export const GET = admin(async () => ok({ reviewers: await listReviewers() }));

const Input = z.object({ email: z.string().trim().min(3).max(200), reviewer: z.boolean() });

/** Names an existing account as medical reviewer, or takes the role back. Decisions already signed stay in the history. */
export const POST = admin(async ({ req, user }) => {
  const { email, reviewer } = await body(req, Input);
  return ok(await setReviewer(email, reviewer, user.id));
});
