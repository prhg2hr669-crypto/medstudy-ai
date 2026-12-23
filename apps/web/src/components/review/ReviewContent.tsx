import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { TOPIC_BY_ID } from '@medstudy/content';
import { SOURCES } from '@medstudy/content/sources';
import { RHYTHM_LABELS } from '@medstudy/sim/case-ecg';
import { ECG_LAB_GROUPS, ECG_PATTERNS, READING_STEPS, SITE_LABELS } from '@medstudy/sim/ecg-lab';
import type { FieldChange } from '@/lib/review';
import { cx } from '@/components/ui';

/**
 * What a reviewer signs, laid out for reading: every field of the item as
 * it is in the files, labelled in Italian, with sources resolved to their
 * citation and topics to their title. Generic on purpose: a field added to a
 * content type shows up here without code changes, so nothing is signed
 * unseen.
 */

const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

const LABELS: Record<string, string> = {
  // Shared
  title: 'Titolo',
  titleIt: 'Titolo italiano',
  titleEn: 'Titolo inglese',
  subtitle: 'Sottotitolo',
  label: 'Etichetta',
  summary: 'Sintesi',
  description: 'Descrizione',
  intro: 'Introduzione',
  body: 'Testo',
  text: 'Testo',
  keyPoints: 'Punti chiave',
  misconceptions: 'Errori frequenti',
  wrong: 'Affermazione sbagliata',
  right: 'Correzione',
  clinical: 'Collegamento clinico',
  sources: 'Fonti',
  sourceId: 'Fonte',
  locator: 'Capitolo o sezione',
  topicId: 'Argomento',
  topicIds: 'Argomenti collegati',
  // Echo views
  abbr: 'Sigla',
  window: 'Finestra acustica',
  howTo: 'Come si ottiene',
  shows: 'Che cosa mostra',
  structures: 'Strutture nel piano (verificate sul modello)',
  depth: 'Profondità dell’immagine (cm)',
  modelNote: 'Nota sul modello',
  parentId: 'Argomento superiore',
  version: 'Versione',
  // Topics
  kind: 'Tipo',
  discipline: 'Disciplina',
  lenses: 'Lenti',
  // Questions
  type: 'Tipo di domanda',
  difficulty: 'Difficoltà (1 ricordo, 2 comprensione, 3 applicazione)',
  stem: 'Domanda',
  vignette: 'Caso clinico',
  options: 'Opzioni',
  rationale: 'Motivazione',
  correct: 'Risposta corretta',
  answers: 'Risposte accettate',
  modelAnswer: 'Risposta modello',
  explanation: 'Spiegazione',
  reasoning: 'Ragionamento',
  keywords: 'Parole chiave (ogni gruppo deve comparire)',
  // Oral rubrics
  questions: 'Domande',
  prompt: 'Domanda',
  followUp: 'Domanda di approfondimento',
  weight: 'Peso',
  patterns: 'Espressioni che rivelano l’errore',
  correction: 'Correzione',
  // Anatomy
  names: 'Nomi',
  it: 'Italiano',
  en: 'Inglese',
  la: 'Latino',
  layer: 'Strato',
  atlas: 'Parti nell’atlante',
  schematic: 'Geometria schematica (non anatomia segmentata)',
  relations: 'Rapporti',
  // BioLab
  control: 'Parametro da variare',
  unit: 'Unità',
  min: 'Minimo',
  max: 'Massimo',
  step: 'Passo',
  suggested: 'Valore suggerito',
  question: 'Domanda',
  prediction: 'Previsione',
  expected: 'Risultato atteso',
  limit: 'Limite del modello',
  watch: 'Cosa osservare',
  note: 'Che cosa rappresenta',
  block: 'Frazione di corrente bloccata',
  sympathetic: 'Tono autonomo',
  paceHz: 'Frequenza di stimolazione (Hz)',
  ko: 'Potassio extracellulare (mmol/L)',
  ki: 'Potassio intracellulare (mmol/L)',
  nao: 'Sodio extracellulare (mmol/L)',
  nai: 'Sodio intracellulare (mmol/L)',
  patch: 'Modifica dei parametri del modello',
  // ECG
  delta: 'Variazioni rispetto al tracciato normale (mV)',
  qrs: 'QRS',
  st: 'Tratto ST',
  t: 'Onda T',
  a: 'Ampiezza',
  c: 'Centro',
  w: 'Larghezza (σ)',
  aVR: 'aVR',
  aVL: 'aVL',
  aVF: 'aVF',
  // ECG lab
  group: 'Gruppo',
  site: 'Sede del disturbo',
  conduction: 'Conduzione nelle branche',
  profile: 'Profilo dei battiti condotti',
  params: 'Parametri regolabili',
  default: 'Valore predefinito',
  reading: 'Valori usati nella lettura guidata',
  set: 'Imposta anche',
  escape: 'Ritmo di scappamento',
  escapeRate: 'Frequenza di scappamento (al minuto)',
  atrialRate: 'Frequenza atriale (al minuto)',
  ratio: 'Rapporto di conduzione',
  pvcEvery: 'Un’extrasistole ogni (battiti)',
  rate: 'Frequenza (al minuto)',
  pr: 'PR',
  mechanism: 'Meccanismo',
  criteria: 'Criteri ECG',
  tips: 'Consigli di lettura',
  readingKey: 'Chiave della lettura guidata (la prima risposta è quella mostrata come attesa)',
  readingWhen: 'Chiave diversa per alcuni valori',
  param: 'Parametro',
  p: 'Onde P',
  partial: 'Risposte che valgono mezzo punto',
  notes: 'Che cosa vede un lettore attento',
  diagnosis: 'Conclusione',
  measured: 'Misure sul tracciato ai valori predefiniti (intervalli in ms, asse in gradi)',
  ventricularRate: 'Frequenza ventricolare (al minuto)',
  regularity: 'Regolarità degli R–R',
  atrial: 'Attività atriale',
  qt: 'QT',
  qtc: 'QTc (Bazett)',
  axis: 'Asse',
  morphology: 'Attivazione dei complessi dominanti',
  conducted: 'Battiti condotti',
  ectopic: 'Battiti da un focolaio ventricolare o giunzionale',
  blocked: 'Onde P non condotte',
  complexes: 'Complessi disegnati per derivazione (onde gaussiane: mV, s dall’inizio del QRS)',
  normal: 'Conduzione normale',
  rbbb: 'Blocco di branca destra',
  lbbb: 'Blocco di branca sinistra',
  pvc: 'Battito da un focolaio ventricolare',
  vt: 'Tachicardia ventricolare',
  // Model
  about: 'Descrizione del modello',
  assumptions: 'Assunzioni',
  limits: 'Limiti',
  references: 'Riferimenti',
  parameters: 'Parametri',
  referenceRanges: 'Valori di riferimento',
  // Clinical cases
  setting: 'Contesto',
  disclaimer: 'Avvertenza per lo studente',
  patient: 'Paziente',
  age: 'Età',
  sex: 'Sesso',
  arrival: 'Arrivo',
  chiefComplaint: 'Motivo dell’accesso',
  initial: 'Stato iniziale',
  vitals: 'Parametri vitali',
  rhythm: 'Ritmo',
  facts: 'Anamnesi (risposte del paziente)',
  category: 'Categoria',
  important: 'Elemento chiave',
  intents: 'Domande che la attivano',
  answer: 'Risposta',
  exam: 'Esame obiettivo',
  finding: 'Reperto',
  minutes: 'Minuti richiesti',
  investigations: 'Esami',
  result: 'Referto',
  resultAfter: 'Referto disponibile dopo (min)',
  interpretation: 'Interpretazione',
  values: 'Valori',
  name: 'Nome',
  value: 'Valore',
  reference: 'Intervallo di riferimento',
  flag: 'Segnalazione',
  ecgProfile: 'Tracciato ECG sintetico',
  treatments: 'Terapie e azioni',
  detail: 'Dettaglio',
  effect: 'Effetto',
  message: 'Messaggio',
  later: 'Effetto ritardato',
  afterMinutes: 'Dopo (min)',
  lowPressure: 'Se la pressione è bassa',
  belowSbp: 'Sotto una PAS di (mmHg)',
  requires: 'Richiede prima',
  blockedMessage: 'Messaggio se non consentita',
  ends: 'Termina il caso',
  events: 'Eventi',
  atMinute: 'Al minuto',
  unless: 'Salvo se già fatto',
  diagnoses: 'Diagnosi differenziali',
  correctDiagnosis: 'Diagnosi corretta',
  rubric: 'Griglia di valutazione',
  criterion: 'Criterio',
  met: 'Commento se soddisfatto',
  missed: 'Commento se mancato',
  milestones: 'Tempi del caso',
  target: 'Obiettivo (min)',
  hint: 'Suggerimento',
  missing: 'Se manca',
  from: 'Da',
  to: 'A',
  key: 'Azione',
  any: 'Azioni (ne basta una)',
  first: 'Azioni da fare prima',
  then: 'Azioni da fare dopo',
  otherwise: 'Se nessuna delle azioni successive è stata fatta',
  outcomes: 'Esiti',
  next: 'Per continuare',
  href: 'Collegamento',
  physiology: 'Fisiologia del caso sul modello',
  before: 'Prima',
  after: 'Dopo',
  timeLimit: 'Durata massima (min)',
  minutesPerQuestion: 'Minuti per domanda',
  unknownReply: 'Risposta quando il paziente non capisce',
  hr: 'FC (bpm)',
  sbp: 'PAS (mmHg)',
  dbp: 'PAD (mmHg)',
  spo2: 'SpO₂ (%)',
  rr: 'FR (atti/min)',
  temp: 'Temperatura (°C)',
  pain: 'Dolore (0–10)',
};

