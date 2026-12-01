import { TOPIC_BY_ID, glossaryTerms, normalizeText, type GlossaryTerm } from '@medstudy/content';
import { tokenize } from './retrieval';
import type { RetrievedItem } from './types';

/**
 * Document Intelligence, local and free: every step is deterministic and
 * keeps the page number, so each summary line, card and question points
 * back to the student's own page. Nothing here is reviewed content: the UI
 * labels it "dal tuo documento".
 */

export interface DocumentPage {
  pageNumber: number;
  text: string;
}

export interface TopicTag {
  topicId: string;
  score: number;
}

export interface DocumentChunk {
  pageNumber: number;
  ordinal: number;
  text: string;
  topics: TopicTag[];
}

export interface SummaryLine {
  text: string;
  pageNumber: number;
}

export interface ClozeCard {
  front: string;
  back: string;
  /** The exact words removed from the sentence (accepted answer). */
  answer: string;
  pageNumber: number;
  topicId: string;
}

export interface DocumentTopic {
  topicId: string;
  title: string;
  score: number;
  pages: number[];
}

export interface DocumentAnalysis {
  chunks: DocumentChunk[];
  topics: DocumentTopic[];
  summary: SummaryLine[];
  cards: ClozeCard[];
  stats: { pages: number; words: number; chunks: number; textPages: number };
  /** Pages with almost no text (scans, images): the student is told they were skipped. */
  emptyPages: number[];
}

/** Undo PDF line breaks: hyphenated words, hard wraps, repeated spaces, bare page numbers. */
export function cleanPageText(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !/^(pag\.?|pagina|page)?\s*\d{1,4}$/i.test(l))
    .join('\n')
    .replace(/([^\n.!?:;])\n(?=\p{Ll})/gu, '$1 ')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const ABBREVIATIONS =
  /\b(es|ecc|cfr|fig|figg|tab|vol|cap|pag|p|pp|dott|prof|sig|art|n|ca|vs|min|max|approx|etc|e\.g|i\.e)\.$/i;

/** Sentence split that survives Italian abbreviations, decimals and lists. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const block of text.split(/\n{2,}|\n(?=[•\-–*]\s|\d+[.)]\s)/)) {
    const parts = block.replace(/\n/g, ' ').split(/(?<=[.!?;])\s+(?=[\p{Lu}«"“(\d])/u);
    let buf = '';
    for (const p of parts) {
      buf = buf ? `${buf} ${p}` : p;
      if (ABBREVIATIONS.test(buf.trim())) continue;
      out.push(buf.trim());
      buf = '';
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out.map((s) => s.replace(/^[•\-–*]\s+/, '')).filter((s) => s.length > 1);
}

/** Chunks of about `target` characters that never cross a page, so citations stay exact. */
export function chunkPages(
  pages: DocumentPage[],
  opts: { target?: number; max?: number } = {},
): Omit<DocumentChunk, 'topics'>[] {
  const target = opts.target ?? 900;
  const max = opts.max ?? 1400;
  const chunks: Omit<DocumentChunk, 'topics'>[] = [];
  let ordinal = 0;
  for (const page of pages) {
    const sentences = splitSentences(cleanPageText(page.text));
    let buf = '';
    const flush = () => {
      if (buf.trim().length >= 40) chunks.push({ pageNumber: page.pageNumber, ordinal: ordinal++, text: buf.trim() });
      buf = '';
    };
    for (const s of sentences) {
      // Very long "sentences" (tables, lists without punctuation) are cut on word boundaries.
      const pieces = s.length > max ? (s.match(new RegExp(`.{1,${max}}(\\s|$)`, 'g')) ?? [s]) : [s];
      for (const piece of pieces) {
        if (buf && buf.length + piece.length + 1 > target) flush();
        buf = buf ? `${buf} ${piece.trim()}` : piece.trim();
      }
    }
    flush();
  }
  return chunks;
}

