import { z } from 'zod';
import { PLANS } from '@medstudy/ai';
import { OCR_MAX_PAGE_CHARS } from '@/lib/ocr';
import { documentsThisMonth, listDocuments, uploadDocument } from '@/server/documents';
import { MAX_OCR_BYTES, MAX_UPLOAD_BYTES } from '@/server/extract';
import { authed, fail, ok } from '@/server/api';

/** Text recognised in the browser for the scanned pages of a PDF (optional form field `ocr`, JSON). */
const OcrField = z.object({
  engine: z.string().trim().min(1).max(80),
  pages: z
    .array(
      z.object({
        pageNumber: z.number().int().min(1).max(5000),
        text: z.string().max(OCR_MAX_PAGE_CHARS),
        confidence: z.number().min(0).max(100),
      }),
    )
    .max(5000),
});

export const GET = authed(async ({ user }) => {
  const [documents, used] = await Promise.all([listDocuments(user.id), documentsThisMonth(user.id)]);
  const q = PLANS[user.plan].quotas;
  return ok({ documents, quota: { used, limit: q.documentsPerMonth, maxPages: q.documentMaxPages } });
});

export const POST = authed(async ({ req, user }) => {
  const length = Number(req.headers.get('content-length') ?? 0);
  if (length > MAX_UPLOAD_BYTES + MAX_OCR_BYTES + 64 * 1024) return fail(413, 'Il file supera i 20 MB.');
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, 'Caricamento non valido.');
  }
  const file = form.get('file');
  if (!(file instanceof File)) return fail(400, 'Nessun file ricevuto.');
  const raw = form.get('ocr');
  let ocr: z.infer<typeof OcrField> | null = null;
  if (typeof raw === 'string' && raw) {
    if (raw.length > MAX_OCR_BYTES) return fail(413, 'Il testo riconosciuto è troppo lungo.');
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return fail(400, 'Testo riconosciuto non valido.');
    }
    const r = OcrField.safeParse(parsed);
    if (!r.success) return fail(400, 'Testo riconosciuto non valido.');
    ocr = r.data;
  }
  const result = await uploadDocument(user.id, user.plan, {
    name: file.name,
    type: file.type,
    bytes: new Uint8Array(await file.arrayBuffer()),
    ocr,
  });
  if (!result.ok) return fail(result.status, result.error);
  return ok({ id: result.id }, { status: 201 });
});
