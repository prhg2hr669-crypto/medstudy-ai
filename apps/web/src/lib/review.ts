/**
 * Medical review of curated content: the shared vocabulary of the review
 * console (server) and of the badges students see (client). Pure functions
 * only, so they are tested without a database.
 *
 * A decision applies to one exact version of an item, identified by the
 * hash of its stable JSON. Change the file and the item is "stale": back in
 * the queue, and students see it as a draft again.
 */

export const REVIEW_KINDS = [
  'scenario',
  'card',
  'question',
  'topic',
  'rubric',
  'structure',
  'experiment',
  'pathology',
  'cell',
  'ecg',
  'echo',
  'model',
] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];
export const isReviewKind = (k: string): k is ReviewKind => (REVIEW_KINDS as readonly string[]).includes(k);

export const KIND_LABELS: Record<ReviewKind, { one: string; many: string }> = {
  scenario: { one: 'Caso clinico', many: 'Casi clinici' },
  card: { one: 'Scheda', many: 'Schede' },
  question: { one: 'Domanda', many: 'Domande' },
  topic: { one: 'Argomento', many: 'Argomenti' },
  rubric: { one: 'Griglia dell’orale', many: 'Griglie dell’orale' },
  structure: { one: 'Struttura anatomica', many: 'Strutture anatomiche' },
  experiment: { one: 'Esperimento BioLab', many: 'Esperimenti BioLab' },
  pathology: { one: 'Patologia sul modello', many: 'Patologie sul modello' },
  cell: { one: 'Cellula del BioLab', many: 'Cellule del BioLab' },
  ecg: { one: 'Tracciato ECG sintetico', many: 'Tracciati ECG sintetici' },
  echo: { one: 'Vista ecocardiografica', many: 'Viste ecocardiografiche' },
  model: { one: 'Modello fisiologico', many: 'Modello fisiologico' },
};

export type ReviewState = 'unreviewed' | 'approved' | 'changes_requested' | 'stale';
export const REVIEW_STATES: ReviewState[] = ['unreviewed', 'stale', 'changes_requested', 'approved'];

export const STATE_LABELS: Record<ReviewState, string> = {
  unreviewed: 'Da rivedere',
  stale: 'Cambiato dopo la revisione',
  changes_requested: 'Modifiche richieste',
  approved: 'Approvato',
};

export type Decision = 'approved' | 'changes_requested';

/** The latest decision on an item (any version). */
export interface LatestDecision {
  decision: Decision;
  contentHash: string;
  reviewerName: string;
  createdAt: Date | string;
}

export function reviewStateOf(latest: LatestDecision | undefined | null, currentHash: string): ReviewState {
  if (!latest) return 'unreviewed';
  if (latest.contentHash !== currentHash) return 'stale';
  return latest.decision === 'approved' ? 'approved' : 'changes_requested';
}

/** What a student-facing screen needs to know about one item. */
export interface ReviewMark {
  state: ReviewState;
  /** Set when approved. */
  reviewerName?: string;
  at?: string;
}

export function reviewMarkOf(latest: LatestDecision | undefined | null, currentHash: string): ReviewMark {
  const state = reviewStateOf(latest, currentHash);
  if (state !== 'approved' || !latest) return { state };
  return { state, reviewerName: latest.reviewerName, at: new Date(latest.createdAt).toISOString() };
}

export const isApproved = (m: ReviewMark | null | undefined) => m?.state === 'approved';

/* ─────────────────────────────── Checklists ─────────────────────────────── */

export interface ChecklistItem {
  id: string;
  label: string;
}

const COMMON: ChecklistItem[] = [
  { id: 'accurate', label: 'Il contenuto è scientificamente corretto.' },
  { id: 'sources', label: 'Le fonti citate sostengono le affermazioni; capitoli e sezioni sono verificati.' },
  { id: 'current', label: 'È aggiornato ai testi e alle linee guida in vigore.' },
  { id: 'level', label: 'Livello e terminologia italiana sono adatti a uno studente di Medicina.' },
];

