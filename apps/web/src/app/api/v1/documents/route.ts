import { PLANS } from '@medstudy/ai';
import { documentsThisMonth, listDocuments, uploadDocument } from '@/server/documents';
import { MAX_UPLOAD_BYTES } from '@/server/extract';
import { authed, fail, ok } from '@/server/api';

export const GET = authed(async ({ user }) => {
  const [documents, used] = await Promise.all([listDocuments(user.id), documentsThisMonth(user.id)]);
  const q = PLANS[user.plan].quotas;
  return ok({ documents, quota: { used, limit: q.documentsPerMonth, maxPages: q.documentMaxPages } });
});

export const POST = authed(async ({ req, user }) => {
  const length = Number(req.headers.get('content-length') ?? 0);
  if (length > MAX_UPLOAD_BYTES + 64 * 1024) return fail(413, 'Il file supera i 20 MB.');
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, 'Caricamento non valido.');
  }
  const file = form.get('file');
  if (!(file instanceof File)) return fail(400, 'Nessun file ricevuto.');
  const result = await uploadDocument(user.id, user.plan, { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
  if (!result.ok) return fail(result.status, result.error);
  return ok({ id: result.id }, { status: 201 });
});
