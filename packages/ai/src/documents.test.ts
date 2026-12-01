import { describe, expect, it } from 'vitest';
import {
  analyzeDocument,
  chunkPages,
  chunkToSource,
  cleanPageText,
  clozeCards,
  extractiveSummary,
  splitSentences,
  tagTopics,
} from './documents';

/** Lecture-notes style pages written for the test (no third-party text). */
const PAGES = [
  {
    pageNumber: 1,
    text: `Fisiologia cardiaca – lezione 4
Il ciclo cardiaco comprende una fase di sistole e una fase di dia-
stole. La valvola mitrale si chiude all'inizio della sistole ventricolare, quando la pressione
nel ventricolo sinistro supera quella dell'atrio sinistro.
La contrazione isovolumetrica è la fase in cui tutte le valvole sono chiuse e la pressione ventricolare sale rapidamente.
Il primo tono cardiaco corrisponde alla chiusura delle valvole atrioventricolari.
3`,
  },
  {
    pageNumber: 2,
    text: `La legge di Frank-Starling indica che la gittata sistolica aumenta quando aumenta il volume telediastolico, entro limiti fisiologici.
Il precarico è il grado di stiramento delle fibre miocardiche alla fine della diastole, es. stimato dal volume telediastolico.
Il postcarico è la resistenza che il ventricolo deve vincere durante l'eiezione; aumenta, per esempio, nella stenosi aortica.
La frazione di eiezione normale è circa 0,55-0,70.`,
  },
  { pageNumber: 3, text: ' \n 4 \n' },
];

describe('document intelligence', () => {
  it('cleans PDF artefacts: hyphenation, hard wraps and page numbers', () => {
    const t = cleanPageText(PAGES[0]!.text);
    expect(t).toContain('diastole');
    expect(t).not.toMatch(/dia-\n/);
    expect(t).not.toMatch(/\n3$/);
    expect(t).toMatch(/quando la pressione nel ventricolo/);
  });

  it('splits sentences without breaking on abbreviations or decimals', () => {
    const s = splitSentences(cleanPageText(PAGES[1]!.text));
    expect(s.some((x) => x.includes('es. stimato dal volume telediastolico'))).toBe(true);
    expect(s.some((x) => x.includes('circa 0,55-0,70.'))).toBe(true);
    expect(s).toHaveLength(4);
  });

  it('chunks never cross a page, so every citation points to one page', () => {
    const chunks = chunkPages(PAGES, { target: 200 });
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(new Set(chunks.map((c) => c.pageNumber))).toEqual(new Set([1, 2]));
    expect(chunks.map((c) => c.ordinal)).toEqual(chunks.map((_, i) => i));
  });

  it('tags topics from titles, anatomy names and synonyms', () => {
    const tags = tagTopics(cleanPageText(PAGES[1]!.text)).map((t) => t.topicId);
    expect(tags).toEqual(expect.arrayContaining(['cv.physio.frank_starling']));
    expect(tagTopics('La valvola mitrale e la valvola aortica').map((t) => t.topicId)).toEqual(
      expect.arrayContaining(['cv.heart.mitral_valve', 'cv.heart.aortic_valve']),
    );
    expect(tagTopics('Il fegato produce la bile.')).toEqual([]);
  });

  it('builds cloze cards only from the student’s own definitional sentences, with page', () => {
    const cards = clozeCards(chunkPages(PAGES));
    expect(cards.length).toBeGreaterThanOrEqual(2);
    for (const c of cards) {
      expect(c.front).toContain('_____');
      expect(c.back).toBe(`${c.answer} (p. ${c.pageNumber})`);
      expect(
        PAGES.find((p) => p.pageNumber === c.pageNumber)!
          .text.replace(/-\n/g, '')
          .replace(/\s+/g, ' '),
      ).toContain(c.front.replace('_____', c.answer).slice(0, 30));
    }
    expect(cards.some((c) => /precarico/i.test(c.answer))).toBe(true);
  });

  it('summarises extractively, in reading order, with page references', () => {
    const lines = extractiveSummary(chunkPages(PAGES), { maxLines: 3 });
    expect(lines).toHaveLength(3);
    const pages = lines.map((l) => l.pageNumber);
    expect([...pages].sort()).toEqual(pages);
    for (const l of lines) expect(cleanPageText(PAGES[l.pageNumber - 1]!.text)).toContain(l.text.slice(0, 25));
  });

  it('runs the whole pipeline and reports pages without text', () => {
    const a = analyzeDocument(PAGES);
    expect(a.emptyPages).toEqual([3]);
    expect(a.stats).toMatchObject({ pages: 3, textPages: 2 });
    expect(a.topics[0]!.pages.length).toBeGreaterThan(0);
    expect(a.topics.map((t) => t.topicId)).toEqual(
      expect.arrayContaining(['cv.physio.cardiac_cycle', 'cv.physio.preload']),
    );
  });

  it('turns stored chunks into citable sources', () => {
    const s = chunkToSource({ id: 'd1', title: 'Appunti di fisiologia' }, { pageNumber: 2, text: 'testo' }, 3.2);
    expect(s).toMatchObject({
      id: 'doc:d1#p2',
      kind: 'document',
      source: 'Appunti di fisiologia, p. 2 (tuo documento)',
    });
  });
});
