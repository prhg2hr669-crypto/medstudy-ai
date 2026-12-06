import { ANATOMY_STRUCTURES } from './anatomy';
import { normalizeText } from './text';
import { TOPICS } from './topics';

/**
 * Extra Italian and English terms that identify a topic in free text
 * (lecture notes, slides, questions). Titles and anatomy names are added
 * automatically; this list holds abbreviations and common synonyms that a
 * student's material uses instead. Used for topic tagging of documents and
 * for retrieval, never shown as content.
 */
export const TOPIC_SYNONYMS: Record<string, string[]> = {
  'cv.heart.pericardium': ['sacco pericardico', 'pericardio fibroso', 'pericardio sieroso'],
  'cv.heart.mitral_valve': ['valvola bicuspide', 'mitrale', 'lembi mitralici'],
  'cv.heart.tricuspid_valve': ['tricuspide'],
  'cv.heart.aortic_valve': ['valvola semilunare aortica', 'semilunari aortiche'],
  'cv.heart.pulmonary_valve': ['valvola semilunare polmonare'],
  'cv.heart.papillary_muscles': ['muscolo papillare', 'papillari'],
  'cv.heart.chordae_tendineae': ['corda tendinea'],
  'cv.heart.fibrous_skeleton': ['anelli fibrosi', 'trigoni fibrosi'],
  'cv.heart.myocardium': ['miocardio di lavoro', 'tessuto muscolare cardiaco'],
  'cv.vessels.aorta': ['arco aortico', 'aorta ascendente', 'aorta toracica'],
  'cv.vessels.svc': ['cava superiore'],
  'cv.vessels.ivc': ['cava inferiore'],
  'cv.coronary': ['coronarie', 'arterie coronarie', 'circolo coronarico'],
  'cv.coronary.lca': ['tronco comune', 'coronaria sinistra', 'left main'],
  'cv.coronary.lad': ['discendente anteriore', 'interventricolare anteriore', 'iva', 'lad'],
  'cv.coronary.lcx': ['circonflessa', 'lcx'],
  'cv.coronary.rca': ['coronaria destra', 'rca'],
  'cv.coronary.pda': ['discendente posteriore', 'interventricolare posteriore', 'ivp', 'pda'],
  'cv.coronary.veins': ['seno coronarico', 'grande vena cardiaca'],
  'cv.conduction': ['tessuto di conduzione', 'sistema di conduzione'],
  'cv.conduction.sa_node': ['nodo del seno', 'nodo seno-atriale', 'nodo sa', 'nodo di keith-flack'],
  'cv.conduction.av_node': ['nodo av', 'nodo atrio-ventricolare', 'nodo di aschoff-tawara'],
  'cv.conduction.his_bundle': ['fascio atrioventricolare', 'fascio di his'],
  'cv.conduction.bundle_branches': ['branca destra', 'branca sinistra', 'emiblocco', 'blocco di branca'],
  'cv.conduction.purkinje': ['rete di purkinje', 'fibre del purkinje'],
  'cv.histo.cardiomyocyte': ['cardiomiociti', 'cellula muscolare cardiaca', 'miocita cardiaco'],
  'cv.histo.intercalated_discs': ['disco intercalare', 'gap junction', 'giunzioni comunicanti', 'desmosomi'],
  'cv.cell.excitation_contraction': [
    'calcio-indotto',
    'rilascio di calcio',
    'recettori rianodinici',
    'serca',
    'troponina c',
  ],
  'cv.physio.cardiac_cycle': [
    'sistole',
    'diastole',
    'contrazione isovolumetrica',
    'rilasciamento isovolumetrico',
    'fase di eiezione',
  ],
  'cv.physio.wiggers': ['wiggers'],
  'cv.physio.pv_loop': [
    'ciclo pressione-volume',
    'curva pressione-volume',
    'pv loop',
    'loop pv',
    'elastanza telesistolica',
  ],
  'cv.physio.heart_sounds': [
    'primo tono',
    'secondo tono',
    'terzo tono',
    'quarto tono',
    's1',
    's2',
    's3',
    's4',
    'soffio',
    'soffi',
  ],
  'cv.physio.stroke_volume': [
    'gittata sistolica',
    'frazione di eiezione',
    'volume telediastolico',
    'volume telesistolico',
    'fe',
  ],
  'cv.physio.cardiac_output': ['portata cardiaca', 'indice cardiaco'],
  'cv.physio.preload': ['volume telediastolico', 'ritorno venoso'],
  'cv.physio.afterload': ['resistenze periferiche', 'resistenze vascolari sistemiche', 'impedenza aortica'],
  'cv.physio.contractility': ['inotropismo', 'inotropo', 'stato inotropo'],
  'cv.physio.frank_starling': ['frank-starling', 'meccanismo di frank-starling', 'legge del cuore'],
  'cv.physio.blood_pressure': [
    'pressione sistolica',
    'pressione diastolica',
    'pressione differenziale',
    'pressione media',
  ],
  'cv.physio.windkessel': ['windkessel', 'compliance aortica', 'compliance arteriosa'],
  'cv.physio.coronary_flow': ['riserva coronarica', 'perfusione coronarica'],
  'cv.physio.baroreflex': ['barocettori', 'riflesso barocettivo', 'seno carotideo'],
  'cv.physio.raas': ['raas', 'renina', 'angiotensina ii', 'aldosterone'],
  'cv.ep.ventricular_ap': ['potenziale d’azione cardiaco', 'fase 0', 'plateau', 'canali del calcio di tipo l'],
  'cv.ep.pacemaker_ap': ['corrente funny', 'corrente if', 'depolarizzazione diastolica spontanea', 'automatismo'],
  'cv.ep.ecg_basics': [
    'onda p',
    'complesso qrs',
    'onda t',
    'intervallo pr',
    'intervallo qt',
    'segmento st',
    'elettrocardiogramma',
  ],
  'cv.ep.ecg_leads': [
    'derivazioni periferiche',
    'derivazioni precordiali',
    'triangolo di einthoven',
    'avr',
    'avl',
    'avf',
  ],
  'cv.ep.normal_ecg': ['ecg a 12 derivazioni', 'ritmo sinusale', 'asse elettrico'],
  'cv.path.atherosclerosis': ['placca aterosclerotica', 'ateroma', 'placca'],
  'cv.path.acs': ['sca', 'sindromi coronariche acute', 'angina instabile', 'nstemi'],
  'cv.path.myocardial_infarction': ['infarto', 'ima', 'infarto acuto del miocardio', 'necrosi miocardica'],
  'cv.path.stemi': ['sopraslivellamento del tratto st', 'sopraslivellamento st', 'stemi'],
  'cv.path.aortic_stenosis': ['stenosi valvolare aortica'],
  'cv.path.mitral_regurgitation': ['rigurgito mitralico', 'insufficienza mitrale'],
  'cv.path.aortic_regurgitation': ['rigurgito aortico'],
  'cv.path.heart_failure': ['insufficienza cardiaca', 'scompenso', 'hfref', 'hfpef'],
  'cv.path.pulmonary_oedema': [
    'edema polmonare',
    'edema polmonare acuto',
    'edema alveolare',
    'asma cardiaco',
    'pulmonary edema',
  ],
  'cv.path.shock': ['shock cardiogeno', 'shock ipovolemico', 'shock settico'],
  'cv.path.aortic_dissection': ['dissecazione aortica', 'stanford a', 'stanford b'],
  'cv.path.pulmonary_embolism': ['tromboembolia polmonare', 'tep', 'embolia'],
  'cv.path.pericarditis': ['pericardite'],
  'cv.path.hypertension': ['ipertensione', 'ipertensione essenziale'],
  'cv.pharm.antiplatelets': [
    'aspirina',
    'acido acetilsalicilico',
    'clopidogrel',
    'ticagrelor',
    'prasugrel',
    'antiaggregante',
  ],
  'cv.pharm.anticoagulants': ['eparina', 'eparina non frazionata', 'enoxaparina', 'fondaparinux', 'bivalirudina'],
  'cv.pharm.nitrates': ['nitroglicerina', 'nitroderivati', 'isosorbide'],
  'cv.pharm.diuretics': ['furosemide', 'torasemide', 'bumetanide', 'diuretico dell’ansa', 'diuretici dell’ansa'],
  'cv.pharm.beta_blockers': ['betabloccanti', 'beta bloccanti', 'metoprololo', 'bisoprololo', 'carvedilolo'],
  'cv.pharm.raas_inhibitors': ['ace-inibitori', 'ace inibitori', 'sartani', 'ramipril', 'enalapril', 'losartan'],
  'cv.pharm.statins': ['statina', 'atorvastatina', 'rosuvastatina', 'simvastatina'],
  'cv.clin.chest_pain': ['dolore toracico', 'dolore precordiale', 'angor'],
  'cv.clin.acute_dyspnoea': ['dispnea', 'affanno', 'fame d’aria', 'insufficienza respiratoria acuta'],
  'cv.clin.natriuretic_peptides': ['bnp', 'nt-probnp', 'nt probnp', 'peptide natriuretico'],
  'cv.clin.troponin': ['troponina', 'troponine', 'hs-ctn', 'troponina ad alta sensibilita'],
  'cv.clin.reperfusion': ['angioplastica primaria', 'pci primaria', 'fibrinolisi', 'trombolisi', 'riperfusione'],
  'cv.clin.auscultation': ['focolai di auscultazione', 'auscultazione'],
  'cv.clin.physical_exam': ['esame obiettivo', 'polso arterioso', 'turgore giugulare'],
};

