import type { CardioParams, CardioParamsPatch } from './params';

/**
 * BioLab V1 experiments and pathology presets on the cardiovascular model.
 * Every experiment states what the student changes, what a textbook
 * predicts, and what the model leaves out. Content status: draft for
 * physician review (see HEARTLAB_SPEC.md).
 */

export interface ExperimentControl {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  /** Read the current value from parameters. */
  get: (p: CardioParams) => number;
  /** Build the patch that sets the value. */
  set: (value: number, p: CardioParams) => CardioParamsPatch;
}

export interface PredictionOption {
  id: string;
  label: string;
}

export interface Experiment {
  id: string;
  topicId: string;
  title: string;
  question: string;
  control: ExperimentControl;
  /** Value the experiment suggests moving to. */
  suggested: number;
  prediction: { prompt: string; options: PredictionOption[]; correct: string };
  expected: string;
  limit: string;
  /** Metric keys that best show the effect. */
  watch: Array<'edv' | 'esv' | 'sv' | 'ef' | 'co' | 'aorticSystolic' | 'map' | 'lvSystolic' | 'lvedp'>;
}

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'frank_starling',
    topicId: 'cv.physio.frank_starling',
    title: 'Legge di Frank–Starling',
    question: 'Cosa succede alla gittata sistolica se aumenta il ritorno venoso?',
    control: {
      id: 'stressedVolume',
      label: 'Volume ematico "stressed" (precarico)',
      unit: 'mL',
      min: 600,
      max: 1600,
      step: 25,
      get: (p) => p.stressedVolume,
      set: (v) => ({ stressedVolume: v }),
    },
    suggested: 1400,
    prediction: {
      prompt: 'Aumentando il precarico, la gittata sistolica…',
      options: [
        { id: 'up', label: 'aumenta' },
        { id: 'same', label: 'resta uguale' },
        { id: 'down', label: 'diminuisce' },
      ],
      correct: 'up',
    },
    expected:
      'Il volume telediastolico aumenta e, a contrattilità invariata, aumenta la gittata sistolica: il loop pressione-volume si allarga verso destra.',
    limit:
      'Nessuna regolazione nervosa o ormonale: il modello mostra solo il meccanismo intrinseco del cuore. La relazione telesistolica è lineare.',
    watch: ['edv', 'sv', 'co', 'lvedp'],
  },
  {
    id: 'afterload',
    topicId: 'cv.physio.afterload',
    title: 'Postcarico',
    question: 'Come risponde il ventricolo sinistro a un aumento delle resistenze periferiche?',
    control: {
      id: 'rSys',
      label: 'Resistenze vascolari sistemiche',
      unit: 'mmHg·s/mL',
      min: 0.5,
      max: 2.5,
      step: 0.05,
      get: (p) => p.systemic.rSys,
      set: (v) => ({ systemic: { rSys: v } }),
    },
    suggested: 1.8,
    prediction: {
      prompt: 'Aumentando il postcarico, il volume telesistolico…',
      options: [
        { id: 'up', label: 'aumenta' },
        { id: 'same', label: 'resta uguale' },
        { id: 'down', label: 'diminuisce' },
      ],
      correct: 'up',
    },
    expected:
      'La pressione aortica e la pressione ventricolare sistolica salgono; il ventricolo si svuota meno (volume telesistolico più alto) e la gittata sistolica si riduce.',
    limit: 'Le resistenze sono un singolo valore costante; nessun baroriflesso nella V1.',
    watch: ['aorticSystolic', 'map', 'esv', 'sv'],
  },
  {
    id: 'contractility',
    topicId: 'cv.physio.contractility',
    title: 'Contrattilità (inotropismo)',
    question: 'Cosa cambia se il ventricolo diventa più "forte"?',
    control: {
      id: 'emax',
      label: 'Elastanza telesistolica Emax (VS)',
      unit: 'mmHg/mL',
      min: 0.8,
      max: 4.5,
      step: 0.1,
      get: (p) => p.lv.emax,
      set: (v) => ({ lv: { emax: v } }),
    },
    suggested: 3.8,
    prediction: {
      prompt: 'Aumentando Emax, la frazione di eiezione…',
      options: [
        { id: 'up', label: 'aumenta' },
        { id: 'same', label: 'resta uguale' },
        { id: 'down', label: 'diminuisce' },
      ],
      correct: 'up',
    },
    expected:
      'La retta telesistolica del loop P-V diventa più ripida: volume telesistolico più basso, gittata e frazione di eiezione più alte.',
    limit: "L'inotropismo è rappresentato solo da Emax: nessun modello cellulare del calcio.",
    watch: ['esv', 'sv', 'ef', 'lvSystolic'],
  },
  {
    id: 'heart_rate',
    topicId: 'cv.physio.cardiac_cycle',
    title: 'Frequenza cardiaca e diastole',
    question: 'Quale fase del ciclo si accorcia per prima quando la frequenza aumenta?',
    control: {
      id: 'hr',
      label: 'Frequenza cardiaca',
      unit: 'bpm',
      min: 50,
      max: 180,
      step: 1,
      get: (p) => p.hr,
      set: (v) => ({ hr: v }),
    },
    suggested: 150,
    prediction: {
      prompt: 'Con la frequenza a 150 bpm, la fase che si accorcia di più è…',
      options: [
        { id: 'diastasis', label: 'la diastasi' },
        { id: 'ejection', label: "l'eiezione" },
        { id: 'ivc', label: 'la contrazione isovolumetrica' },
      ],
      correct: 'diastasis',
    },
    expected:
      'La sistole si accorcia poco (scala con la radice dell’intervallo RR); la diastole si accorcia molto, la diastasi per prima. A frequenze molto alte il riempimento e il volume telediastolico si riducono.',
    limit: 'Nessun effetto simpatico su contrattilità o rilasciamento; nessun baroriflesso.',
    watch: ['edv', 'sv', 'co'],
  },
];

