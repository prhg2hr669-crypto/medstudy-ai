import { finishQuiz } from '@/server/quiz';
import { authed, idParam, notFound, ok } from '@/server/api';

export const POST = authed(async ({ user, params }) => {
  const r = await finishQuiz(user.id, idParam(params));
  if (!r) notFound('Quiz');
  return ok(r);
});
