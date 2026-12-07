import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import { PLANS, analyzeDocument, chunkToSource, monthStart, type PlanId, type RetrievedItem } from '@medstudy/ai';
import { toOrTsQuery } from '@medstudy/db';
import { getDb, schema as s } from './db';
import { OCR_MIN_CARD_CONFIDENCE, type OcrResult } from '@/lib/ocr';
import { ExtractionError, MAX_UPLOAD_BYTES, extractPdf, extractText, kindOf, mergeOcr, type OcrApplied } from './extract';
import { createCards } from './flashcards';
import { recordEvents } from './learning';

/** What is kept from the local analysis (chunks live in their own table). */
export interface StoredAnalysis {
  topics: { topicId: string; title: string; score: number; pages: number[] }[];
  summary: { text: string; pageNumber: number }[];
  cards: { front: string; back: string; answer: string; pageNumber: number; topicId: string; added?: boolean }[];
  stats: { pages: number; words: number; chunks: number; textPages: number };
  emptyPages: number[];
  questions: number;
  /** Pages read by text recognition in the student's browser (absent on documents without scans). */
  ocr?: OcrApplied | null;
}

export async function documentsThisMonth(userId: string, now = new Date()): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(s.documents)
    .where(and(eq(s.documents.userId, userId), eq(s.documents.status, 'ready'), gte(s.documents.createdAt, monthStart(now))));
  return row?.n ?? 0;
}

const titleFrom = (filename: string) =>
  filename
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 120) || 'Documento senza titolo';

export type UploadResult = { ok: true; id: string } | { ok: false; error: string; status: number };

/**
 * Upload pipeline, all local and free: extract text (scanned pages take the
 * text the browser recognised), analyse it (topics, summary, cloze cards),
 * store pages and chunks for search, and turn the definitional sentences into
 * completion questions for the quiz engine.
 */
export async function uploadDocument(
  userId: string,
  plan: PlanId,
  file: { name: string; type: string; bytes: Uint8Array; ocr?: OcrResult | null },
  now = new Date(),
): Promise<UploadResult> {
  const quotas = PLANS[plan].quotas;
  const used = await documentsThisMonth(userId, now);
  if (used >= quotas.documentsPerMonth)
    return {
      ok: false,
      status: 402,
      error: `Hai caricato ${used} documenti questo mese, il massimo del piano ${PLANS[plan].name}. Il conteggio riparte il primo del mese.`,
    };
  if (file.bytes.length === 0) return { ok: false, status: 400, error: 'Il file è vuoto.' };
  if (file.bytes.length > MAX_UPLOAD_BYTES) return { ok: false, status: 413, error: 'Il file supera i 20 MB.' };
  const kind = kindOf(file.name, file.type);
  if (!kind) return { ok: false, status: 415, error: 'Formato non supportato: carica un PDF, un file di testo o Markdown.' };

  let extracted;
  try {
    extracted =
      kind === 'pdf'
        ? await extractPdf(file.bytes, quotas.documentMaxPages)
        : extractText(new TextDecoder('utf-8', { fatal: false }).decode(file.bytes), quotas.documentMaxPages);
  } catch (e) {
    if (e instanceof ExtractionError) return { ok: false, status: 422, error: e.message };
    throw e;
  }
  let ocr: OcrApplied | null = null;
  if (kind === 'pdf') ({ pages: extracted.pages, ocr } = mergeOcr(extracted.pages, file.ocr));
  const analysis = analyzeDocument(extracted.pages);
  if (analysis.stats.textPages === 0)
    return {
      ok: false,
      status: 422,
      error: file.ocr?.pages.length
        ? 'Il riconoscimento del testo non ha trovato testo leggibile: prova con una scansione più nitida e dritta (almeno 200 dpi).'
        : 'Non ho trovato testo selezionabile: sembra una scansione. Caricalo dalla pagina Documenti con il riconoscimento del testo (OCR) attivo.',
    };
  // Recognised text can misread words: sentences from uncertain pages do not become flashcards or questions.
  const uncertain = new Set(ocr?.pages.filter((p) => p.confidence < OCR_MIN_CARD_CONFIDENCE).map((p) => p.pageNumber));
  const cards = analysis.cards.filter((c) => !uncertain.has(c.pageNumber));

  const db = await getDb();
  const title = titleFrom(file.name);
  const id = await db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(s.documents)
      .values({
        userId,
        title,
        filename: file.name.slice(0, 200),
        mime: kind === 'pdf' ? 'application/pdf' : 'text/plain',
        sizeBytes: file.bytes.length,
        pageCount: extracted.pageCount,
        status: 'processing',
      })
      .returning({ id: s.documents.id });
    const docId = doc!.id;
    for (const p of extracted.pages) await tx.insert(s.documentPages).values({ documentId: docId, pageNumber: p.pageNumber, text: p.text });
    for (const c of analysis.chunks) {
      const [chunk] = await tx
        .insert(s.documentChunks)
        .values({ documentId: docId, userId, pageNumber: c.pageNumber, ordinal: c.ordinal, text: c.text })
        .returning({ id: s.documentChunks.id });
      if (c.topics.length)
        await tx.insert(s.chunkTopics).values(c.topics.map((t) => ({ chunkId: chunk!.id, topicId: t.topicId, score: t.score })));
    }
    const hex = docId.replace(/-/g, '');
    const questions = cards.map((card, n) => {
      const sentence = card.front.replace('_____', card.answer);
      return {
        id: `q.doc.${hex}.${n}`,
        userId,
        topicId: card.topicId,
        type: 'completion' as const,
        difficulty: 1,
        origin: 'document' as const,
        documentId: docId,
        status: 'draft' as const,
        payload: {
          id: `q.doc.${hex}.${n}`,
          topicId: card.topicId,
          type: 'completion',
          difficulty: 1,
          stem: `Completa la frase del tuo documento «${title}» (p. ${card.pageNumber}): ${card.front}`,
          answers: [card.answer],
          explanation: `Nel tuo documento, a pagina ${card.pageNumber}: «${sentence}»`,
          reasoning:
            'Domanda creata automaticamente da una frase definitoria del tuo documento: non è contenuto curato dalla piattaforma, verifica sempre sul testo originale.',
          sources: [{ sourceId: `doc:${docId}`, locator: `p. ${card.pageNumber}` }],
          status: 'draft',
        },
      };
    });
    if (questions.length) await tx.insert(s.questions).values(questions);
    const stored: StoredAnalysis = {
      topics: analysis.topics,
      summary: analysis.summary,
      cards,
      stats: analysis.stats,
      emptyPages: analysis.emptyPages,
      questions: questions.length,
      ocr,
    };
    await tx.update(s.documents).set({ status: 'ready', analysis: stored }).where(eq(s.documents.id, docId));
    return docId;
  });
  await recordEvents(
    userId,
    analysis.topics.slice(0, 5).map((t) => ({ topicId: t.topicId, kind: 'document_read', outcome: 'neutral' as const, weight: 0.3, environment: 'documents', payload: { documentId: id } })),
    now,
  );
  return { ok: true, id };
}

