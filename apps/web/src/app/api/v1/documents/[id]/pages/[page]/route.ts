import { documentPage } from '@/server/documents';
import { authed, idParam, notFound, ok } from '@/server/api';

export const GET = authed(async ({ user, params }) => {
  const n = Number(params.page);
  if (!Number.isInteger(n) || n < 1) notFound('Pagina');
  const page = await documentPage(user.id, idParam(params), n);
  if (!page) notFound('Pagina');
  return ok(page);
});