export interface GlossaryTerm {
  /** Normalised term (see normalizeText). */
  term: string;
  topicId: string;
  /** Titles weigh more than synonyms; short abbreviations weigh least. */
  weight: number;
}

let cached: GlossaryTerm[] | null = null;

/** Every term that identifies a topic, longest first (so "valvola aortica" wins over "aortica"). */
export function glossaryTerms(): GlossaryTerm[] {
  if (cached) return cached;
  const byKey = new Map<string, GlossaryTerm>();
  const add = (raw: string, topicId: string, weight: number) => {
    const term = normalizeText(raw).replace(/[()]/g, '').trim();
    if (term.length < 2) return;
    const w = term.length <= 3 ? Math.min(weight, 0.6) : weight;
    const key = `${term}|${topicId}`;
    const prev = byKey.get(key);
    if (!prev || prev.weight < w) byKey.set(key, { term, topicId, weight: w });
  };
  for (const t of TOPICS) {
    if (t.kind === 'system' || t.kind === 'area') continue;
    add(t.titleIt, t.id, 1.5);
    add(t.titleEn, t.id, 1.2);
    // "Infarto miocardico con … (STEMI)" → also the part before ":" and inside brackets.
    const head = t.titleIt.split(':')[0]!;
    if (head !== t.titleIt) add(head, t.id, 1.2);
  }
  for (const s of ANATOMY_STRUCTURES) {
    add(s.names.it, s.topicId, 1.3);
    add(s.names.en, s.topicId, 1.1);
    if (s.names.la) add(s.names.la, s.topicId, 1);
  }
  for (const [topicId, terms] of Object.entries(TOPIC_SYNONYMS)) for (const term of terms) add(term, topicId, 1);
  cached = [...byKey.values()].sort((a, b) => b.term.length - a.term.length);
  return cached;
}