const SPECIFIC: Record<ReviewKind, ChecklistItem[]> = {
  scenario: [
    { id: 'findings', label: 'Anamnesi, reperti, esami e tempi sono coerenti con il quadro e realistici.' },
    {
      id: 'management',
      label: 'Terapie, effetti, eventi e griglia di valutazione riflettono le raccomandazioni citate.',
    },
    { id: 'simulation', label: 'È chiaro che si tratta di una simulazione didattica, non di indicazioni cliniche.' },
  ],
  card: [
    { id: 'misconceptions', label: 'Gli errori frequenti, se presenti, sono reali e la loro correzione è giusta.' },
  ],
  question: [
    {
      id: 'key',
      label:
        'La risposta indicata è l’unica corretta; i distrattori sono plausibili ma sbagliati, con la motivazione giusta.',
    },
  ],
  topic: [{ id: 'scope', label: 'La sintesi delimita bene l’argomento e le lenti indicate sono pertinenti.' }],
  rubric: [
    { id: 'points', label: 'Punti chiave e domande di approfondimento sono quelli che un esaminatore si aspetta.' },
  ],
  structure: [
    { id: 'names', label: 'Nomi italiano, inglese e latino conformi alla Terminologia Anatomica; rapporti corretti.' },
  ],
  experiment: [
    { id: 'limits', label: 'Previsione corretta, spiegazione e limiti del modello sono enunciati correttamente.' },
  ],
  pathology: [
    { id: 'limits', label: 'La descrizione corrisponde alla modifica dei parametri e i limiti sono dichiarati.' },
  ],
  cell: [
    {
      id: 'direction',
      label:
        'L’effetto che il modello produce è quello giusto per il bersaglio indicato, e la spiegazione lo dice correttamente.',
    },
    {
      id: 'limits',
      label: 'Che cosa il modello lascia fuori è dichiarato, e nessun valore assoluto è presentato come misura reale.',
    },
  ],
  ecg: [{ id: 'pattern', label: 'Il tracciato sintetico rappresenta il quadro descritto, senza reperti fuorvianti.' }],
  echo: [
    {
      id: 'view',
      label: 'Come ottenere la vista e come appare sullo schermo corrispondono alla linea guida citata.',
    },
    {
      id: 'section',
      label: 'Le strutture elencate compaiono nella sezione del modello, etichettate al posto giusto.',
    },
  ],
  model: [
    { id: 'limits', label: 'Assunzioni, limiti e valori di riferimento del modello sono corretti e dichiarati.' },
  ],
};

export const checklistFor = (kind: ReviewKind): ChecklistItem[] => [...COMMON, ...SPECIFIC[kind]];

/** An approval needs every box ticked; a request for changes needs a note that says what to change. */
export function validateDecision(
  kind: ReviewKind,
  decision: Decision,
  checklist: Record<string, boolean>,
  notes: string | null | undefined,
): string | null {
  if (decision === 'approved') {
    const missing = checklistFor(kind).filter((c) => checklist[c.id] !== true);
    if (missing.length) return `Per approvare servono tutte le verifiche: manca «${missing[0]!.label}»`;
    return null;
  }
  if (!notes || notes.trim().length < 10)
    return 'Per richiedere modifiche scrivi cosa va cambiato (almeno 10 caratteri).';
  return null;
}

/* ───────────────────────────── Stable JSON ───────────────────────────── */

/** Same data, same text: keys sorted, undefined and functions dropped (code is covered by tests, not by review). */
export function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'function' || v === undefined ? null : canonical(v)));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v === undefined || typeof v === 'function') continue;
      out[key] = canonical(v);
    }
    return out;
  }
  return value;
}

export const stableJson = (value: unknown) => JSON.stringify(canonical(value));

/* ────────────────────────────── What changed ─────────────────────────── */

export interface FieldChange {
  path: string;
  before: string | null;
  after: string | null;
}

function flatten(value: unknown, prefix: string, out: Map<string, string>) {
  if (Array.isArray(value)) {
    if (!value.length) out.set(prefix, '[]');
    value.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  } else if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (!keys.length) out.set(prefix, '{}');
    for (const k of keys) flatten((value as Record<string, unknown>)[k], prefix ? `${prefix}.${k}` : k, out);
  } else out.set(prefix, value === null ? 'null' : String(value));
}

/** Field-by-field differences between the reviewed snapshot and the current item. */
export function diffItems(before: unknown, after: unknown): FieldChange[] {
  const a = new Map<string, string>();
  const b = new Map<string, string>();
  flatten(canonical(before), '', a);
  flatten(canonical(after), '', b);
  const paths = [...new Set([...a.keys(), ...b.keys()])].sort();
  return paths.flatMap((path) => {
    const x = a.get(path) ?? null;
    const y = b.get(path) ?? null;
    return x === y ? [] : [{ path, before: x, after: y }];
  });
}