/** Topics a text talks about, from the glossary (titles, anatomy names, synonyms). */
export function tagTopics(text: string, opts: { limit?: number; minScore?: number } = {}): TopicTag[] {
  let t = normalizeText(text);
  const scores = new Map<string, number>();
  for (const [term, entries] of termsByText()) {
    if (!t.includes(term)) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Same boundaries as containsTerm; whole words for terms of up to three letters.
    const re = new RegExp(`(?<![a-z0-9])${escaped}${term.length <= 3 ? '(?![a-z0-9])' : ''}`, 'g');
    const count = Math.min(5, t.match(re)?.length ?? 0);
    if (!count) continue;
    // Consume the matches so "valvola aortica" is not counted again as "aortica".
    t = t.replace(re, (m) => ' '.repeat(m.length));
    // A term shared by several topics ("volume telediastolico") counts for each of them.
    for (const g of entries) scores.set(g.topicId, (scores.get(g.topicId) ?? 0) + g.weight * (1 + Math.log(count)));
  }
  // A specific topic also counts a little for its parent (STEMI → infarto → SCA), not for broad areas.
  for (const [id, s] of [...scores]) {
    const parent = TOPIC_BY_ID.get(TOPIC_BY_ID.get(id)?.parentId ?? '');
    if (parent && parent.kind !== 'system' && parent.kind !== 'area')
      scores.set(parent.id, (scores.get(parent.id) ?? 0) + s * 0.25);
  }
  return [...scores]
    .map(([topicId, score]) => ({ topicId, score: Math.round(score * 100) / 100 }))
    .filter((x) => x.score >= (opts.minScore ?? 1))
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 3);
}

let byText: Map<string, GlossaryTerm[]> | null = null;
function termsByText(): Map<string, GlossaryTerm[]> {
  if (byText) return byText;
  byText = new Map();
  for (const g of glossaryTerms()) byText.set(g.term, [...(byText.get(g.term) ?? []), g]);
  return byText;
}

