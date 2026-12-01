import { askProfessor, ProfessorInput } from '@/server/professor';
import { authed, body, ok } from '@/server/api';

export const POST = authed(async ({ req, user }) => {
  const input = await body(req, ProfessorInput);
  return ok(await askProfessor(user, input));
});
