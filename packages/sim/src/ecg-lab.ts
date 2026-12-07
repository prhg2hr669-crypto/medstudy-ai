import type { SourceRef } from '@medstudy/content';
import {
  ecgFacts,
  frontalQrsAreas,
  seededRandom,
  type EcgFacts,
  type EcgSpec,
  type Regularity,
  type RhythmSpec,
} from './ecg12';

/**
 * HeartLab ECG lab: teaching patterns drawn by the synthetic generator
 * (ecg12.ts). Each pattern says where the problem is, how it arises, which ECG
 * criteria define it (with their sources) and how a careful reader gets there
 * step by step. A guided reading is graded against the facts measured on the
 * very strip the student reads (`ecgFacts`), so the expected answers always
 * match the drawing. Draft content until a physician reviews it; the tracings
 * are synthetic and must be labelled "ECG sintetico didattico".
 */

/** Seconds of tracing a reading is graded on: the 10 s of a standard 12-lead ECG. */
export const LAB_SECONDS = 10;

const G = (locator: string): SourceRef => ({ sourceId: 'src.guyton14', locator });
const IVCD: SourceRef = { sourceId: 'src.aha_ecg_2009_ivcd' };
const BRADY18: SourceRef = { sourceId: 'src.acc_aha_brady_2018' };
const AF24: SourceRef = { sourceId: 'src.esc_af_2024' };
const SVT15: SourceRef = { sourceId: 'src.acc_aha_svt_2015' };
const VA17: SourceRef = { sourceId: 'src.aha_va_2017' };
const UDMI: SourceRef = { sourceId: 'src.udmi4' };
const HTN18: SourceRef = { sourceId: 'src.esc_esh_htn_2018', locator: 'sez. 5.5.1.1, tabella 16' };

export const ECG_LAB_GROUPS = [
  { id: 'sinus', title: 'Ritmo sinusale' },
  { id: 'supraventricular', title: 'Aritmie sopraventricolari' },
  { id: 'av', title: 'Conduzione atrioventricolare' },
  { id: 'branches', title: 'Conduzione nelle branche' },
  { id: 'ventricular', title: 'Aritmie ventricolari' },
  { id: 'ischaemia', title: 'Ischemia e ipertrofia' },
] as const;
export type EcgLabGroup = (typeof ECG_LAB_GROUPS)[number]['id'];

/** Where the disturbance is, for the conduction map. */
export type ConductionSite =
  | 'none'
  | 'sa'
  | 'atria'
  | 'av_node'
  | 'av_uncertain'
  | 'infranodal'
  | 'av_complete'
  | 'right_bundle'
  | 'left_bundle'
  | 'ventricle'
  | 'myocardium';

/** The site of each disturbance in words, for the conduction map and the review console. */
export const SITE_LABELS: Record<ConductionSite, string> = {
  none: 'Nessun disturbo: conduzione normale',
  sa: 'Nodo seno-atriale: cambia solo la frequenza',
  atria: 'Atri: attività atriale disorganizzata o in rientro',
  av_node: 'Nodo atrioventricolare',
  av_uncertain: 'Giunzione atrioventricolare: nel nodo o più in basso',
  infranodal: 'Sotto il nodo: fascio di His e branche',
  av_complete: 'Giunzione atrioventricolare: nessun impulso passa',
  right_bundle: 'Branca destra',
  left_bundle: 'Branca sinistra',
  ventricle: 'Un focolaio nei ventricoli',
  myocardium: 'Miocardio del ventricolo sinistro',
};

export interface RangeParam {
  kind: 'range';
  id: 'rate' | 'pr';
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  default: number;
  /** Values drawn for a guided reading: away from the borders of the definition. */
  reading: [number, number];
}

export interface ChoiceOption {
  value: string;
  label: string;
  /** Other fields of the rhythm this choice sets (an escape rhythm brings its own rate). */
  set?: { escapeRate?: number };
}

export interface ChoiceParam {
  kind: 'choice';
  id: 'ratio' | 'escape' | 'pvcEvery';
  label: string;
  options: ChoiceOption[];
  default: string;
  reading: string[];
}

export type LabParam = RangeParam | ChoiceParam;
export type ParamValues = Record<string, number | string>;

/* ───────────── The guided reading ───────────── */

export type StepId = 'rate' | 'rhythm' | 'p' | 'pr' | 'qrs' | 'axis' | 'st' | 'diagnosis';
export type PAnswer = 'p_each' | 'p_premature' | 'p_more' | 'p_independent' | 'p_flutter' | 'p_fibrillation' | 'p_none';
export type PrAnswer =
  'pr_normal' | 'pr_long' | 'pr_lengthening' | 'pr_dropped' | 'pr_2to1' | 'pr_variable' | 'pr_none';
export type QrsAnswer =
  'narrow' | 'narrow_high_voltage' | 'narrow_premature_wide' | 'rbbb' | 'lbbb' | 'wide_ventricular';
export type AxisAnswer = 'normal' | 'left' | 'right' | 'extreme';
export type StAnswer = 'normal' | 'elevation' | 'depression_strain' | 'secondary';

export interface StepOption {
  value: string;
  label: string;
}

export interface ReadingStep {
  id: StepId;
  title: string;
  question: string;
  /** What to do on the tracing to answer. */
  how: string;
  /** Choice steps; the rate is a number and the diagnosis lists the patterns. */
  options?: StepOption[];
}