export async function listDocuments(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: s.documents.id,
      title: s.documents.title,
      filename: s.documents.filename,
      pageCount: s.documents.pageCount,
      sizeBytes: s.documents.sizeBytes,
      status: s.documents.status,
      analysis: s.documents.analysis,
      createdAt: s.documents.createdAt,
    })
    .from(s.documents)
    .where(eq(s.documents.userId, userId))
    .orderBy(desc(s.documents.createdAt));
  return rows.map((r) => ({ ...r, analysis: r.analysis as StoredAnalysis | null }));
}

export async function getDocument(userId: string, id: string) {
  const db = await getDb();
  const [doc] = await db.select().from(s.documents).where(and(eq(s.documents.id, id), eq(s.documents.userId, userId)));
  if (!doc) return null;
  return { ...doc, analysis: doc.analysis as StoredAnalysis | null };
}

export async function documentPage(userId: string, id: string, pageNumber: number) {
  const doc = await getDocument(userId, id);
  if (!doc) return null;
  const db = await getDb();
  const [page] = await db
    .select()
    .from(s.documentPages)
    .where(and(eq(s.documentPages.documentId, id), eq(s.documentPages.pageNumber, pageNumber)));
  if (!page) return null;
  const ocr = doc.analysis?.ocr?.pages.find((p) => p.pageNumber === pageNumber);
  return { title: doc.title, pageNumber, pageCount: doc.pageCount, text: page.text, ocr: ocr ? { confidence: ocr.confidence } : null };
}

export async function deleteDocument(userId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .delete(s.documents)
    .where(and(eq(s.documents.id, id), eq(s.documents.userId, userId)))
    .returning({ id: s.documents.id });
  return rows.length > 0;
}

/** Add some or all suggested cloze cards to the student's flashcards. */
export async function addSuggestedCards(userId: string, id: string, indices: number[] | null): Promise<number> {
  const doc = await getDocument(userId, id);
  if (!doc?.analysis) return 0;
  const analysis = doc.analysis;
  const picked = analysis.cards.map((c, i) => ({ c, i })).filter(({ i }) => indices === null || indices.includes(i));
  const created = await createCards(
    userId,
    picked.map(({ c }) => ({
      topicId: c.topicId,
      front: c.front,
      back: c.back,
      origin: 'document' as const,
      sourceRef: { documentId: id, page: c.pageNumber },
      tags: ['documento'],
    })),
  );
  for (const { i } of picked) analysis.cards[i]!.added = true;
  const db = await getDb();
  await db.update(s.documents).set({ analysis }).where(eq(s.documents.id, id));
  return created;
}

/**
 * Full-text search over the student's own documents (Italian stemming in
 * Postgres), returned as citable sources for the professor.
 */
export async function searchDocumentChunks(userId: string, query: string, limit = 4): Promise<RetrievedItem[]> {
  const q = toOrTsQuery(query);
  if (!q) return [];
  const db = await getDb();
  const rows = await db
    .select({
      documentId: s.documentChunks.documentId,
      title: s.documents.title,
      pageNumber: s.documentChunks.pageNumber,
      text: s.documentChunks.text,
      rank: sql<number>`ts_rank(${s.documentChunks.tsv}, to_tsquery('italian', ${q}))`,
      topicId: sql<string | null>`(select ${s.chunkTopics.topicId} from ${s.chunkTopics} where ${s.chunkTopics.chunkId} = ${s.documentChunks.id} order by ${s.chunkTopics.score} desc limit 1)`,
    })
    .from(s.documentChunks)
    .innerJoin(s.documents, eq(s.documents.id, s.documentChunks.documentId))
    .where(and(eq(s.documentChunks.userId, userId), sql`${s.documentChunks.tsv} @@ to_tsquery('italian', ${q})`))
    .orderBy(sql`ts_rank(${s.documentChunks.tsv}, to_tsquery('italian', ${q})) desc`)
    .limit(limit);
  return rows
    .filter((r) => r.rank > 0.01)
    .map((r) =>
      chunkToSource({ id: r.documentId, title: r.title }, { pageNumber: r.pageNumber, text: r.text, topicId: r.topicId ?? undefined }, Number(r.rank)),
    );
}
