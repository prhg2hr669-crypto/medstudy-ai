import {
  CARDS,
  GRAPH,
  SOURCE_BY_ID,
  TOPICS,
  glossaryTerms,
  neighboursOf,
  normalizeText,
  type KnowledgeCard,
  type SourceRef,
} from '@medstudy/content';
import type { RetrievedItem } from './types';

const STOPWORDS = new Set(
  (
    'a ad al allo ai agli alla alle anche avere che chi ci come con contro cosa cui da dal dallo dai dagli dalla dalle del dello dei degli della delle di dove e ed era essere fa fra gli ha hanno ho i il in io la le lei lo loro lui ma me mi ne nei negli nel nello nella nelle no noi non nostro o per perche piu poi puo quale quali quando quanto quella quelle quelli quello questa queste questi questo se si sia sono su sua sue sui sul sullo sulla sulle suo suoi ti tra tu tua tue tuo tuoi un una uno vi voi cos spiegami spiega spiegare dimmi parlami descrivi cosa mi puoi potresti vorrei sapere come funziona succede legge leggere leggo interpretare ' +
    'qual quali bene meglio male po poco molto tanto semplice semplici semplicemente parole esempio esempi aiuto aiutami ciao grazie ok okay favore ancora altro altra altri modo fammi capito capisco capire riesco riuscire dubbio domanda domande esame esami studiare studio ripassare ripasso professore prof breve brevemente dettaglio dettagli chiaro chiara cioe allora quindi invece ' +
    'the of and to is are what how why'
  )
    .split(/\s+/)
    .filter(Boolean),
);

/** Light Italian stemmer: enough to match singular/plural and adjective forms. */
export function stem(word: string): string {
  let w = word;
  for (const suf of ['amente', 'mente', 'zioni', 'zione', 'ita', 'ici', 'ico', 'ica', 'iche']) {
    if (w.length > suf.length + 3 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length) + (suf.startsWith('zion') ? 'zion' : suf.startsWith('ic') ? 'ic' : '');
      break;
    }
  }
  if (w.length > 4) w = w.replace(/[aeio]$/, '');
  return w;
}

/** Compounds students write in two words ("seno atriale") but books in one. */
const COMPOUNDS: [RegExp, string][] = [
  [/\bseno[\s-]+atrial/g, 'senoatrial'],
  [/\batrio[\s-]+ventricolar/g, 'atrioventricolar'],
  [/\bpressione[\s-]+volume\b/g, 'pressione volume pressionevolume'],
  [/\bbeta[\s-]+bloccant/g, 'betabloccant'],
  [/\bfrank[\s-]+starling\b/g, 'frank starling'],
];

export function tokenize(text: string): string[] {
  let t = normalizeText(text);
  for (const [re, to] of COMPOUNDS) t = t.replace(re, to);
  return t
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
    .map(stem);
}

interface Doc {
  id: string;
  kind: 'card' | 'topic';
  topicId: string;
  title: string;
  text: string;
  source: string;
  fields: { tokens: string[]; boost: number }[];
  length: number;
}

const sourceLine = (refs: SourceRef[]) =>
  refs
    .map((r) => {
      const s = SOURCE_BY_ID.get(r.sourceId);
      if (!s) return r.sourceId;
      const short = s.citation.split('.').slice(0, 2).join('.').trim();
      return r.locator ? `${short}, ${r.locator}` : short;
    })
    .join('; ');

function cardText(c: KnowledgeCard): string {
  return [c.summary, ...c.keyPoints, ...c.body, ...(c.clinical ? [c.clinical] : [])].join(' ');
}

/**
 * BM25 index over the reviewed layer: knowledge cards and topic summaries.
 * Field boosts favour titles and key points. Deterministic and offline.
 */
export class ContentIndex {
  private docs: Doc[] = [];
  private df = new Map<string, number>();
  private avgLen = 1;

  constructor(cards: KnowledgeCard[] = CARDS) {
    const topicTitle = new Map(TOPICS.map((t) => [t.id, `${t.titleIt} ${t.titleEn}`]));
    for (const c of cards) {
      this.add({
        id: `card:${c.id}`,
        kind: 'card',
        topicId: c.topicId,
        title: c.title,
        text: cardText(c),
        source: sourceLine(c.sources),
        fields: [
          { tokens: tokenize(`${c.title} ${topicTitle.get(c.topicId) ?? ''}`), boost: 3 },
          { tokens: tokenize(c.summary), boost: 2 },
          { tokens: tokenize(c.keyPoints.join(' ')), boost: 1.5 },
          {
            tokens: tokenize(
              [...c.body, c.clinical ?? '', ...c.misconceptions.map((m) => `${m.wrong} ${m.right}`)].join(' '),
            ),
            boost: 1,
          },
        ],
        length: 0,
      });
    }
    const withCards = new Set(cards.map((c) => c.topicId));
    for (const t of TOPICS) {
      if (withCards.has(t.id)) continue;
      this.add({
        id: `topic:${t.id}`,
        kind: 'topic',
        topicId: t.id,
        title: t.titleIt,
        text: t.summary,
        source: 'Sommario dell’argomento (MedStudy AI, bozza)',
        fields: [
          { tokens: tokenize(`${t.titleIt} ${t.titleEn}`), boost: 3 },
          { tokens: tokenize(t.summary), boost: 1.5 },
        ],
        length: 0,
      });
    }
    let total = 0;
    for (const d of this.docs) {
      d.length = d.fields.reduce((s, f) => s + f.tokens.length, 0);
      total += d.length;
      for (const term of new Set(d.fields.flatMap((f) => f.tokens))) this.df.set(term, (this.df.get(term) ?? 0) + 1);
    }
    this.avgLen = total / Math.max(1, this.docs.length);
  }