export const READING_STEPS: ReadingStep[] = [
  {
    id: 'rate',
    title: 'Frequenza',
    question: 'Qual è la frequenza ventricolare?',
    how: 'Se il ritmo è regolare, 300 diviso il numero di quadrati grandi tra due R; se è irregolare, conta i QRS nei 10 secondi della striscia e moltiplica per 6.',
  },
  {
    id: 'rhythm',
    title: 'Ritmo',
    question: 'Come sono gli intervalli R–R?',
    how: 'Prendi un intervallo R–R con il compasso e riportalo lungo la striscia del ritmo.',
    options: [
      { value: 'regular', label: 'Regolari' },
      { value: 'regularly_irregular', label: 'Irregolari, con uno schema che si ripete' },
      { value: 'irregularly_irregular', label: 'Irregolari, senza alcuno schema' },
    ],
  },
  {
    id: 'p',
    title: 'Attività atriale',
    question: 'Che cosa fanno gli atri?',
    how: 'Cerca le onde P in II e in V1, dove si vedono meglio, e contale rispetto ai QRS.',
    options: [
      { value: 'p_each', label: 'Un’onda P prima di ogni QRS' },
      { value: 'p_premature', label: 'Un’onda P prima di ogni QRS, tranne quelli prematuri' },
      { value: 'p_more', label: 'Più onde P che QRS' },
      { value: 'p_independent', label: 'Onde P indipendenti dai QRS' },
      { value: 'p_flutter', label: 'Onde F regolari «a dente di sega»' },
      { value: 'p_fibrillation', label: 'Nessuna onda P organizzata, linea di base irregolare' },
      { value: 'p_none', label: 'Nessuna attività atriale riconoscibile' },
    ],
  },
  {
    id: 'pr',
    title: 'Conduzione AV',
    question: 'Come si comporta l’intervallo PR?',
    how: 'Misura il PR dall’inizio della P all’inizio del QRS, battito dopo battito: 5 quadratini sono 200 ms.',
    options: [
      { value: 'pr_normal', label: 'Costante e normale (fino a 200 ms)' },
      { value: 'pr_long', label: 'Costante e lungo (oltre 200 ms)' },
      { value: 'pr_lengthening', label: 'Si allunga finché una P non è condotta' },
      { value: 'pr_dropped', label: 'Costante, con P non condotte senza preavviso' },
      { value: 'pr_2to1', label: 'Una P condotta e una no, regolarmente' },
      { value: 'pr_variable', label: 'Variabile: nessun rapporto fisso tra P e QRS' },
      { value: 'pr_none', label: 'Non misurabile: mancano le onde P' },
    ],
  },
  {
    id: 'qrs',
    title: 'QRS',
    question: 'Com’è il QRS?',
    how: 'Misura la durata nella derivazione in cui è più largo (3 quadratini sono 120 ms) e guarda la forma in V1 e in V6.',
    options: [
      { value: 'narrow', label: 'Stretto (meno di 120 ms)' },
      { value: 'narrow_high_voltage', label: 'Stretto, con voltaggi molto aumentati' },
      { value: 'narrow_premature_wide', label: 'Stretto, con complessi prematuri larghi e diversi' },
      { value: 'rbbb', label: 'Largo, rSR′ in V1 e S larga in I e V6' },
      { value: 'lbbb', label: 'Largo, R larga senza q in I e V6, S profonda in V1' },
      { value: 'wide_ventricular', label: 'Largo e bizzarro, di origine ventricolare' },
    ],
  },
  {
    id: 'axis',
    title: 'Asse',
    question: 'Dove punta l’asse elettrico nel piano frontale?',
    how: 'Metodo dei quadranti: guarda se il QRS è prevalentemente positivo o negativo in I e in aVF.',
    options: [
      { value: 'normal', label: 'Normale (da −30° a +90°)' },
      { value: 'left', label: 'Deviato a sinistra (da −30° a −90°)' },
      { value: 'right', label: 'Deviato a destra (da +90° a +180°)' },
      { value: 'extreme', label: 'Estremo (da −90° a ±180°)' },
    ],
  },
  {
    id: 'st',
    title: 'ST e onda T',
    question: 'Che cosa vedi nel tratto ST e nell’onda T?',
    how: 'Confronta il tratto ST con la linea isoelettrica (il tratto T–P) in tutte le derivazioni e cerca gruppi di derivazioni contigue.',
    options: [
      { value: 'normal', label: 'Nessuna alterazione' },
      { value: 'elevation', label: 'Sopraslivellamento in derivazioni contigue, con speculare' },
      { value: 'depression_strain', label: 'Sottoslivellamento con T negative asimmetriche nelle laterali' },
      { value: 'secondary', label: 'Alterazioni secondarie, opposte al QRS' },
    ],
  },
  {
    id: 'diagnosis',
    title: 'Conclusione',
    question: 'Che quadro è?',
    how: 'Metti insieme quello che hai trovato: la conclusione viene per ultima, non per prima.',
  },
];

export const STEP_BY_ID = new Map(READING_STEPS.map((s) => [s.id, s]));

export interface ReadingKey {
  /** Accepted answers; the first is the one shown as expected. */
  p: PAnswer[];
  pr: PrAnswer[];
  qrs: QrsAnswer[];
  st: StAnswer[];
  /** Answers worth half a point (on the right track, not the whole answer). */
  partial?: { p?: PAnswer[]; pr?: PrAnswer[]; qrs?: QrsAnswer[]; st?: StAnswer[]; diagnosis?: string[] };
  /** What a careful reader sees at each step, shown after the answer: findings only, no diagnosis. */
  notes: { rhythm?: string; p: string; pr: string; qrs: string; st: string };
}

export interface EcgPattern {
  id: string;
  group: EcgLabGroup;
  title: string;
  summary: string;
  topicId: string;
  site: ConductionSite;
  /** The generator's rhythm at the default parameters; each parameter overrides the field of the same name. */
  rhythm: RhythmSpec;
  conduction?: 'rbbb' | 'lbbb';
  /** Morphology overlay of the normally conducted beats (a key of ECG_PROFILES). */
  profile?: string;
  params: LabParam[];
  mechanism: string;
  criteria: { text: string; sources: SourceRef[] }[];
  /** Reading advice; not cited, so it states nothing the criteria do not support. */
  tips: string[];
  reading: ReadingKey;
  /** The key for some parameter values (an escape rhythm changes the QRS). */
  readingWhen?: {
    param: string;
    value: string;
    reading: Partial<Omit<ReadingKey, 'notes'>> & { notes?: Partial<ReadingKey['notes']> };
  }[];
  sources: SourceRef[];
  status: 'draft';
}

const rate = (label: string, min: number, max: number, def: number, reading: [number, number]): RangeParam => ({
  kind: 'range',
  id: 'rate',
  label,
  unit: 'al minuto',
  min,
  max,
  step: 1,
  default: def,
  reading,
});

const SINUS_NOTES = {
  p: 'Ogni QRS è preceduto da un’onda P positiva in I e II e negativa in aVR, e ogni P è seguita da un QRS.',
  pr: 'Il PR è costante e non supera 200 ms.',
  qrs: 'Piccole q settali in I, V5 e V6 e onda R che cresce da V1 a V5: la conduzione nei ventricoli è normale.',
  st: 'Tratto ST isoelettrico e onde T concordanti con il QRS.',
};

const SINUS_KEY: Omit<ReadingKey, 'notes'> = { p: ['p_each'], pr: ['pr_normal'], qrs: ['narrow'], st: ['normal'] };

/* ───────────── The catalogue ───────────── */

