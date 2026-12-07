import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // A fresh in-memory database for this file.
  process.env.MEDSTUDY_DATA_DIR = 'memory://';
});

import { documentPage, getDocument, uploadDocument } from './documents';
import { mergeOcr } from './extract';
import { registerUser } from './users';

/** One A4 page of notes as an image only, no text layer (e2e/files/make-scan.py). */
const scan = new Uint8Array(readFileSync(new URL('../../e2e/files/scansione.pdf', import.meta.url)));
const RECOGNISED = [
  'Il ciclo cardiaco',
  '',
  'Il ciclo cardiaco comprende una fase di contrazione, la sistole, e una fase di',
  'rilasciamento, la diastole. All’inizio della sistole ventricolare la valvola mitrale',
  'si chiude e si ode il primo tono cardiaco.',
  '',
  'La gittata sistolica è la differenza tra il volume telediastolico e il volume',
  'telesistolico. Il precarico aumenta la forza di contrazione secondo la legge',
  'di Frank-Starling.',
].join('\n');
const ENGINE = 'Tesseract 7.0.0 (italiano)';

describe('recognised text on the extracted pages', () => {
  const pages = [
    { pageNumber: 1, text: 'Questa pagina ha già il suo testo selezionabile, che resta com’è.' },
    { pageNumber: 2, text: '' },
    { pageNumber: 3, text: '  7 ' },
  ];

  it('fills only the pages without text of their own, ignoring pages the file does not have', () => {
    const r = mergeOcr(pages, {
      engine: ENGINE,
      pages: [
        { pageNumber: 1, text: 'Testo riconosciuto che non deve sostituire quello vero.', confidence: 99 },
        {
          pageNumber: 2,
          text: 'La valvola aortica si apre quando la pressione ventricolare supera quella aortica.',
          confidence: 91.6,
        },
        { pageNumber: 9, text: 'Una pagina che il file non ha, e che quindi non entra.', confidence: 90 },
      ],
    });
    expect(r.pages.map((p) => p.text)).toEqual([
      pages[0]!.text,
      'La valvola aortica si apre quando la pressione ventricolare supera quella aortica.',
      '  7 ',
    ]);
    expect(r.ocr).toEqual({ engine: ENGINE, pages: [{ pageNumber: 2, confidence: 92 }] });
  });

  it('keeps a page empty when the recognition found almost nothing, and reports no OCR without pages', () => {
    expect(
      mergeOcr(pages, { engine: ENGINE, pages: [{ pageNumber: 3, text: 'l1 |', confidence: 30 }] }).ocr,
    ).toBeNull();
    expect(mergeOcr(pages, null)).toEqual({ pages, ocr: null });
  });
});

describe('uploading a scanned PDF', () => {
  let userId: string;
  beforeAll(async () => {
    const r = await registerUser({
      email: 'scansioni@example.com',
      password: 'una-password-lunga',
      displayName: 'Studente',
      acceptTerms: true,
      acceptEducational: true,
      aiProcessing: false,
    });
    if (!r.ok) throw new Error(r.error);
    userId = r.userId;
  });

  it('is refused without recognised text, saying how to read it', async () => {
    const r = await uploadDocument(userId, 'free', { name: 'scansione.pdf', type: 'application/pdf', bytes: scan });
    expect(r).toMatchObject({ ok: false, status: 422 });
    expect(!r.ok && r.error).toMatch(/sembra una scansione.*riconoscimento del testo/);
  });

  it('says when the recognition found nothing readable', async () => {
    const r = await uploadDocument(userId, 'free', {
      name: 'scansione.pdf',
      type: 'application/pdf',
      bytes: scan,
      ocr: { engine: ENGINE, pages: [{ pageNumber: 1, text: '~ ,', confidence: 12 }] },
    });
    expect(r).toMatchObject({ ok: false, status: 422 });
    expect(!r.ok && r.error).toMatch(/non ha trovato testo leggibile/);
  });

  it('keeps the recognised text, marked as OCR, and builds cards and questions from a confident page', async () => {
    const r = await uploadDocument(userId, 'free', {
      name: 'scansione.pdf',
      type: 'application/pdf',
      bytes: scan,
      ocr: { engine: ENGINE, pages: [{ pageNumber: 1, text: RECOGNISED, confidence: 94 }] },
    });
    if (!r.ok) throw new Error(r.error);
    const doc = await getDocument(userId, r.id);
    expect(doc?.analysis?.ocr).toEqual({ engine: ENGINE, pages: [{ pageNumber: 1, confidence: 94 }] });
    expect(doc?.analysis?.emptyPages).toEqual([]);
    expect(doc?.analysis?.topics.map((t) => t.topicId)).toContain('cv.physio.cardiac_cycle');
    expect(doc?.analysis?.cards.length).toBeGreaterThan(0);
    expect(doc?.analysis?.questions).toBe(doc?.analysis?.cards.length);
    const page = await documentPage(userId, r.id, 1);
    expect(page).toMatchObject({ pageNumber: 1, ocr: { confidence: 94 } });
    expect(page?.text).toContain('La gittata sistolica è la differenza');
  });

  it('turns no sentence of an uncertain page into flashcards or questions', async () => {
    const r = await uploadDocument(userId, 'free', {
      name: 'scansione-sfocata.pdf',
      type: 'application/pdf',
      bytes: scan,
      ocr: { engine: ENGINE, pages: [{ pageNumber: 1, text: RECOGNISED, confidence: 62 }] },
    });
    if (!r.ok) throw new Error(r.error);
    const doc = await getDocument(userId, r.id);
    expect(doc?.analysis?.topics.length).toBeGreaterThan(0);
    expect(doc?.analysis?.cards).toEqual([]);
    expect(doc?.analysis?.questions).toBe(0);
  });
});