/** The answers of a step of the guided ECG reading, by value. */
const stepOptions = (id: string) =>
  Object.fromEntries((READING_STEPS.find((s) => s.id === id)?.options ?? []).map((o) => [o.value, o.label]));

const MORPHOLOGY: Record<string, string> = {
  normal: 'Conduzione normale',
  rbbb: 'Blocco di branca destra',
  lbbb: 'Blocco di branca sinistra',
  pvc: 'Da un focolaio ventricolare',
  vt: 'Tachicardia ventricolare',
};

/** Enumerated values in Italian; the value as written in the files stays in the tooltip. */
const VALUES: Record<string, Record<string, string>> = {
  type: {
    mcq: 'Scelta multipla',
    clinical: 'Caso clinico a scelta multipla',
    true_false: 'Vero o falso',
    completion: 'Completamento',
    open: 'Risposta aperta',
    // Rhythms of the ECG generator
    sinus: 'Ritmo sinusale',
    af: 'Fibrillazione atriale',
    flutter: 'Flutter atriale',
    wenckebach: 'Blocco AV di II grado, Mobitz I',
    mobitz2: 'Blocco AV di II grado, Mobitz II',
    avb2to1: 'Blocco AV 2:1',
    avb3: 'Blocco AV di III grado',
    vt: 'Tachicardia ventricolare',
  },
  kind: {
    // ECG lab parameters
    range: 'Valore su un intervallo',
    choice: 'Scelta tra opzioni',
    // Topics
    system: 'Sistema',
    organ: 'Organo',
    structure: 'Struttura',
    process: 'Processo',
    concept: 'Concetto',
    pathology: 'Patologia',
    drug_class: 'Classe di farmaci',
    skill: 'Abilità',
    area: 'Area',
    // Investigations in a clinical case
    ecg: 'ECG',
    lab: 'Laboratorio',
    imaging: 'Imaging',
    bedside: 'Al letto del paziente',
    // Rubric criteria
    done_within: 'Fatto entro un tempo',
    any_within: 'Almeno una di queste azioni entro un tempo',
    done: 'Fatto',
    not_done: 'Non fatto',
    before: 'In quest’ordine',
    gap_within: 'Intervallo massimo tra due azioni',
  },
  discipline: {
    anatomy: 'Anatomia',
    histology: 'Istologia',
    physiology: 'Fisiologia',
    electrophysiology: 'Elettrofisiologia',
    biochemistry: 'Biochimica',
    pathology: 'Patologia',
    pharmacology: 'Farmacologia',
    clinical: 'Clinica',
    semeiotics: 'Semeiotica',
  },
  lenses: { anatomy: 'Anatomia', physiology: 'Fisiologia', clinic: 'Clinica', exam: 'Esame' },
  layer: {
    chambers: 'Camere cardiache',
    valves: 'Valvole',
    subvalvular: 'Apparato sottovalvolare',
    vessels: 'Grandi vasi',
    coronary: 'Circolo coronarico',
    conduction: 'Sistema di conduzione',
  },
  category: {
    // History in a clinical case
    presenting: 'Motivo dell’accesso',
    pain: 'Dolore',
    symptom: 'Sintomo principale',
    associated: 'Sintomi associati',
    history: 'Anamnesi patologica',
    risk: 'Fattori di rischio',
    medications: 'Farmaci',
    social: 'Anamnesi sociale',
    negatives: 'Negatività pertinenti',
    // Rubric items
    critical: 'Critico',
    important: 'Importante',
    avoid: 'Da evitare',
  },
  sex: { M: 'Maschio', F: 'Femmina' },
  flag: { H: 'Alto', L: 'Basso', N: 'Nella norma' },
  rhythm: RHYTHM_LABELS,
  otherwise: {
    first_done: 'soddisfatto se è stata fatta almeno una delle prime',
    na: 'non applicabile',
    met: 'soddisfatto',
  },
  // ECG lab
  group: Object.fromEntries(ECG_LAB_GROUPS.map((g) => [g.id, g.title])),
  site: SITE_LABELS,
  conduction: { rbbb: 'Blocco di branca destra', lbbb: 'Blocco di branca sinistra', normal: 'Normale' },
  escape: { junctional: 'Giunzionale', ventricular: 'Ventricolare' },
  ratio: { variable: 'Variabile' },
  regularity: stepOptions('rhythm'),
  atrial: { p: 'Onde P', flutter: 'Onde di flutter', fibrillation: 'Fibrillazione' },
  morphology: MORPHOLOGY,
  p: stepOptions('p'),
  pr: stepOptions('pr'),
  qrs: stepOptions('qrs'),
  st: stepOptions('st'),
  diagnosis: Object.fromEntries(ECG_PATTERNS.map((p) => [p.id, p.title])),
};