export const ECG_PATTERNS: EcgPattern[] = [
  {
    id: 'sinus_normal',
    group: 'sinus',
    title: 'Ritmo sinusale normale',
    summary:
      'Il riferimento da cui partire: ogni QRS è preceduto da un’onda P positiva in I e II, con PR, QRS e tratto ST normali.',
    topicId: 'cv.ep.normal_ecg',
    site: 'none',
    rhythm: { type: 'sinus', rate: 72 },
    params: [rate('Frequenza sinusale', 60, 100, 72, [62, 95])],
    mechanism:
      'L’impulso nasce nel nodo seno-atriale e attiva gli atri dall’alto a destra verso il basso a sinistra (onda P), rallenta nel nodo atrioventricolare (segmento PR) e raggiunge in fretta i ventricoli lungo il fascio di His, le branche e le fibre di Purkinje: per questo il QRS è stretto.',
    criteria: [
      { text: 'Onda P positiva in I, II e aVF e negativa in aVR, prima di ogni QRS.', sources: [G('cap. 12')] },
      {
        text: 'PR costante, non oltre 200 ms: oltre si parla di blocco atrioventricolare di primo grado.',
        sources: [BRADY18],
      },
      {
        text: 'QRS stretto: nell’adulto, sopra 110 ms si parla di disturbo della conduzione intraventricolare, completo da 120 ms.',
        sources: [IVCD],
      },
    ],
    tips: [
      'Leggi sempre nello stesso ordine: frequenza, ritmo, onde P, PR, QRS, asse, tratto ST e onda T. La conclusione viene per ultima.',
      'A 25 mm/s un quadratino vale 40 ms e un quadrato grande 200 ms; a 10 mm/mV un quadratino vale 0,1 mV.',
    ],
    reading: { ...SINUS_KEY, notes: SINUS_NOTES },
    sources: [G('cap. 11'), G('cap. 12'), BRADY18, IVCD],
    status: 'draft',
  },
  {
    id: 'sinus_brady',
    group: 'sinus',
    title: 'Bradicardia sinusale',
    summary: 'Ritmo sinusale lento: ogni QRS ha la sua onda P normale, ma la frequenza è sotto 50 al minuto.',
    topicId: 'cv.ep.sinus_rhythms',
    site: 'sa',
    rhythm: { type: 'sinus', rate: 45 },
    params: [rate('Frequenza sinusale', 35, 49, 45, [38, 47])],
    mechanism:
      'Il nodo seno-atriale scarica più lentamente, per lo più per un tono vagale prevalente (nel sonno, negli atleti allenati) o per farmaci che lo rallentano, più raramente per una malattia del nodo. La conduzione a valle è normale.',
    criteria: [
      { text: 'Onde P di aspetto sinusale prima di ogni QRS, con PR costante.', sources: [BRADY18] },
      {
        text: 'Frequenza sotto 50 al minuto secondo le linee guida ACC/AHA/HRS 2018; molti testi usano ancora la soglia di 60.',
        sources: [BRADY18],
      },
    ],
    tips: [
      'Con il ritmo lento il QT si allunga: va corretto per la frequenza prima di dirlo patologico.',
      'Una frequenza bassa, da sola, non dice se serve fare qualcosa: contano i sintomi e il contesto.',
    ],
    reading: {
      ...SINUS_KEY,
      notes: {
        ...SINUS_NOTES,
        p: 'Ogni QRS ha la sua onda P di aspetto sinusale, solo più distanziata dalla precedente.',
      },
    },
    sources: [BRADY18, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'sinus_tachy',
    group: 'sinus',
    title: 'Tachicardia sinusale',
    summary:
      'Ritmo sinusale veloce, sopra 100 al minuto: le onde P ci sono e precedono ogni QRS, ma si avvicinano all’onda T del battito precedente.',
    topicId: 'cv.ep.sinus_rhythms',
    site: 'sa',
    rhythm: { type: 'sinus', rate: 120 },
    params: [rate('Frequenza sinusale', 101, 160, 120, [108, 145])],
    mechanism:
      'Il nodo seno-atriale accelera per l’attivazione simpatica: esercizio, febbre, dolore, ipovolemia, ipossia, anemia, ansia. È di solito la risposta a qualcosa, e la domanda da farsi è perché.',
    criteria: [
      { text: 'Onde P di aspetto sinusale prima di ogni QRS, con PR costante.', sources: [SVT15] },
      { text: 'Frequenza sopra 100 al minuto.', sources: [SVT15] },
    ],
    tips: [
      'A frequenze alte la P può cadere sulla T del battito precedente: cercala in V1 e in II.',
      'Una tachicardia regolare a QRS stretto intorno a 150 al minuto può essere un flutter con conduzione 2:1: cerca le onde F prima di chiamarla sinusale.',
    ],
    reading: {
      ...SINUS_KEY,
      notes: { ...SINUS_NOTES, p: 'Le onde P ci sono, una prima di ogni QRS, vicine alla T del battito precedente.' },
    },
    sources: [SVT15, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'af',
    group: 'supraventricular',
    title: 'Fibrillazione atriale',
    summary:
      'Gli atri non si attivano più in modo organizzato: niente onde P, linea di base irregolare e intervalli R–R senza alcuno schema.',
    topicId: 'cv.ep.atrial_fibrillation',
    site: 'atria',
    rhythm: { type: 'af', rate: 115 },
    params: [rate('Frequenza ventricolare media', 60, 160, 115, [70, 150])],
    mechanism:
      'Molti fronti d’onda girano in modo caotico negli atri, con diverse centinaia di attivazioni al minuto. Il nodo atrioventricolare ne lascia passare solo una parte e in modo irregolare: la frequenza ventricolare dipende dalle sue proprietà, dal tono autonomico e dai farmaci.',
    criteria: [
      { text: 'Nessuna onda P distinta e ripetitiva.', sources: [AF24] },
      {
        text: 'Intervalli R–R irregolari, senza uno schema, quando la conduzione atrioventricolare non è compromessa.',
        sources: [AF24],
      },
      {
        text: 'La diagnosi richiede un ECG che la documenti, a 12 derivazioni o a una o più derivazioni.',
        sources: [AF24],
      },
    ],
    tips: [
      'Le onde di fibrillazione (f) si vedono meglio in V1 e nelle derivazioni inferiori, ma possono essere quasi piatte.',
      'Con un ritmo così irregolare la frequenza si stima contando i QRS in 10 secondi e moltiplicando per 6.',
      'Un ritmo irregolare non basta: extrasistoli frequenti, un flutter con conduzione variabile o un Wenckebach sono irregolari, ma hanno attività atriale organizzata.',
    ],
    reading: {
      p: ['p_fibrillation'],
      pr: ['pr_none'],
      qrs: ['narrow'],
      st: ['normal'],
      partial: { p: ['p_none'] },
      notes: {
        p: 'Non c’è nessuna onda P ripetitiva: la linea di base ondeggia in modo irregolare (onde f), più visibile in V1.',
        pr: 'Senza onde P il PR non si può misurare.',
        qrs: 'Gli impulsi che superano il nodo viaggiano sulle vie normali, quindi il QRS resta stretto.',
        st: 'Le onde f increspano la linea di base, ma il tratto ST non è spostato.',
      },
    },
    sources: [AF24, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'flutter',
    group: 'supraventricular',
    title: 'Flutter atriale',
    summary:
      'Un circuito di rientro nell’atrio destro gira a circa 300 al minuto: onde F regolari a dente di sega, condotte ai ventricoli una ogni due o quattro.',
    topicId: 'cv.ep.atrial_flutter',
    site: 'atria',
    rhythm: { type: 'flutter', ratio: 2 },
    params: [
      {
        kind: 'choice',
        id: 'ratio',
        label: 'Conduzione atrioventricolare',
        options: [
          { value: '2', label: '2:1' },
          { value: '4', label: '4:1' },
          { value: 'variable', label: 'Variabile' },
        ],
        default: '2',
        reading: ['2', '4'],
      },
    ],
    mechanism:
      'Nel flutter tipico il fronte d’onda gira attorno alla tricuspide passando per l’istmo cavo-tricuspidale, a circa 300 giri al minuto. Il nodo atrioventricolare non può condurli tutti: ne passa uno ogni due (frequenza ventricolare intorno a 150) o ogni quattro (intorno a 75).',
    criteria: [
      {
        text: 'Flutter tipico antiorario: onde F regolari, prevalentemente negative a dente di sega in II, III e aVF e positive in V1.',
        sources: [SVT15],
      },
      { text: 'Frequenza atriale intorno a 300 al minuto.', sources: [SVT15] },
      { text: 'Conduzione ai ventricoli fissa (2:1, 4:1) o variabile.', sources: [SVT15] },
    ],
    tips: [
      'Una tachicardia regolare a QRS stretto a 150 al minuto è sospetta per flutter 2:1: un’onda F si nasconde spesso nel QRS o nella T.',
      'Tra un’onda F e l’altra non c’è un tratto isoelettrico, a differenza delle onde P di una tachicardia atriale.',
    ],
    reading: {
      p: ['p_flutter'],
      pr: ['pr_none'],
      qrs: ['narrow'],
      st: ['normal'],
      partial: { p: ['p_more'] },
      notes: {
        p: 'Al posto delle P ci sono onde F regolari, negative a dente di sega in II, III e aVF e positive in V1, senza tratto isoelettrico.',
        pr: 'Non ci sono onde P: conta il rapporto tra onde F e QRS, non un intervallo PR.',
        qrs: 'Stretto: la conduzione nei ventricoli è normale.',
        st: 'Le onde F si sovrappongono al tratto ST, che di per sé non è spostato.',
      },
    },
    sources: [SVT15, AF24],
    status: 'draft',
  },
  {
    id: 'avb1',
    group: 'av',
    title: 'Blocco AV di primo grado',
    summary: 'Ogni onda P è condotta, ma in ritardo: il PR supera 200 ms ed è sempre lo stesso.',
    topicId: 'cv.ep.av_block',
    site: 'av_node',
    rhythm: { type: 'sinus', rate: 70, pr: 0.28 },
    params: [
      rate('Frequenza sinusale', 55, 95, 70, [60, 90]),
      {
        kind: 'range',
        id: 'pr',
        label: 'Intervallo PR',
        unit: 'ms',
        min: 220,
        max: 400,
        step: 10,
        default: 280,
        reading: [240, 360],
      },
    ],
    mechanism:
      'La conduzione nel nodo atrioventricolare è rallentata, per tono vagale, farmaci che agiscono sul nodo o malattia del sistema di conduzione: l’impulso arriva comunque ai ventricoli, sempre con lo stesso ritardo.',
    criteria: [
      { text: 'PR oltre 200 ms.', sources: [BRADY18] },
      { text: 'Ogni onda P è seguita da un QRS: nessuna P è bloccata.', sources: [BRADY18] },
    ],
    tips: [
      'Misura il PR dove è più lungo, dall’inizio della P all’inizio del QRS.',
      'Più che un blocco è un ritardo: il ritmo resta regolare e ogni battito è condotto.',
    ],
    reading: {
      p: ['p_each'],
      pr: ['pr_long'],
      qrs: ['narrow'],
      st: ['normal'],
      notes: {
        p: 'Ogni QRS è preceduto da un’onda P sinusale e ogni P è seguita da un QRS.',
        pr: 'Il PR è costante ma supera 200 ms: la P si allontana dal suo QRS.',
        qrs: 'Stretto: i battiti condotti raggiungono i ventricoli lungo le vie normali.',
        st: 'Nessuna alterazione del tratto ST.',
      },
    },
    sources: [BRADY18, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'wenckebach',
    group: 'av',
    title: 'Blocco AV di II grado, Mobitz I (Wenckebach)',
    summary:
      'Il PR si allunga di battito in battito finché un’onda P non è condotta; dopo la pausa il ciclo ricomincia.',
    topicId: 'cv.ep.av_block',
    site: 'av_node',
    rhythm: { type: 'wenckebach', rate: 80, ratio: 4 },
    params: [
      rate('Frequenza atriale', 60, 100, 80, [65, 95]),
      {
        kind: 'choice',
        id: 'ratio',
        label: 'Gruppi (onde P : QRS)',
        options: [
          { value: '3', label: '3:2' },
          { value: '4', label: '4:3' },
          { value: '5', label: '5:4' },
        ],
        default: '4',
        reading: ['3', '4', '5'],
      },
    ],
    mechanism:
      'Il nodo atrioventricolare conduce sempre più lentamente gli impulsi che gli arrivano ravvicinati, finché uno lo trova ancora refrattario e si ferma. Durante la pausa il nodo recupera e il PR torna corto. Il blocco è di solito nel nodo.',
    criteria: [
      { text: 'Allungamento progressivo del PR prima di un’onda P non condotta.', sources: [BRADY18] },
      { text: 'Dopo la P bloccata il PR torna più corto.', sources: [BRADY18] },
    ],
    tips: [
      'L’allungamento del PR è massimo tra il primo e il secondo battito: per questo gli R–R si accorciano prima della pausa.',
      'La pausa dura meno di due intervalli P–P.',
      'Il gruppo si indica con il rapporto P:QRS: 4:3 vuol dire quattro onde P e tre QRS.',
    ],
    reading: {
      p: ['p_more'],
      pr: ['pr_lengthening'],
      qrs: ['narrow'],
      st: ['normal'],
      partial: { pr: ['pr_dropped'], diagnosis: ['mobitz2', 'avb2to1'] },
      notes: {
        rhythm: 'I QRS arrivano a gruppi separati da pause, e dentro il gruppo gli R–R si accorciano.',
        p: 'Le onde P marciano regolari; ogni tanto una non è seguita da un QRS.',
        pr: 'Il PR si allunga di battito in battito finché una P resta senza QRS; dopo la pausa riparte corto.',
        qrs: 'Stretto: i battiti condotti raggiungono i ventricoli lungo le vie normali.',
        st: 'Nessuna alterazione del tratto ST.',
      },
    },
    sources: [BRADY18, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'mobitz2',
    group: 'av',
    title: 'Blocco AV di II grado, Mobitz II',
    summary:
      'PR sempre uguale e, senza preavviso, un’onda P non condotta: il blocco è di solito sotto il nodo e può progredire.',
    topicId: 'cv.ep.av_block',
    site: 'infranodal',
    rhythm: { type: 'mobitz2', rate: 80, ratio: 4 },
    params: [
      rate('Frequenza atriale', 60, 100, 80, [65, 95]),
      {
        kind: 'choice',
        id: 'ratio',
        label: 'Gruppi (onde P : QRS)',
        options: [
          { value: '3', label: '3:2' },
          { value: '4', label: '4:3' },
        ],
        default: '4',
        reading: ['3', '4'],
      },
    ],
    mechanism:
      'Il blocco è più spesso nel fascio di His o nelle branche, un tessuto che conduce o non conduce: il PR dei battiti condotti non cambia, poi un impulso si ferma all’improvviso.',
    criteria: [
      { text: 'PR costante prima e dopo l’onda P non condotta.', sources: [BRADY18] },
      { text: 'Il blocco 2:1 non si può classificare come Mobitz I o II e si considera a parte.', sources: [BRADY18] },
    ],
    tips: [
      'Nella realtà il Mobitz II si accompagna spesso a un QRS largo, perché la malattia colpisce anche le branche: qui il QRS è stretto per isolare il comportamento del PR.',
      'Nel Mobitz II acquisito e non dovuto a cause reversibili, le linee guida ACC/AHA/HRS 2018 raccomandano il pacemaker definitivo anche senza sintomi.',
    ],
    reading: {
      p: ['p_more'],
      pr: ['pr_dropped'],
      qrs: ['narrow'],
      st: ['normal'],
      partial: { pr: ['pr_lengthening'], diagnosis: ['wenckebach', 'avb2to1'] },
      notes: {
        rhythm: 'Gli R–R sono uguali tranne le pause dove una P non è condotta: ogni pausa vale due cicli.',
        p: 'Le onde P marciano regolari; ogni tanto una non è seguita da un QRS.',
        pr: 'Il PR dei battiti condotti è sempre lo stesso, prima e dopo la P bloccata.',
        qrs: 'Stretto: i battiti condotti raggiungono i ventricoli lungo le vie normali.',
        st: 'Nessuna alterazione del tratto ST.',
      },
    },
    sources: [BRADY18, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'avb2to1',
    group: 'av',
    title: 'Blocco AV 2:1',
    summary: 'Un’onda P condotta e una no, regolarmente: la frequenza ventricolare è la metà di quella atriale.',
    topicId: 'cv.ep.av_block',
    site: 'av_uncertain',
    rhythm: { type: 'avb2to1', rate: 80 },
    params: [rate('Frequenza atriale', 60, 110, 80, [66, 100])],
    mechanism:
      'Con una sola P condotta per gruppo non si può vedere se il PR si allungherebbe prima della P bloccata: il blocco può essere nel nodo, come nel Mobitz I, o più in basso, come nel Mobitz II.',
    criteria: [
      { text: 'Due onde P per ogni QRS, con PR costante nei battiti condotti.', sources: [BRADY18] },
      { text: 'Non si classifica come Mobitz I o II: è una categoria a sé.', sources: [BRADY18] },
    ],
    tips: [
      'La P bloccata può nascondersi nell’onda T: cerca una T più appuntita o un’onda in più a metà tra due QRS.',
      'La frequenza ventricolare è esattamente la metà di quella atriale: misura il P–P con il compasso.',
    ],
    reading: {
      p: ['p_more'],
      pr: ['pr_2to1'],
      qrs: ['narrow'],
      st: ['normal'],
      partial: { pr: ['pr_dropped'], diagnosis: ['mobitz2', 'wenckebach'] },
      notes: {
        p: 'Ci sono due onde P per ogni QRS: una prima del QRS, l’altra a metà del ciclo, vicina alla T.',
        pr: 'Il PR della P condotta è costante; l’altra P non è mai condotta.',
        qrs: 'Stretto: i battiti condotti raggiungono i ventricoli lungo le vie normali.',
        st: 'Nessuna alterazione del tratto ST.',
      },
    },
    sources: [BRADY18, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'avb3',
    group: 'av',
    title: 'Blocco AV di III grado (completo)',
    summary: 'Nessun impulso passa dagli atri ai ventricoli: le onde P e i QRS battono ciascuno al proprio ritmo.',
    topicId: 'cv.ep.av_block',
    site: 'av_complete',
    rhythm: { type: 'avb3', rate: 80, escape: 'ventricular', escapeRate: 35 },
    params: [
      rate('Frequenza atriale', 60, 100, 80, [65, 95]),
      {
        kind: 'choice',
        id: 'escape',
        label: 'Ritmo di scappamento',
        options: [
          { value: 'junctional', label: 'Giunzionale, 45 al minuto', set: { escapeRate: 45 } },
          { value: 'ventricular', label: 'Ventricolare, 35 al minuto', set: { escapeRate: 35 } },
        ],
        default: 'ventricular',
        reading: ['junctional', 'ventricular'],
      },
    ],
    mechanism:
      'La conduzione atrioventricolare è interrotta. I ventricoli sono comandati da un ritmo di scappamento: giunzionale, a QRS stretto, se il blocco è nel nodo; ventricolare, a QRS largo e più lento, se il blocco è più in basso.',
    criteria: [
      { text: 'Nessuna onda P è condotta: dissociazione atrioventricolare.', sources: [BRADY18] },
      { text: 'La frequenza atriale è più alta di quella ventricolare.', sources: [BRADY18] },
      {
        text: 'Scappamento giunzionale a 40–60 al minuto; ventricolare (fibre di Purkinje) a 15–40 al minuto.',
        sources: [G('cap. 10')],
      },
    ],
    tips: [
      'Gli intervalli P–P e R–R sono entrambi regolari, ma il PR cambia a ogni battito: segui le P con il compasso e le vedrai attraversare i QRS.',
      'Il blocco completo acquisito e non dovuto a cause reversibili è un’indicazione al pacemaker definitivo (ACC/AHA/HRS 2018).',
    ],
    reading: {
      p: ['p_independent', 'p_more'],
      pr: ['pr_variable'],
      qrs: ['wide_ventricular'],
      st: ['secondary'],
      notes: {
        p: 'Le onde P marciano regolari, più veloci dei QRS e senza alcun rapporto con loro.',
        pr: 'Il PR cambia a ogni battito: nessuna P è condotta.',
        qrs: 'Largo e bizzarro: lo scappamento nasce nei ventricoli.',
        st: 'ST e onde T opposti al QRS largo: alterazioni secondarie.',
      },
    },
    readingWhen: [
      {
        param: 'escape',
        value: 'junctional',
        reading: {
          qrs: ['narrow'],
          st: ['normal'],
          notes: {
            qrs: 'Stretto: lo scappamento nasce sopra la biforcazione del fascio di His.',
            st: 'Nessuna alterazione del tratto ST.',
          },
        },
      },
    ],
    sources: [BRADY18, G('cap. 10'), G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'rbbb',
    group: 'branches',
    title: 'Blocco di branca destra',
    summary:
      'Il ventricolo destro si attiva per ultimo, passando dal sinistro attraverso il miocardio: QRS largo con rSR′ in V1 e S larga in I e V6.',
    topicId: 'cv.ep.bundle_branch_block',
    site: 'right_bundle',
    rhythm: { type: 'sinus', rate: 72 },
    conduction: 'rbbb',
    params: [rate('Frequenza sinusale', 50, 110, 72, [60, 95])],
    mechanism:
      'Setto e ventricolo sinistro si attivano normalmente, quindi la prima parte del QRS non cambia. Il ventricolo destro si attiva in ritardo e lentamente: la sua attivazione, diretta in avanti e a destra, aggiunge la R′ in V1 e la S larga in I e V6.',
    criteria: [
      { text: 'QRS di almeno 120 ms nell’adulto.', sources: [IVCD] },
      { text: 'rsr′, rsR′ o rSR′ in V1 o V2.', sources: [IVCD] },
      { text: 'Onda S più lunga della R, o oltre 40 ms, in I e V6.', sources: [IVCD] },
      { text: 'Tempo al picco della R oltre 50 ms in V1, normale in V5 e V6.', sources: [IVCD] },
    ],
    tips: [
      'Le T negative in V1–V2 sono secondarie al blocco: opposte alla deflessione terminale del QRS.',
      'La prima parte del QRS è normale: per questo l’asse resta di solito nei limiti.',
    ],
    reading: {
      p: ['p_each'],
      pr: ['pr_normal'],
      qrs: ['rbbb'],
      st: ['secondary', 'normal'],
      partial: { qrs: ['wide_ventricular'] },
      notes: {
        p: 'Ogni QRS è preceduto da un’onda P sinusale.',
        pr: 'Il PR è costante e normale.',
        qrs: 'Largo, con rSR′ in V1 e S larga e impastata in I e V6.',
        st: 'In V1–V2 il tratto ST è appena sottoslivellato e la T negativa, opposti alla R′: alterazioni secondarie.',
      },
    },
    sources: [IVCD, G('cap. 12')],
    status: 'draft',
  },
  {
    id: 'lbbb',
    group: 'branches',
    title: 'Blocco di branca sinistra',
    summary:
      'Il ventricolo sinistro si attiva in ritardo, da destra e attraverso il miocardio: QRS largo, R larga senza q in I, V5 e V6, S profonda in V1.',
    topicId: 'cv.ep.bundle_branch_block',
    site: 'left_bundle',
    rhythm: { type: 'sinus', rate: 72 },
    conduction: 'lbbb',
    params: [rate('Frequenza sinusale', 50, 110, 72, [60, 95])],
    mechanism:
      'Il setto si attiva da destra verso sinistra, al contrario del normale: spariscono le piccole q settali nelle derivazioni laterali. Il ventricolo sinistro si attiva tardi e lentamente: R larga e con incisura in I, aVL, V5 e V6, S profonda in V1–V3.',
    criteria: [
      { text: 'QRS di almeno 120 ms nell’adulto.', sources: [IVCD] },
      { text: 'R larga, con incisura o impastata in I, aVL, V5 e V6.', sources: [IVCD] },
      { text: 'Assenza di onde q in I, V5 e V6.', sources: [IVCD] },
      { text: 'Tempo al picco della R oltre 60 ms in V5 e V6.', sources: [IVCD] },
      { text: 'Tratto ST e onda T di solito opposti al QRS.', sources: [IVCD] },
    ],
    tips: [
      'Le alterazioni del tratto ST sono secondarie al blocco: per riconoscere un’ischemia servono criteri dedicati, la clinica e il confronto con tracciati precedenti.',
      'In V1 il QRS è quasi tutto negativo: l’attivazione si allontana verso il ventricolo sinistro.',
    ],
    reading: {
      p: ['p_each'],
      pr: ['pr_normal'],
      qrs: ['lbbb'],
      st: ['secondary'],
      partial: { qrs: ['wide_ventricular'] },
      notes: {
        p: 'Ogni QRS è preceduto da un’onda P sinusale.',
        pr: 'Il PR è costante e normale.',
        qrs: 'Largo: R larga con incisura in I, aVL, V5 e V6, senza q settali; S profonda e larga in V1–V3.',
        st: 'ST e onde T opposti al QRS: sopraslivellati in V1–V3, sottoslivellati e negativi in I, aVL, V5 e V6. Sono alterazioni secondarie.',
      },
    },
    sources: [IVCD, G('cap. 12')],
    status: 'draft',
  },
  {
    id: 'pvc',
    group: 'ventricular',
    title: 'Extrasistoli ventricolari',
    summary:
      'Tra battiti sinusali normali compaiono complessi prematuri, larghi e diversi, senza onda P propria, seguiti da una pausa.',
    topicId: 'cv.ep.ventricular_arrhythmias',
    site: 'ventricle',
    rhythm: { type: 'sinus', rate: 80, pvcEvery: 3 },
    params: [
      rate('Frequenza sinusale', 60, 110, 80, [65, 95]),
      {
        kind: 'choice',
        id: 'pvcEvery',
        label: 'Frequenza delle extrasistoli',
        options: [
          { value: '2', label: 'Bigeminismo (1 ogni 2)' },
          { value: '3', label: 'Trigeminismo (1 ogni 3)' },
          { value: '5', label: 'Una ogni 5 battiti' },
        ],
        default: '3',
        reading: ['2', '3', '5'],
      },
    ],
    mechanism:
      'Un focolaio ventricolare scarica prima del successivo impulso sinusale. L’attivazione procede da cellula a cellula invece che lungo le fibre di Purkinje, quindi il QRS è largo e la T opposta. Il nodo del seno non viene azzerato: la P che cade durante l’extrasistole non è condotta e il battito sinusale successivo arriva puntuale, dopo una pausa compensatoria completa.',
    criteria: [
      {
        text: 'QRS prematuro, largo e di forma diversa da quella dei battiti sinusali, non preceduto da un’onda P propria.',
        sources: [VA17, G('cap. 13')],
      },
      {
        text: 'Pausa compensatoria completa: l’intervallo che contiene l’extrasistole vale due cicli sinusali.',
        sources: [G('cap. 13')],
      },
    ],
    tips: [
      'Bigeminismo: un’extrasistole dopo ogni battito sinusale; trigeminismo: dopo ogni due.',
      'Il ritmo è irregolare ma con uno schema che si ripete: non va confuso con la fibrillazione atriale.',
    ],
    reading: {
      p: ['p_premature'],
      pr: ['pr_normal'],
      qrs: ['narrow_premature_wide'],
      st: ['normal', 'secondary'],
      partial: { p: ['p_each'], qrs: ['narrow', 'wide_ventricular'] },
      notes: {
        rhythm: 'Un complesso prematuro torna ogni pochi battiti, seguito da una pausa.',
        p: 'I battiti normali hanno la loro P; i complessi prematuri no: la P sinusale cade nascosta dentro di loro.',
        pr: 'Nei battiti sinusali il PR è costante e normale.',
        qrs: 'Stretto nei battiti sinusali; i complessi prematuri sono larghi e di forma diversa.',
        st: 'Nei battiti sinusali il tratto ST è normale; nelle extrasistoli la T è opposta al QRS, come atteso.',
      },
    },
    sources: [VA17, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'vt',
    group: 'ventricular',
    title: 'Tachicardia ventricolare monomorfa',
    summary:
      'Una serie rapida di complessi larghi e tutti uguali, nati nel ventricolo; il nodo del seno continua per conto suo.',
    topicId: 'cv.ep.ventricular_arrhythmias',
    site: 'ventricle',
    rhythm: { type: 'vt', rate: 170 },
    params: [rate('Frequenza ventricolare', 120, 220, 170, [140, 200])],
    mechanism:
      'Un circuito di rientro o un focolaio nel ventricolo comanda il cuore a frequenza alta. L’attivazione non usa le vie di conduzione: QRS largo, asse spesso insolito, T opposta al QRS. Gli atri, comandati dal nodo del seno, battono più lentamente e indipendenti dai ventricoli.',
    criteria: [
      {
        text: 'Tre o più complessi consecutivi di origine ventricolare a frequenza superiore a 100 al minuto; sostenuta se dura oltre 30 secondi o va interrotta prima per compromissione emodinamica.',
        sources: [VA17],
      },
      {
        text: 'A favore dell’origine ventricolare: dissociazione atrioventricolare, QRS oltre 140 ms, R monofasica in aVR, concordanza dei QRS nelle precordiali, assenza di complessi RS in tutte le precordiali.',
        sources: [VA17],
      },
    ],
    tips: [
      'Nell’adulto con cardiopatia strutturale la maggior parte delle tachicardie a QRS largo è ventricolare: la buona tolleranza non la esclude.',
      'Cerca le onde P che marciano indipendenti dai QRS: sono il segno più specifico, ma spesso si nascondono nei complessi.',
    ],
    reading: {
      p: ['p_independent'],
      pr: ['pr_variable'],
      qrs: ['wide_ventricular'],
      st: ['secondary'],
      partial: { p: ['p_none'], pr: ['pr_none'] },
      notes: {
        p: 'Le onde P, dove si vedono, marciano più lente e indipendenti dai QRS: dissociazione atrioventricolare.',
        pr: 'Non c’è un PR costante: le P non hanno rapporto con i QRS.',
        qrs: 'Complessi larghi e tutti uguali, con R monofasica in aVR.',
        st: 'ST e onde T opposti al QRS: alterazioni secondarie.',
      },
    },
    sources: [VA17, G('cap. 13')],
    status: 'draft',
  },
  {
    id: 'stemi_anterior',
    group: 'ischaemia',
    title: 'Infarto anteriore con sopraslivellamento ST',
    summary:
      'Sopraslivellamento del tratto ST in V1–V4, I e aVL con sottoslivellamento speculare in III e aVF: il quadro di un’occlusione acuta della discendente anteriore.',
    topicId: 'cv.path.stemi',
    site: 'myocardium',
    rhythm: { type: 'sinus', rate: 85 },
    profile: 'stemi_anterior',
    params: [rate('Frequenza sinusale', 60, 110, 85, [65, 100])],
    mechanism:
      'La corrente di lesione del miocardio ischemico sposta il tratto ST verso le derivazioni che guardano la zona colpita; le derivazioni opposte ne mostrano l’immagine speculare. Le onde T alte e larghe («iperacute») sono tra i segni più precoci.',
    criteria: [
      {
        text: 'Sopraslivellamento ST di nuova insorgenza al punto J in almeno due derivazioni contigue.',
        sources: [UDMI],
      },
      {
        text: 'Soglie: almeno 1 mm in tutte le derivazioni tranne V2–V3; in V2–V3 almeno 2 mm negli uomini dai 40 anni, 2,5 mm negli uomini sotto i 40 anni, 1,5 mm nelle donne.',
        sources: [UDMI],
      },
    ],
    tips: [
      'Il sottoslivellamento speculare nelle derivazioni opposte rafforza l’ipotesi ischemica rispetto ad altre cause di sopraslivellamento.',
      'Il ritmo resta sinusale: tutta la diagnosi è nel tratto ST, che va guardato in ogni derivazione.',
    ],
    reading: {
      p: ['p_each'],
      pr: ['pr_normal'],
      qrs: ['narrow'],
      st: ['elevation'],
      notes: {
        p: 'Ogni QRS è preceduto da un’onda P sinusale.',
        pr: 'Il PR è costante e normale.',
        qrs: 'Stretto; l’onda R in V2–V3 è un po’ ridotta.',
        st: 'Sopraslivellamento del tratto ST in V1–V4, I e aVL, con onde T alte e larghe; sottoslivellamento speculare in III e aVF.',
      },
    },
    sources: [UDMI, G('cap. 12')],
    status: 'draft',
  },
  {
    id: 'lvh_strain',
    group: 'ischaemia',
    title: 'Ipertrofia ventricolare sinistra con sovraccarico',
    summary:
      'Voltaggi del QRS molto aumentati, con sottoslivellamento del tratto ST e T negative asimmetriche nelle derivazioni laterali.',
    topicId: 'cv.path.hypertension',
    site: 'myocardium',
    rhythm: { type: 'sinus', rate: 75 },
    profile: 'lvh_strain',
    params: [rate('Frequenza sinusale', 60, 100, 75, [62, 95])],
    mechanism:
      'Più massa ventricolare sinistra vuol dire vettori di depolarizzazione più grandi: R alte nelle derivazioni che guardano il ventricolo sinistro, S profonde in quelle opposte. La ripolarizzazione alterata del ventricolo ispessito dà il quadro di sovraccarico («strain»).',
    criteria: [
      { text: 'Sokolow-Lyon: S in V1 + R in V5 oltre 35 mm.', sources: [HTN18] },
      { text: 'Cornell: R in aVL + S in V3 oltre 28 mm negli uomini, oltre 20 mm nelle donne.', sources: [HTN18] },
      {
        text: 'Altri criteri: R in aVL di almeno 11 mm; prodotto di Cornell (voltaggio per durata del QRS) oltre 2440 mm·ms.',
        sources: [HTN18],
      },
      { text: 'L’ECG è poco sensibile per l’ipertrofia: un tracciato senza criteri non la esclude.', sources: [HTN18] },
    ],
    tips: [
      'Misura i voltaggi con la taratura standard: 10 mm per 1 mV.',
      'Il lieve sopraslivellamento in V1–V2 accanto a onde S profonde è atteso nell’ipertrofia e non va letto come infarto.',
    ],
    reading: {
      p: ['p_each'],
      pr: ['pr_normal'],
      qrs: ['narrow_high_voltage'],
      st: ['depression_strain'],
      partial: { qrs: ['narrow'], st: ['secondary'] },
      notes: {
        p: 'Ogni QRS è preceduto da un’onda P sinusale.',
        pr: 'Il PR è costante e normale.',
        qrs: 'Stretto ma con voltaggi molto alti: S profonde in V1–V2, R alte in I, aVL, V5 e V6.',
        st: 'Sottoslivellamento del tratto ST con T negative asimmetriche in I, aVL, V5 e V6; lieve sopraslivellamento in V1–V2 accanto alle S profonde.',
      },
    },
    sources: [HTN18, G('cap. 12')],
    status: 'draft',
  },
];

export const ECG_PATTERN_BY_ID = new Map(ECG_PATTERNS.map((p) => [p.id, p]));

/* ───────────── From parameters to a tracing ───────────── */

export function defaultValues(p: EcgPattern): ParamValues {
  return Object.fromEntries(p.params.map((x) => [x.id, x.default]));
}

/** Parameter values from any input (a query string, a request body), clamped to the pattern's ranges. */
export function normalizeValues(p: EcgPattern, raw?: Record<string, unknown> | null): ParamValues {
  const out: ParamValues = {};
  for (const param of p.params) {
    const v = raw?.[param.id];
    if (param.kind === 'range') {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
      if (!Number.isFinite(n)) out[param.id] = param.default;
      else {
        const snapped = param.min + Math.round((n - param.min) / param.step) * param.step;
        out[param.id] = Math.min(param.max, Math.max(param.min, snapped));
      }
    } else {
      const s = typeof v === 'number' ? String(v) : v;
      out[param.id] = typeof s === 'string' && param.options.some((o) => o.value === s) ? s : param.default;
    }
  }
  return out;
}

/** The generator's input for a pattern at these values. */
export function specFor(p: EcgPattern, values: ParamValues, opts: { seconds?: number; seed?: number } = {}): EcgSpec {
  const v = normalizeValues(p, values);
  const rhythm: Record<string, unknown> = { ...p.rhythm };
  for (const param of p.params) {
    const value = v[param.id]!;
    if (param.kind === 'range') rhythm[param.id] = param.id === 'pr' ? Number(value) / 1000 : Number(value);
    else {
      const option = param.options.find((o) => o.value === value)!;
      rhythm[param.id] = /^\d+$/.test(option.value) ? Number(option.value) : option.value;
      Object.assign(rhythm, option.set ?? {});
    }
  }
  return {
    rhythm: rhythm as RhythmSpec,
    conduction: p.conduction,
    profile: p.profile,
    seconds: opts.seconds ?? LAB_SECONDS,
    seed: opts.seed ?? 1,
    startAt: 0.3,
  };
}

export function patternFacts(p: EcgPattern, values: ParamValues, seed = 1): EcgFacts {
  return ecgFacts(specFor(p, values, { seed }));
}

/** The reading key at these parameter values. */
export function readingKeyFor(p: EcgPattern, values: ParamValues): ReadingKey {
  const v = normalizeValues(p, values);
  let key: ReadingKey = { ...p.reading, notes: { ...p.reading.notes } };
  for (const w of p.readingWhen ?? []) {
    if (v[w.param] !== w.value) continue;
    key = { ...key, ...w.reading, notes: { ...key.notes, ...w.reading.notes } };
  }
  return key;
}

/* ───────────── Grading a reading ───────────── */

export function axisCategory(deg: number): AxisAnswer {
  if (deg >= -30 && deg <= 90) return 'normal';
  if (deg < -30 && deg >= -90) return 'left';
  if (deg > 90) return 'right';
  return 'extreme';
}

/** Category borders, to forgive a reader who lands next door when the axis sits on a border. */
const AXIS_BORDERS: { at: number; between: [AxisAnswer, AxisAnswer] }[] = [
  { at: -30, between: ['normal', 'left'] },
  { at: 90, between: ['normal', 'right'] },
  { at: -90, between: ['left', 'extreme'] },
  { at: 180, between: ['right', 'extreme'] },
];

function axisNeighbours(deg: number): AxisAnswer[] {
  const near: AxisAnswer[] = [];
  for (const b of AXIS_BORDERS) {
    const d = Math.abs(((deg - b.at + 540) % 360) - 180);
    if (d <= 15) near.push(...b.between);
  }
  return near.filter((a) => a !== axisCategory(deg));
}

export type Outcome = 'correct' | 'partial' | 'wrong' | 'skipped';

export interface StepResult {
  step: StepId;
  outcome: Outcome;
  answer: string | number | null;
  /** The best answer, in words. */
  expected: string;
  explanation: string;
}

export interface ReadingResult {
  patternId: string;
  steps: StepResult[];
  /** A correct step is worth 1, a partial one ½. */
  score: number;
  max: number;
  facts: EcgFacts;
}

export type ReadingAnswers = Partial<Record<StepId, string | number | null>>;

const optionLabel = (step: StepId, value: string) =>
  STEP_BY_ID.get(step)?.options?.find((o) => o.value === value)?.label ?? value;

const POINTS: Record<Outcome, number> = { correct: 1, partial: 0.5, wrong: 0, skipped: 0 };

const REGULARITY_TEXT: Record<Regularity, string> = {
  regular: 'Gli intervalli R–R sono uguali per tutta la striscia.',
  regularly_irregular: 'Gli intervalli R–R cambiano, ma secondo uno schema che si ripete.',
  irregularly_irregular: 'Gli intervalli R–R cambiano senza alcuno schema.',
};

function rateExplanation(f: EcgFacts): string {
  const how =
    f.regularity === 'regular'
      ? `Circa ${f.ventricularRate} al minuto: con un ritmo regolare basta dividere 300 per i quadrati grandi tra due R.`
      : `Circa ${f.ventricularRate} al minuto in media: con un ritmo irregolare conta i QRS nei 10 secondi e moltiplica per 6.`;
  if (f.atrialRate === null || Math.abs(f.atrialRate - f.ventricularRate) <= 3) return how;
  const waves = f.atrial === 'flutter' ? 'Le onde F' : 'Le onde P';
  return `${how} ${waves} sono a ${f.atrialRate} al minuto: per i ventricoli conta la frequenza dei QRS.`;
}

function axisExplanation(f: EcgFacts, profile: string | undefined): string {
  const { I, aVF } = frontalQrsAreas(f.morphology, profile);
  const sign = (x: number) => (x >= 0 ? 'prevalentemente positivo' : 'prevalentemente negativo');
  const quadrant =
    I >= 0 && aVF >= 0
      ? 'tra 0° e +90°'
      : I >= 0
        ? 'tra 0° e −90°: per separare normale e deviato a sinistra guarda II, positivo fino a −30°'
        : aVF >= 0
          ? 'tra +90° e +180°'
          : 'tra −90° e ±180°';
  return `In I il QRS è ${sign(I)}, in aVF ${sign(aVF)}: l’asse cade ${quadrant}. Sul tracciato misura circa ${f.axis}°.`;
}

function choice(
  step: StepId,
  answer: unknown,
  accepted: string[],
  partial: string[] = [],
  explanation: string,
): StepResult {
  const a = typeof answer === 'string' && answer ? answer : null;
  const outcome: Outcome =
    a === null ? 'skipped' : accepted.includes(a) ? 'correct' : partial.includes(a) ? 'partial' : 'wrong';
  return { step, outcome, answer: a, expected: optionLabel(step, accepted[0]!), explanation };
}

/**
 * Grades a guided reading of a pattern at these parameter values and seed.
 * Unknown pattern: null. Missing answers count as skipped.
 */
export function gradeReading(
  patternId: string,
  rawValues: Record<string, unknown> | null | undefined,
  seed: number,
  answers: ReadingAnswers,
): ReadingResult | null {
  const p = ECG_PATTERN_BY_ID.get(patternId);
  if (!p) return null;
  const values = normalizeValues(p, rawValues);
  const f = patternFacts(p, values, seed);
  const key = readingKeyFor(p, values);
  const steps: StepResult[] = [];

  const rateAnswer = typeof answers.rate === 'number' ? answers.rate : Number(answers.rate);
  const hasRate =
    answers.rate !== null && answers.rate !== undefined && answers.rate !== '' && Number.isFinite(rateAnswer);
  const off = hasRate ? Math.abs(rateAnswer - f.ventricularRate) : Infinity;
  steps.push({
    step: 'rate',
    outcome: !hasRate
      ? 'skipped'
      : off <= Math.max(5, Math.round(0.1 * f.ventricularRate))
        ? 'correct'
        : off <= Math.max(10, Math.round(0.2 * f.ventricularRate))
          ? 'partial'
          : 'wrong',
    answer: hasRate ? Math.round(rateAnswer) : null,
    expected: `${f.ventricularRate} al minuto`,
    explanation: rateExplanation(f),
  });

  const irregular: Regularity[] = ['regularly_irregular', 'irregularly_irregular'];
  steps.push(
    choice(
      'rhythm',
      answers.rhythm,
      [f.regularity],
      irregular.includes(f.regularity) ? irregular.filter((x) => x !== f.regularity) : [],
      [REGULARITY_TEXT[f.regularity], key.notes.rhythm].filter(Boolean).join(' '),
    ),
  );
  steps.push(choice('p', answers.p, key.p, key.partial?.p, key.notes.p));
  const prs = f.pr.length > 1 ? ` PR sulla striscia: ${f.pr.join(' → ')} ms.` : f.pr.length ? ` PR ${f.pr[0]} ms.` : '';
  steps.push(choice('pr', answers.pr, key.pr, key.partial?.pr, `${key.notes.pr}${prs}`));
  steps.push(choice('qrs', answers.qrs, key.qrs, key.partial?.qrs, `QRS di ${f.qrs} ms. ${key.notes.qrs}`));
  steps.push(
    choice('axis', answers.axis, [axisCategory(f.axis)], axisNeighbours(f.axis), axisExplanation(f, p.profile)),
  );
  steps.push(choice('st', answers.st, key.st, key.partial?.st, key.notes.st));

  const d = typeof answers.diagnosis === 'string' && answers.diagnosis ? answers.diagnosis : null;
  steps.push({
    step: 'diagnosis',
    outcome:
      d === null ? 'skipped' : d === p.id ? 'correct' : key.partial?.diagnosis?.includes(d) ? 'partial' : 'wrong',
    answer: d,
    expected: p.title,
    explanation: p.summary,
  });

  return {
    patternId: p.id,
    steps,
    score: steps.reduce((s, x) => s + POINTS[x.outcome], 0),
    max: steps.length,
    facts: f,
  };
}

export interface ReadingCase {
  patternId: string;
  values: ParamValues;
  seed: number;
}

/** A tracing to read, drawn from the seed: the same seed always gives the same case. */
export function readingCase(seed: number, groups?: readonly EcgLabGroup[]): ReadingCase {
  const pool = groups?.length ? ECG_PATTERNS.filter((p) => groups.includes(p.group)) : ECG_PATTERNS;
  const list = pool.length ? pool : ECG_PATTERNS;
  const rnd = seededRandom(seed ^ 0x5bd1e995);
  const p = list[Math.floor(rnd() * list.length)]!;
  const values: ParamValues = {};
  for (const param of p.params) {
    if (param.kind === 'range') {
      const [lo, hi] = param.reading;
      values[param.id] = lo + Math.round((rnd() * (hi - lo)) / param.step) * param.step;
    } else values[param.id] = param.reading[Math.floor(rnd() * param.reading.length)]!;
  }
  return { patternId: p.id, values, seed };
}