export interface PathologyPreset {
  id: string;
  topicId: string;
  title: string;
  description: string;
  patch: CardioParamsPatch;
  limit: string;
}

export const PATHOLOGIES: PathologyPreset[] = [
  {
    id: 'aortic_stenosis',
    topicId: 'cv.path.aortic_stenosis',
    title: 'Stenosi aortica',
    description:
      'Resistenza della valvola aortica aumentata di circa 11 volte: gradiente transvalvolare durante l’eiezione.',
    patch: { valves: { aortic: { r: 0.12 } } },
    limit:
      'Valvola modellata come semplice resistenza: nessuna turbolenza, nessuna ipertrofia (che richiede settimane).',
  },
  {
    id: 'mitral_regurgitation',
    topicId: 'cv.path.mitral_regurgitation',
    title: 'Insufficienza mitralica',
    description:
      'La mitrale non chiude: durante la sistole circa il 45% della gittata torna in atrio sinistro (rigurgito moderato-severo). Il ventricolo si svuota di più, ma la gittata anterograda cala.',
    patch: { valves: { mitral: { rBack: 0.5 } } },
    limit:
      'Rigurgito come conduttanza costante; nessun rimodellamento atriale o ventricolare. Le fasi a valvole chiuse qui non sono davvero isovolumetriche: il volume cambia attraverso la valvola che perde.',
  },
  {
    id: 'aortic_regurgitation',
    topicId: 'cv.path.aortic_regurgitation',
    title: 'Insufficienza aortica',
    description:
      'La valvola aortica non chiude: in diastole circa il 45% della gittata rientra nel ventricolo (rigurgito moderato-severo). La pressione differenziale aumenta e la diastolica scende.',
    patch: { valves: { aortic: { rBack: 0.6 } } },
    limit:
      'Rigurgito come conduttanza costante; nessuna dilatazione cronica. Il rilasciamento non è davvero isovolumetrico: il ventricolo si riempie anche dall’aorta.',
  },
  {
    id: 'mitral_stenosis',
    topicId: 'cv.path.mitral_stenosis',
    title: 'Stenosi mitralica',
    description:
      'Resistenza mitralica aumentata: l’atrio sinistro deve generare più pressione per riempire il ventricolo.',
    patch: { valves: { mitral: { r: 0.05 } } },
    limit: 'Valvola come resistenza; nessuna fibrillazione atriale.',
  },
  {
    id: 'systolic_failure',
    topicId: 'cv.path.heart_failure',
    title: 'Insufficienza sistolica',
    description: 'Contrattilità ridotta (Emax bassa): frazione di eiezione ridotta, volumi aumentati.',
    patch: { lv: { emax: 1.0 } },
    limit: 'Nessuna compensazione neuro-ormonale (RAAS, simpatico) né rimodellamento.',
  },
  {
    id: 'diastolic_dysfunction',
    topicId: 'cv.path.heart_failure',
    title: 'Disfunzione diastolica',
    description: 'Ventricolo rigido (Emin alta): per lo stesso riempimento servono pressioni più alte.',
    patch: { lv: { emin: 0.2 } },
    limit: 'Rilasciamento attivo non modellato separatamente dalla rigidità passiva.',
  },
  {
    id: 'hemorrhage',
    topicId: 'cv.path.shock',
    title: 'Emorragia (riduzione della volemia)',
    description: 'Volume "stressed" ridotto di 400 mL: precarico e gittata scendono.',
    patch: { stressedVolume: 600 },
    limit: 'Nessuna risposta compensatoria (tachicardia riflessa, vasocostrizione).',
  },
];