const valueLabel = (name: string, value: string) => VALUES[name]?.[value];

/** Reading order: what the item says first, then how it is used, sources last. */
const ORDER = [
  'title',
  'titleIt',
  'titleEn',
  'abbr',
  'window',
  'howTo',
  'shows',
  'structures',
  'depth',
  'modelNote',
  'names',
  'label',
  'subtitle',
  'version',
  'type',
  'difficulty',
  'stem',
  'vignette',
  'question',
  'prompt',
  'summary',
  'description',
  'intro',
  'text',
  'setting',
  'disclaimer',
  'patient',
  'initial',
  'keyPoints',
  'body',
  'options',
  'correct',
  'answers',
  'modelAnswer',
  'explanation',
  'reasoning',
  'misconceptions',
  'clinical',
  'relations',
  'prediction',
  'control',
  'suggested',
  'expected',
  'watch',
  'limit',
  // ECG lab patterns: the teaching first, then how the tracing is made and graded.
  'group',
  'site',
  'mechanism',
  'criteria',
  'tips',
  'rhythm',
  'conduction',
  'profile',
  'params',
  'readingKey',
  'readingWhen',
  'measured',
  'complexes',
  // ECG rhythms, readings and measurements, in the order of a systematic reading.
  'ventricularRate',
  'rate',
  'ratio',
  'escape',
  'escapeRate',
  'pvcEvery',
  'regularity',
  'atrial',
  'atrialRate',
  'p',
  'pr',
  'qrs',
  'axis',
  'st',
  't',
  'qt',
  'qtc',
  'morphology',
  'conducted',
  'ectopic',
  'blocked',
  'partial',
  'notes',
];
const LAST = ['topicIds', 'topicId', 'parentId', 'sources'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isPrimitive = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
const isSourceList = (v: unknown): v is { sourceId: string; locator?: string }[] =>
  Array.isArray(v) && v.every((s) => isObj(s) && typeof s.sourceId === 'string');

/** Labels that depend on the object a field is in, as `parent.field`. */
const CONTEXT_LABELS: Record<string, string> = {
  'rhythm.type': 'Tipo di ritmo',
  'params.kind': 'Tipo di parametro',
  'readingWhen.reading': 'Chiave in questo caso',
};

export const fieldLabel = (key: string, parent?: string) =>
  (parent ? CONTEXT_LABELS[`${parent}.${key}`] : undefined) ??
  LABELS[key] ??
  key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');

function sortKeys(keys: string[]): string[] {
  const rank = (k: string) => (ORDER.includes(k) ? ORDER.indexOf(k) : LAST.includes(k) ? 1000 + LAST.indexOf(k) : 500);
  return [...keys].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function Primitive({ name, value }: { name: string; value: unknown }) {
  if (value === null || value === undefined) return <span className="text-pearl-3">—</span>;
  if (typeof value === 'boolean')
    return <span>{name === 'correct' ? (value ? 'Vero' : 'Falso') : value ? 'sì' : 'no'}</span>;
  if (typeof value === 'number')
    return <span className="tabular">{value.toLocaleString('it-IT', { maximumFractionDigits: 6 })}</span>;
  const named = typeof value === 'string' ? valueLabel(name, value) : undefined;
  if (named) return <span title={String(value)}>{named}</span>;
  return <span className="whitespace-pre-line">{String(value)}</span>;
}

function Topic({ id }: { id: string }) {
  const t = TOPIC_BY_ID.get(id);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2 py-0.5 text-xs text-pearl-2"
      title={id}
    >
      {t ? t.titleIt : <span className="font-mono">{id}</span>}
    </span>
  );
}

function Sources({ list }: { list: { sourceId: string; locator?: string }[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {list.map((s, i) => {
        const src = SOURCE_BY_ID.get(s.sourceId);
        return (
          <li key={i} className="text-sm leading-relaxed text-pearl-2">
            {src ? src.citation : <span className="text-critical">Fonte sconosciuta: {s.sourceId}</span>}
            {s.locator ? (
              <span className="ml-1 text-ice">· {s.locator}</span>
            ) : (
              <span className="ml-1 text-pearl-3">· nessun capitolo indicato</span>
            )}
            {src?.url ? (
              <a href={src.url} target="_blank" rel="noreferrer" className="ml-2 text-xs text-ice hover:underline">
                apri
              </a>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function Row({ label, children, depth }: { label: string; children: ReactNode; depth: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className={depth === 0 ? 'eyebrow' : 'text-xs text-pearl-3'}>{label}</dt>
      <dd className={cx('leading-relaxed text-pearl', depth === 0 ? 'text-[15px]' : 'text-sm')}>{children}</dd>
    </div>
  );
}

/** Arrays that are running text, one paragraph per entry. */
const PARAGRAPHS = new Set(['body', 'text']);
/** Arrays of numbers that are measurements in order, not a minimum and a maximum. */
const NUMBER_LISTS = new Set(['pr']);
/** Arrays of sentences, listed even when every entry is short. */
const SENTENCES = new Set(['keyPoints', 'tips']);

function PrimitiveList({ name, items }: { name: string; items: unknown[] }) {
  if (items.length === 0) return <span className="text-pearl-3">nessuno</span>;
  if (PARAGRAPHS.has(name) && items.every((x) => typeof x === 'string'))
    return (
      <span className="flex flex-col gap-3">
        {items.map((x, i) => (
          <span key={i} className="block whitespace-pre-line">
            {String(x)}
          </span>
        ))}
      </span>
    );
  if (items.every((x) => typeof x === 'number')) {
    const numbers = items.map((x) => (x as number).toLocaleString('it-IT', { maximumFractionDigits: 6 }));
    return (
      <span className="tabular">
        {items.length === 2 && !NUMBER_LISTS.has(name) ? `${numbers[0]} – ${numbers[1]}` : numbers.join(' · ')}
      </span>
    );
  }
  if (items.every((x) => Array.isArray(x)))
    return (
      <span className="flex flex-wrap gap-1.5">
        {items.map((group, i) => (
          <span key={i} className="rounded-full border border-hairline px-2 py-0.5 text-xs text-pearl-2">
            {(group as unknown[]).map(String).join(' / ')}
          </span>
        ))}
      </span>
    );
  if (items.every((x) => typeof x === 'string' && x.length <= 40) && !SENTENCES.has(name))
    return (
      <span className="flex flex-wrap gap-1.5">
        {items.map((x, i) => (
          <span
            key={i}
            className="rounded-full border border-hairline px-2 py-0.5 text-xs text-pearl-2"
            title={String(x)}
          >
            {valueLabel(name, String(x)) ?? String(x)}
          </span>
        ))}
      </span>
    );
  return (
    <ul className="flex flex-col gap-2">
      {items.map((x, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-ice" aria-hidden />
          <span>
            <Primitive name={name} value={x} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A flat object (every value a primitive), such as vital signs: one line of name–value pairs. */
function Inline({ obj, parent }: { obj: Obj; parent?: string }) {
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      {sortKeys(Object.keys(obj)).map((k) => (
        <span key={k} className="text-sm">
          <span className="text-pearl-3">{fieldLabel(k, parent)}</span> <Primitive name={k} value={obj[k]} />
        </span>
      ))}
    </span>
  );
}

function Fields({ obj, depth, correct, parent }: { obj: Obj; depth: number; correct?: unknown; parent?: string }) {
  // `correct` names the right option of the `options` beside it (questions, BioLab predictions).
  const right = typeof obj.correct === 'string' ? obj.correct : correct;
  // The id is shown in the page header (top level) or in the item's own header (nested items).
  const keys = sortKeys(Object.keys(obj)).filter((k) => k !== 'id');
  return (
    <dl className={cx('flex flex-col', depth === 0 ? 'gap-6' : 'gap-3')}>
      {keys.map((k) => (
        <Field
          key={k}
          name={k}
          value={obj[k]}
          depth={depth}
          parent={parent}
          correct={k === 'options' ? right : undefined}
        />
      ))}
    </dl>
  );
}

function Field({
  name,
  value,
  depth,
  correct,
  parent,
}: {
  name: string;
  value: unknown;
  depth: number;
  correct?: unknown;
  parent?: string;
}) {
  const label = fieldLabel(name, parent);
  if (name === 'sources' && isSourceList(value))
    return (
      <Row label={label} depth={depth}>
        <Sources list={value} />
      </Row>
    );
  if ((name === 'topicId' || name === 'parentId') && typeof value === 'string')
    return (
      <Row label={label} depth={depth}>
        <Topic id={value} />
      </Row>
    );
  if (name === 'topicIds' && Array.isArray(value))
    return (
      <Row label={label} depth={depth}>
        <span className="flex flex-wrap gap-1.5">
          {value.map((id) => (
            <Topic key={String(id)} id={String(id)} />
          ))}
        </span>
      </Row>
    );
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((v) => isObj(v) && Object.values(v).every((x) => typeof x === 'number'))
  )
    // Small numeric records, such as the waves of an ECG complex: one line each.
    return (
      <Row label={label} depth={depth}>
        <ol className="flex flex-col gap-1">
          {value.map((v, i) => (
            <li key={i} className="flex items-baseline gap-3">
              <span className="tabular text-xs text-pearl-3">{i + 1}.</span>
              <Inline obj={v as Obj} parent={name} />
            </li>
          ))}
        </ol>
      </Row>
    );
  if (Array.isArray(value) && value.length > 0 && value.every(isObj))
    return (
      <details open={depth > 0 || value.length <= 12} className="group">
        <summary
          className={cx('cursor-pointer list-none select-none', depth === 0 ? 'eyebrow' : 'text-xs text-pearl-3')}
        >
          <span className="mr-1.5 inline-block transition-transform group-open:rotate-90" aria-hidden>
            ›
          </span>
          {label} · {value.length}
        </summary>
        <ol className="mt-3 flex flex-col gap-3">
          {value.map((v, i) => {
            const isRight = correct !== undefined && v.id === correct;
            return (
              <li
                key={i}
                className={cx(
                  'rounded-[var(--radius-card)] border px-4 py-3',
                  isRight ? 'border-ok/40 bg-ok/5' : 'border-hairline bg-white/[0.02]',
                )}
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-pearl-3">
                  <span className="tabular">{i + 1}.</span>
                  {typeof v.id === 'string' ? <span className="font-mono">{v.id}</span> : null}
                  {isRight ? (
                    <span className="inline-flex items-center gap-1 text-ok">
                      <Check className="size-3.5" aria-hidden /> indicata come corretta
                    </span>
                  ) : null}
                </div>
                <Fields obj={v} depth={depth + 1} parent={name} />
              </li>
            );
          })}
        </ol>
      </details>
    );
  if (Array.isArray(value))
    return (
      <Row label={label} depth={depth}>
        <PrimitiveList name={name} items={value} />
      </Row>
    );
  if (isObj(value)) {
    // Short values (vital signs, names) on one line; anything with running text as labelled fields.
    const flat = Object.values(value).every((v) => isPrimitive(v) && !(typeof v === 'string' && v.length > 60));
    return (
      <Row label={label} depth={depth}>
        {flat ? (
          <Inline obj={value} parent={name} />
        ) : (
          <div className="border-l border-hairline-strong pl-4">
            <Fields obj={value} depth={depth + 1} parent={name} />
          </div>
        )}
      </Row>
    );
  }
  return (
    <Row label={label} depth={depth}>
      <Primitive name={name} value={value} />
    </Row>
  );
}

export function ReviewContent({ data }: { data: unknown }) {
  if (!isObj(data)) return <Primitive name="" value={data} />;
  return <Fields obj={data} depth={0} />;
}

/** `keyPoints[1]` → «Punti chiave › 2», `sources[0].locator` → «Fonti › 1 › Capitolo o sezione». */
export function pathLabel(path: string): string {
  let parent: string | undefined;
  return path
    .split(/\.|(?=\[)/)
    .filter(Boolean)
    .map((seg) => {
      const m = /^\[(\d+)\]$/.exec(seg);
      if (m) return String(Number(m[1]) + 1);
      const label = fieldLabel(seg, parent);
      parent = seg;
      return label;
    })
    .join(' › ');
}

/** A changed value as the reviewer knows it: a source by its citation, a topic by its title, an enumerated value in Italian. */
function changedValue(path: string, value: string): string {
  if (path.endsWith('.sourceId')) return SOURCE_BY_ID.get(value)?.citation ?? value;
  if (/(^|\.)(topicId|parentId)$/.test(path) || /(^|\.)topicIds\[\d+\]$/.test(path))
    return TOPIC_BY_ID.get(value)?.titleIt ?? value;
  const key =
    path
      .replace(/\[\d+\]$/, '')
      .split(/\.|\[/)
      .pop() ?? '';
  return valueLabel(key, value) ?? value;
}

/** Field-by-field changes since the reviewed version. */
export function ChangeList({ changes }: { changes: FieldChange[] }) {
  if (!changes.length)
    return (
      <p className="text-sm text-pearl-3">
        Nessuna differenza nei campi: è cambiato solo l’ordine o la forma dei dati.
      </p>
    );
  return (
    <ol className="flex flex-col divide-y divide-hairline">
      {changes.map((c) => (
        <li
          key={c.path}
          className="grid grid-cols-1 gap-2 py-3 md:grid-cols-[minmax(0,200px)_minmax(0,1fr)_minmax(0,1fr)] md:gap-4"
        >
          <div className="text-xs text-pearl-3" title={c.path}>
            {pathLabel(c.path)}
          </div>
          <div className="text-sm leading-relaxed">
            <div className="eyebrow mb-1 md:hidden">Prima</div>
            {c.before === null ? (
              <span className="text-pearl-3">assente</span>
            ) : (
              <del className="whitespace-pre-line text-critical/90 decoration-critical/40">
                {changedValue(c.path, c.before)}
              </del>
            )}
          </div>
          <div className="text-sm leading-relaxed">
            <div className="eyebrow mb-1 md:hidden">Ora</div>
            {c.after === null ? (
              <span className="text-pearl-3">rimosso</span>
            ) : (
              <ins className="whitespace-pre-line text-ok no-underline">{changedValue(c.path, c.after)}</ins>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