  private add(d: Doc) {
    this.docs.push(d);
  }

  /**
   * Ranked items for a query. `topicId` (the environment's current topic)
   * boosts that topic and its graph neighbours, so "perché si chiude?" in
   * HeartLab with the mitral valve selected finds the mitral card.
   */
  search(query: string, opts: { topicId?: string; limit?: number } = {}): RetrievedItem[] {
    const q = [...new Set(tokenize(query))];
    const N = this.docs.length;
    const k1 = 1.2;
    const b = 0.75;
    const near = new Set<string>();
    if (opts.topicId) {
      near.add(opts.topicId);
      for (const n of neighboursOf(GRAPH, opts.topicId)) near.add(n.id);
    }
    // Query terms the reviewed layer has never seen are the most specific ones
    // ("gotta" in "terapia della gotta"): they lower confidence instead of being ignored.
    const maxIdf = Math.log(1 + (N + 0.5) / 0.5);
    const idfOf = (term: string) => {
      const df = this.df.get(term);
      return df ? Math.log(1 + (N - df + 0.5) / (df + 0.5)) : maxIdf;
    };
    const totalIdf = q.reduce((s, t) => s + idfOf(t), 0);
    const mentioned = topicsNamedIn(query);
    const scored = this.docs.map((d) => {
      let score = 0;
      let matchedIdf = 0;
      for (const term of q) {
        const df = this.df.get(term);
        if (!df) continue;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        let tf = 0;
        for (const f of d.fields) tf += f.boost * f.tokens.filter((t) => t === term).length;
        if (tf === 0) continue;
        matchedIdf += idf;
        score += (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.length) / this.avgLen));
      }
      if (totalIdf > 0) score *= COVERAGE_FLOOR + (1 - COVERAGE_FLOOR) * (matchedIdf / totalIdf);
      const named = mentioned.get(d.topicId);
      if (named) score = score * 1.3 + 4 * named;
      if (opts.topicId === d.topicId) score = score * 1.5 + 2;
      else if (near.has(d.topicId)) score = score * 1.2 + 0.5;
      const coverage = named ? 1 : totalIdf > 0 ? matchedIdf / totalIdf : 0;
      return { d, score, coverage };
    });
    return scored
      .filter((x) => x.score > 0)
      .sort((a, b2) => b2.score - a.score)
      .slice(0, opts.limit ?? 5)
      .map(({ d, score, coverage }) => ({
        id: d.id,
        kind: d.kind,
        topicId: d.topicId,
        title: d.title,
        text: d.text,
        source: d.source,
        score: Math.round(score * 100) / 100,
        coverage: Math.round(coverage * 100) / 100,
      }));
  }
}

/** Share of the score kept when none of the query's specific terms is matched. */
const COVERAGE_FLOOR = 0.25;

/**
 * Topics the query names explicitly (titles, anatomy names, synonyms such as
 * "nodo del seno"), with the weight of the strongest term. Terms are matched
 * as stemmed token sequences, so plurals and "seno-atriale" / "seno atriale"
 * both count.
 */
export function topicsNamedIn(query: string): Map<string, number> {
  const q = tokenize(query);
  const found = new Map<string, number>();
  if (!q.length) return found;
  for (const g of glossaryTokens()) {
    const n = g.tokens.length;
    for (let i = 0; i + n <= q.length; i++) {
      let ok = true;
      for (let j = 0; j < n && ok; j++) ok = q[i + j] === g.tokens[j];
      if (ok) {
        found.set(g.topicId, Math.max(found.get(g.topicId) ?? 0, Math.min(1.5, g.weight)));
        break;
      }
    }
  }
  return found;
}

let glossaryCache: { tokens: string[]; topicId: string; weight: number }[] | null = null;
function glossaryTokens() {
  glossaryCache ??= glossaryTerms()
    .map((g) => ({ tokens: tokenize(g.term), topicId: g.topicId, weight: g.weight }))
    .filter((g) => g.tokens.length > 0);
  return glossaryCache;
}

let shared: ContentIndex | null = null;
export function contentIndex(): ContentIndex {
  shared ??= new ContentIndex();
  return shared;
}

/** Minimum BM25 score for an answer grounded in reviewed content. */
export const CONFIDENT_SCORE = 6;
export const WEAK_SCORE = 2.5;
/**
 * Below this share of the query's specific terms the best item is about
 * something else ("ciclo di Krebs" matching "ciclo cardiaco").
 */
export const MIN_COVERAGE = 0.45;