/** Definitional verbs, matched on lower-cased text with accents (so "è" is not the conjunction "e"). */
const DEFINITION =
  /(?<!\p{L})(è|e'|e’|sono|si definisce|si definiscono|viene definit[oa]|vengono definit[ie]|indica|indicano|consiste|consistono|rappresenta|rappresentano|corrisponde|corrispondono|prende il nome|origina|originano|decorre|decorrono)(?!\p{L})/u;

function accentInsensitivePattern(term: string): RegExp {
  const map: Record<string, string> = {
    a: '[aàáâä]',
    e: '[eèéêë]',
    i: '[iìíîï]',
    o: '[oòóôö]',
    u: '[uùúûü]',
    "'": "['’‘`´]",
    '-': '[-–—‐]',
    ' ': '\\s+',
  };
  const body = [...term].map((c) => map[c] ?? c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
  return new RegExp(`(^|[^\\p{L}\\p{N}])(${body})(?=$|[^\\p{L}\\p{N}])`, 'iu');
}

/**
 * Fill-in-the-blank cards from definitional sentences that name a topic.
 * Only the student's own sentence is used (no generated facts), so the card
 * is as correct as their material; the page reference lets them check it.
 */
export function clozeCards(
  chunks: Pick<DocumentChunk, 'pageNumber' | 'text'>[],
  opts: { max?: number; perTopic?: number } = {},
): ClozeCard[] {
  const max = opts.max ?? 15;
  const perTopic = opts.perTopic ?? 2;
  // Abbreviations are too ambiguous to blank out.
  const terms = glossaryTerms().filter((g) => g.term.length >= 5);
  const cards: ClozeCard[] = [];
  const usedSentences = new Set<string>();
  const perTopicCount = new Map<string, number>();
  for (const chunk of chunks) {
    for (const sentence of splitSentences(chunk.text)) {
      if (cards.length >= max) return cards;
      if (sentence.length < 50 || sentence.length > 280 || usedSentences.has(sentence)) continue;
      const verb = DEFINITION.exec(sentence.toLowerCase());
      if (!verb) continue;
      const norm = normalizeText(sentence);
      // Blank the subject being defined: the first topic term before the verb.
      let best: { topicId: string; start: number; answer: string } | null = null;
      for (const g of terms) {
        if (!norm.includes(g.term)) continue;
        const m = accentInsensitivePattern(g.term).exec(sentence);
        if (!m || m.index === undefined) continue;
        const start = m.index + m[1]!.length;
        if (start >= verb.index) continue;
        if (!best || start < best.start || (start === best.start && m[2]!.length > best.answer.length))
          best = { topicId: g.topicId, start, answer: m[2]! };
      }
      if (!best || (perTopicCount.get(best.topicId) ?? 0) >= perTopic) continue;
      // Never blank a term that is most of the sentence.
      if (best.answer.length > sentence.length * 0.5) continue;
      const front = `${sentence.slice(0, best.start)}_____${sentence.slice(best.start + best.answer.length)}`;
      cards.push({
        front,
        back: `${best.answer} (p. ${chunk.pageNumber})`,
        answer: best.answer,
        pageNumber: chunk.pageNumber,
        topicId: best.topicId,
      });
      usedSentences.add(sentence);
      perTopicCount.set(best.topicId, (perTopicCount.get(best.topicId) ?? 0) + 1);
    }
  }
  return cards;
}

/**
 * Extractive summary: the most informative sentences of the document in
 * reading order, each with its page. Informativeness = frequent document
 * terms (log-scaled) + topic terms, normalised by length; near duplicates
 * are skipped.
 */
export function extractiveSummary(
  chunks: Pick<DocumentChunk, 'pageNumber' | 'text'>[],
  opts: { maxLines?: number } = {},
): SummaryLine[] {
  const sentences: { text: string; pageNumber: number; tokens: string[]; order: number }[] = [];
  for (const c of chunks)
    for (const s of splitSentences(c.text))
      if (s.length >= 60 && s.length <= 420 && /\p{L}{3}/u.test(s))
        sentences.push({ text: s, pageNumber: c.pageNumber, tokens: tokenize(s), order: sentences.length });
  if (!sentences.length) return [];
  const tf = new Map<string, number>();
  for (const s of sentences) for (const t of new Set(s.tokens)) tf.set(t, (tf.get(t) ?? 0) + 1);
  const glossary = glossaryTerms();
  const scored = sentences.map((s) => {
    const unique = [...new Set(s.tokens)];
    // Terms that recur across the document carry its main ideas.
    let score = unique.reduce((sum, t) => sum + Math.log(1 + (tf.get(t) ?? 0)), 0) / Math.sqrt(unique.length + 4);
    const norm = normalizeText(s.text);
    const topicHits = glossary.filter((g) => g.term.length >= 5 && norm.includes(g.term)).length;
    score += Math.min(3, topicHits) * 0.6;
    if (DEFINITION.test(s.text.toLowerCase())) score += 0.4;
    return { ...s, score };
  });
  const maxLines = opts.maxLines ?? Math.min(10, Math.max(4, Math.round(sentences.length / 12)));
  const chosen: typeof scored = [];
  for (const s of [...scored].sort((a, b) => b.score - a.score)) {
    if (chosen.length >= maxLines) break;
    const set = new Set(s.tokens);
    const dup = chosen.some((c) => {
      const inter = c.tokens.filter((t) => set.has(t)).length;
      return inter / Math.max(1, new Set([...c.tokens, ...s.tokens]).size) > 0.5;
    });
    if (!dup) chosen.push(s);
  }
  return chosen.sort((a, b) => a.order - b.order).map((s) => ({ text: s.text, pageNumber: s.pageNumber }));
}

/** Full local pipeline for an uploaded document. */
export function analyzeDocument(pages: DocumentPage[]): DocumentAnalysis {
  const emptyPages = pages.filter((p) => cleanPageText(p.text).length < 20).map((p) => p.pageNumber);
  const chunks: DocumentChunk[] = chunkPages(pages).map((c) => ({ ...c, topics: tagTopics(c.text, { limit: 6 }) }));
  const byTopic = new Map<string, { score: number; pages: Set<number> }>();
  for (const c of chunks)
    for (const t of c.topics) {
      const e = byTopic.get(t.topicId) ?? { score: 0, pages: new Set<number>() };
      e.score += t.score;
      e.pages.add(c.pageNumber);
      byTopic.set(t.topicId, e);
    }
  const topics = [...byTopic]
    .map(([topicId, e]) => ({
      topicId,
      title: TOPIC_BY_ID.get(topicId)?.titleIt ?? topicId,
      score: Math.round(e.score * 100) / 100,
      pages: [...e.pages].sort((a, b) => a - b),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  const words = pages.reduce((s, p) => s + (p.text.match(/\p{L}+/gu)?.length ?? 0), 0);
  return {
    chunks,
    topics,
    summary: extractiveSummary(chunks),
    cards: clozeCards(chunks),
    stats: { pages: pages.length, words, chunks: chunks.length, textPages: pages.length - emptyPages.length },
    emptyPages,
  };
}

/** A stored chunk as a source the professor may cite (`doc:<id>#p<page>`). */
export function chunkToSource(
  doc: { id: string; title: string },
  chunk: { pageNumber: number; text: string; topicId?: string },
  score: number,
): RetrievedItem {
  return {
    id: `doc:${doc.id}#p${chunk.pageNumber}`,
    kind: 'document',
    topicId: chunk.topicId,
    title: doc.title,
    text: chunk.text,
    source: `${doc.title}, p. ${chunk.pageNumber} (tuo documento)`,
    score,
  };
}
