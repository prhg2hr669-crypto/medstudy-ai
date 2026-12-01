import { deleteDocument, getDocument } from '@/server/documents';
import { authed, idParam, notFound, ok } from '@/server/api';

export const GET = authed(async ({ user, params }) => {
  const doc = await getDocument(user.id, idParam(params));
  if (!doc) notFound('Documento');
  return ok(doc);
});

export const DELETE = authed(async ({ user, params }) => {
  if (!(await deleteDocument(user.id, idParam(params)))) notFound('Documento');
  return ok({ ok: true });
});
