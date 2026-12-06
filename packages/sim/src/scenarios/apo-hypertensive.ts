import { Scenario, type ScenarioInput } from '../schema';

const HF21 = (locator: string) => ({ sourceId: 'src.esc_hf_2021', locator });
const HF26 = { sourceId: 'src.esc_hf_2026' };
const HTN18 = { sourceId: 'src.esc_esh_htn_2018', locator: 'emergenze ipertensive: edema polmonare acuto' };
const GUYTON = (locator: string) => ({ sourceId: 'src.guyton14', locator });
const KATZ = (locator: string) => ({ sourceId: 'src.katzung15', locator });
const BATES = { sourceId: 'src.bates13' };

/** The 0D model state at arrival: stiff hypertrophic ventricle, stiff arteries, high resistance, blood shifted centrally. */
const CRISIS = {
  hr: 118,
  lv: { emin: 0.35, emax: 4 },
  systemic: { rSys: 1.5, cArt: 0.45, cAo: 0.08 },
  stressedVolume: 1450,
};

/**
 * "Dispnea notturna in pronto soccorso": acute pulmonary oedema from
 * hypertensive acute heart failure (HEARTLAB_SPEC, "Clinical simulation").
 * Educational scenario, not clinical guidance. Status: draft for review by a
 * physician. The acute-treatment recommendations come from the 2021 ESC
 * heart failure guidelines (superseded by the 2026 edition: the reviewer
 * checks each one) and the 2018 ESC/ESH hypertension guidelines. The patient
 * is fictional.
 */
const DATA: ScenarioInput = {
  id: 'ed.dyspnoea.acute_pulmonary_oedema',
  version: '0.1.0',
  title: 'Dispnea notturna in pronto soccorso',
  subtitle: 'Donna di 76 anni che si è svegliata senza respiro',
  setting:
    'Pronto soccorso di un ospedale con unità di terapia intensiva cardiologica (UTIC), alle 4 del mattino. Sei il medico che accoglie la paziente in sala visita.',
  disclaimer:
    'Simulazione didattica con paziente fittizia. Non è una linea guida clinica e non va usata per decisioni su pazienti reali. Contenuto in bozza, in attesa di revisione medica: le raccomandazioni sulla terapia dello scompenso acuto vengono dalle linee guida ESC 2021, superate dalle linee guida ESC 2026, e vanno verificate su queste ultime.',
  status: 'draft',
  review: { clinician: null, date: null },
  sources: [HF26, HF21('scompenso acuto: diagnosi e terapia iniziale'), HTN18, GUYTON('cap. 39')],
  patient: {
    label: 'Sig.ra M. C., 76 anni (paziente simulata)',
    age: 76,
    sex: 'F',
    chiefComplaint: 'Dispnea grave insorta nella notte',
    arrival:
      'Minuto 0. Sono le 4 del mattino. Il figlio accompagna in sala visita una donna di 76 anni seduta sulla barella, sporta in avanti, che respira a fatica e riesce a dire solo poche parole. Non ha ancora ricevuto ossigeno né farmaci. Il monitor è collegato.',
  },
  initial: {
    vitals: { hr: 122, sbp: 208, dbp: 114, spo2: 84, rr: 34, temp: 36.4, pain: 2 },
    rhythm: 'sinus_tachycardia',
  },
  minutesPerQuestion: 0.5,
  timeLimit: 60,
  unknownReply:
    'Non… ho capito, dottore… (Suggerimento: chiedi dell’affanno e di come è cominciato, se riesce a stare sdraiata, di tosse ed espettorato, dolore al petto, febbre, malattie note, farmaci, compresi quelli da banco e se li prende davvero, allergie.)',

  facts: [
    {
      id: 'presenting',
      category: 'presenting',
      label: 'Dispnea grave a riposo',
      intents: [
        ['come', 'sta|sente|va'],
        ['cosa', 'succede|successo|porta|sente'],
        ['perche', 'qui|venut|pronto soccorso'],
        ['che', 'problema|disturbo'],
      ],
      answer: 'Non… respiro, dottore… mi manca… l’aria.',
      topicIds: ['cv.clin.acute_dyspnoea'],
    },
    {
      id: 'onset',
      category: 'symptom',
      label: 'Esordio improvviso nel sonno, verso le 3',
      intents: [
        ['quando', 'iniziat|cominciat|comparso|partito|inizio|successo'],
        ['da quanto'],
        ['esordio'],
        ['improvvis|all improvviso|di colpo'],
        ['notte|dormiv|sonno|svegli'],
        ['come', 'iniziat|cominciat'],
        ['cosa', 'faceva|stava facendo'],
      ],
      answer: 'Mi sono svegliata… verso le tre… senza fiato. Di colpo.',
      important: true,
      topicIds: ['cv.clin.acute_dyspnoea', 'cv.path.pulmonary_oedema'],
    },
    {
      id: 'orthopnoea',
      category: 'symptom',
      label: 'Ortopnea: non riesce a stare sdraiata, da giorni dorme con tre cuscini',
      intents: [
        ['sdraiat|distes|supin|orizzontal'],
        ['cuscin'],
        ['ortopnea'],
        ['peggior|meglio|miglior', 'seduta|sdraiat|in piedi|posizion'],
        ['posizion'],
      ],
      answer: 'Sdraiata… no… soffoco. Da giorni… dormo con tre cuscini.',
      important: true,
      topicIds: ['cv.path.pulmonary_oedema', 'cv.path.heart_failure'],
    },
    {
      id: 'weeks',
      category: 'symptom',
      label: 'Da due settimane dispnea da sforzo, caviglie gonfie, 2 kg in più',
      intents: [
        ['ultim', 'giorni|settimane|tempo|periodo'],
        ['giorni|settimane', 'prima|precedent|scors|passat'],
        ['prima', 'stava|stavo|era'],
        ['sforzo|scale|camminare|cammina|salire'],
        ['caviglie|gambe|piedi', 'gonfi'],
        ['gonfi|edem'],
        ['peso|chili|chilo|ingrassat'],
        ['altri sintomi|altro sintomo|sintomi associati|altri disturbi'],
      ],
      answer: 'Da due settimane… col fiato corto… anche per due scale. Le caviglie gonfie… e due chili in più.',
      important: true,
      topicIds: ['cv.path.heart_failure'],
    },
    {
      id: 'sputum',
      category: 'symptom',
      label: 'Tosse con espettorato schiumoso rosato',
      intents: [
        ['toss'],
        ['espettor|catarr|sputo|sputa|schiuma|schiumos|muco|flemma'],
        ['sangue'],
        ['altri sintomi|altro sintomo|sintomi associati|altri disturbi'],
      ],
      answer: 'Tossisco… esce una schiuma… rosata.',
      important: true,
      topicIds: ['cv.path.pulmonary_oedema'],
    },
    {
      id: 'chest_pain',
      category: 'negatives',
      label: 'Nessun dolore toracico: solo senso di costrizione da affanno',
      intents: [
        ['dolor|male', 'petto|torac|cuore|sterno|braccio|mandibola|schiena|dorso'],
        ['ha', 'dolor|male'],
        ['sente', 'dolor|male'],
        ['oppression|morsa|stringe|costrizion'],
      ],
      answer: 'Dolore… no. Solo il petto… stretto… per l’affanno.',
      important: true,
      topicIds: ['cv.path.acs', 'cv.clin.chest_pain'],
    },
    {
      id: 'fever',
      category: 'negatives',
      label: 'Nessuna febbre, nessun brivido, nessuna infezione recente',
      intents: [['febbre|brivid|temperatura|infezion|influenz|raffreddor|virus|mal di gola']],
      answer: 'Febbre… no. Nessun brivido.',
      important: true,
      topicIds: ['cv.clin.acute_dyspnoea'],
    },
    {
      id: 'palpitations',
      category: 'negatives',
      label: 'Nessuna palpitazione irregolare, nessuna sincope',
      intents: [
        ['palpitazion|batticuore|cardiopalmo'],
        ['cuore', 'batte|accelerat|corre|irregolar'],
        ['svenut|svenimento|sincope|perso i sensi|perso conoscenza'],
      ],
      answer: 'Il cuore… batte forte… ma regolare. Non sono svenuta.',
      topicIds: ['cv.clin.acute_dyspnoea'],
    },
    {
      id: 'pe_risk',
      category: 'negatives',
      label: 'Nessun fattore di rischio tromboembolico; edema bilaterale non dolente',
      intents: [
        ['intervent|operazion|operat|chirurg'],
        ['viagg|aereo|immobil|allettat'],
        ['trombosi|embolia|trombo'],
        ['polpacc'],
        ['gamba|gambe', 'dolor|male|ross|arrossat'],
      ],
      answer: 'Nessuna operazione… né viaggi. Le gambe… gonfie tutte e due… ma non fanno male.',
      important: true,
      topicIds: ['cv.path.pulmonary_embolism'],
    },
    {
      id: 'lungs',
      category: 'history',
      label: 'Nessuna malattia polmonare nota, mai fumato',
      intents: [['polmon|bronch|asma|bpco|enfisema'], ['spray|inalator|puff|ventolin'], ['fum|sigarett|tabacco']],
      answer: 'Asma o bronchite… mai. Non ho mai fumato.',
      important: true,
      topicIds: ['cv.clin.acute_dyspnoea'],
    },
    {
      id: 'hypertension',
      category: 'risk',
      label: 'Ipertensione arteriosa da vent’anni',
      intents: [
        ['pressione', 'alta|problemi|soffre|sempre|valori|misura'],
        ['iperte'],
        ['malattie|patologie|problemi di salute|soffre di'],
      ],
      answer: 'La pressione alta… da vent’anni.',
      important: true,
      topicIds: ['cv.path.hypertension'],
    },
    {
      id: 'diabetes',
      category: 'risk',
      label: 'Diabete tipo 2 in metformina',
      intents: [
        ['diabet|glicemia|zucchero|zuccheri|insulin|metformin'],
        ['malattie|patologie|problemi di salute|soffre di'],
      ],
      answer: 'Ho il diabete… prendo la metformina.',
      topicIds: ['cv.path.heart_failure'],
    },
    {
      id: 'heart_history',
      category: 'history',
      label: 'Nessuna cardiopatia nota, primo episodio',
      intents: [
        ['infarto|angina|stent|bypass|cardiopat|scompenso'],
        ['malattie|problemi', 'cuore|cardiac'],
        ['gia', 'successo|capitato|avuto'],
        ['prima volta'],
        ['ricover|ospedal'],
        ['malattie|patologie|problemi di salute|soffre di'],
      ],
      answer: 'Di cuore… mai niente. È la prima volta… che sto così.',
      topicIds: ['cv.path.heart_failure'],
    },
    {
      id: 'medications',
      category: 'medications',
      label: 'Amlodipina e ramipril sospesi da 10 giorni (confezioni finite)',
      intents: [
        ['farmac|medicin|pastiglie|compress|pillole|terapi'],
        ['prende', 'qualcosa|niente|nulla'],
        ['regolar|dimentic|saltat|sospes|finit|smess'],
      ],
      answer: 'Per la pressione… amlodipina e ramipril. Ma… li ho finiti dieci giorni fa. Non sono andata… dal medico.',
      important: true,
      topicIds: ['cv.path.hypertension', 'cv.pharm.raas_inhibitors'],
    },
    {
      id: 'nsaid',
      category: 'medications',
      label: 'Ibuprofene 600 mg tre volte al giorno da una settimana (dolore al ginocchio)',
      intents: [
        [
          'antidolorific|antinfiammator|analgesic|ibuprofen|ketoprofen|diclofenac|naprossen|aspirina|fans|paracetamol|tachipirina',
        ],
        ['banco|senza ricetta|automedicazion|da sola'],
        ['altri|altro', 'farmac|medicin|pastiglie|preso|prende'],
        ['ginocchi|artros|dolori articolari|artrit'],
      ],
      answer: 'Per il ginocchio… l’ibuprofene. Tre volte al giorno… da una settimana.',
      important: true,
      topicIds: ['cv.path.heart_failure', 'cv.pharm.diuretics'],
    },
    {
      id: 'diet',
      category: 'social',
      label: 'Pasti più salati nelle ultime settimane',
      intents: [['sale|salat|dieta|mangiat|mangia|cibo|pasti|alimentazion']],
      answer: 'Ultimamente… ho mangiato salato. Pranzi… dai figli.',
      topicIds: ['cv.path.heart_failure'],
    },
    {
      id: 'urine',
      category: 'symptom',
      label: 'Urina meno del solito da qualche giorno',
      intents: [['urin|pipi|diuresi|minzion']],
      answer: 'Faccio meno pipì… del solito.',
      topicIds: ['cv.pharm.diuretics'],
    },
    {
      id: 'allergies',
      category: 'medications',
      label: 'Nessuna allergia nota',
      intents: [['allerg|intolleranz']],
      answer: 'Allergie… nessuna.',
      important: true,
      topicIds: ['cv.pharm.nitrates'],
    },
    {
      id: 'pde5',
      category: 'medications',
      label: 'Nessun inibitore della PDE5',
      intents: [['viagra|sildenafil|tadalafil|cialis|vardenafil|pde5|pde 5|fosfodiesterasi']],
      answer: 'No… niente del genere.',
      topicIds: ['cv.pharm.nitrates'],
    },
    {
      id: 'social',
      category: 'social',
      label: 'Vedova, vive sola; l’ha accompagnata il figlio',
      intents: [['lavor|mestiere|professione|pensionat'], ['vive', 'sola|solo|con'], ['sposat|marito|vedova|figli']],
      answer: 'Vivo da sola… mio figlio… è qui fuori.',
      topicIds: ['cv.clin.acute_dyspnoea'],
    },
    {
      id: 'family',
      category: 'risk',
      label: 'Madre ipertesa',
      intents: [['famigl|famil|padre|madre|genitori|fratell|sorell|parenti']],
      answer: 'Mia madre… aveva la pressione alta.',
      topicIds: ['cv.path.hypertension'],
    },
  ],

  exam: [
    {
      id: 'general',
      label: 'Aspetto generale',
      minutes: 0.5,
      finding:
        'Seduta sul bordo della barella, sporta in avanti con le braccia appoggiate: non riesce a stare sdraiata. Agitata, sudata, usa i muscoli respiratori accessori e parla con parole isolate.',
      important: true,
      topicIds: ['cv.clin.physical_exam', 'cv.clin.acute_dyspnoea'],
    },
    {
      id: 'lungs',
      label: 'Auscultazione polmonare',
      minutes: 1,
      finding:
        'Espansione toracica simmetrica. Crepitii inspiratori fini bilaterali dalle basi fino a metà dei campi polmonari, con qualche sibilo espiratorio diffuso; ottusità alle basi.',
      important: true,
      topicIds: ['cv.path.pulmonary_oedema', 'cv.clin.physical_exam'],
    },
    {
      id: 'heart',
      label: 'Auscultazione cardiaca',
      minutes: 1,
      finding:
        'Toni tachicardici, ritmici. Galoppo all’apice (alla frequenza attuale terzo e quarto tono si sommano), difficile da apprezzare tra i rumori respiratori. Lieve soffio sistolico eiettivo (1/6) al focolaio aortico, non irradiato, con secondo tono ben udibile.',
      important: true,
      topicIds: ['cv.clin.auscultation', 'cv.physio.heart_sounds'],
    },
    {
      id: 'jvp',
      label: 'Turgore giugulare',
      minutes: 0.5,
      finding: 'Giugulari turgide anche con la paziente seduta a 90°.',
      important: true,
      topicIds: ['cv.clin.physical_exam', 'cv.path.heart_failure'],
    },
    {
      id: 'perfusion',
      label: 'Perfusione periferica (cute, estremità, sensorio)',
      minutes: 0.5,
      finding:
        'Cute sudata ma calda, estremità calde, tempo di riempimento capillare inferiore a 2 secondi, vigile: nessun segno di ipoperfusione.',
      important: true,
      topicIds: ['cv.path.heart_failure', 'cv.clin.physical_exam'],
    },
    {
      id: 'legs',
      label: 'Arti inferiori',
      minutes: 0.5,
      finding:
        'Edema improntabile bilaterale e simmetrico alle caviglie e al terzo distale delle gambe. Polpacci non dolenti, non arrossati.',
      important: true,
      topicIds: ['cv.path.heart_failure', 'cv.path.pulmonary_embolism'],
    },
    {
      id: 'abdomen',
      label: 'Addome',
      minutes: 1,
      finding:
        'Addome trattabile, non dolente; fegato palpabile a circa 2 cm dall’arcata costale; nessun globo vescicale.',
      topicIds: ['cv.clin.physical_exam'],
    },
    {
      id: 'bp_both_arms',
      label: 'Pressione a entrambe le braccia',
      minutes: 1.5,
      finding: 'Valori simili alle due braccia (differenza inferiore a 10 mmHg), elevati come al monitor.',
      topicIds: ['cv.path.hypertension', 'cv.path.aortic_dissection'],
    },
    {
      id: 'neuro',
      label: 'Esame neurologico sommario',
      minutes: 1,
      finding: 'Vigile e orientata, agitata. Nessun deficit neurologico focale; pupille isocoriche e reagenti.',
      topicIds: ['cv.path.hypertension'],
    },
  ],

  investigations: [
    {
      id: 'ecg12',
      label: 'ECG a 12 derivazioni',
      kind: 'ecg',
      minutes: 2,
      resultAfter: 0,
      result: 'tracciato acquisito. Aprilo e interpretalo tu: il referto è nel debriefing.',
      ecgProfile: 'lvh_strain',
      interpretation:
        'Tachicardia sinusale a circa 120/min. Criteri di ipertrofia ventricolare sinistra (Sokolow-Lyon SV1 + RV5 circa 39 mm; Cornell RaVL + SV3 circa 21 mm, sopra la soglia di 20 mm per le donne) con alterazioni della ripolarizzazione da sovraccarico («strain»): ST sottoslivellato e onde T negative asimmetriche in I, aVL, V5–V6. Il lieve sopraslivellamento in V1–V2 (fino a circa 1 mm) è discordante rispetto alle onde S profonde, atteso nell’ipertrofia, e non soddisfa i criteri di STEMI. L’ECG non mostra segni di ischemia acuta riconoscibili, ma da solo non la esclude: troponina e quadro clinico completano la valutazione.',
      topicIds: ['cv.ep.ecg_leads', 'cv.path.hypertension', 'cv.path.heart_failure'],
    },
    {
      id: 'abg',
      label: 'Emogasanalisi arteriosa',
      kind: 'lab',
      minutes: 2,
      resultAfter: 3,
      result:
        'campione prelevato all’arrivo, in aria ambiente: pH 7,32; PaO₂ 51 mmHg; PaCO₂ 48 mmHg; HCO₃⁻ 24 mmol/L; lattato 2,1 mmol/L; SaO₂ 84%.',
      values: [
        { name: 'pH', value: '7,32', unit: '', reference: '7,35–7,45', flag: 'L' },
        { name: 'PaO₂', value: '51', unit: 'mmHg', reference: '80–100', flag: 'L' },
        { name: 'PaCO₂', value: '48', unit: 'mmHg', reference: '35–45', flag: 'H' },
        { name: 'HCO₃⁻', value: '24', unit: 'mmol/L', reference: '22–26', flag: 'N' },
        { name: 'Lattato', value: '2,1', unit: 'mmol/L', reference: '< 2,0', flag: 'H' },
        { name: 'SaO₂', value: '84', unit: '%', reference: '95–99', flag: 'L' },
      ],
      interpretation:
        'Insufficienza respiratoria ipossiemica (PaO₂ 51 mmHg in aria ambiente) con ipercapnia e acidosi respiratoria acuta: la paziente si sta stancando. Nell’edema polmonare acuto l’ipercapnia non è rara e non controindica la ventilazione non invasiva, che anzi è indicata (frequenza respiratoria > 25/min e SpO2 < 90%). Il lattato appena aumentato è compatibile con il lavoro respiratorio e lo stress adrenergico: con estremità calde e sensorio integro non indica uno shock.',
      topicIds: ['cv.clin.acute_dyspnoea', 'cv.path.pulmonary_oedema'],
    },
    {
      id: 'ntprobnp',
      label: 'NT-proBNP',
      kind: 'lab',
      minutes: 1,
      resultAfter: 40,
      result: 'NT-proBNP 6.850 pg/mL: molto aumentato.',
      values: [
        {
          name: 'NT-proBNP',
          value: '6.850',
          unit: 'pg/mL',
          reference: '< 300 (esclusione nel sospetto di scompenso acuto)',
          flag: 'H',
        },
      ],
      interpretation:
        'Molto sopra la soglia di esclusione: rende lo scompenso acuto molto probabile. Il punto di forza dei peptidi natriuretici è escludere (NT-proBNP < 300 pg/mL rende improbabile lo scompenso acuto); età, insufficienza renale e fibrillazione atriale li aumentano, l’obesità li riduce. Qui clinica, ecografia polmonare e radiografia avevano già indirizzato la diagnosi: il dosaggio non deve ritardare la terapia.',
      topicIds: ['cv.clin.natriuretic_peptides', 'cv.path.heart_failure'],
    },
    {
      id: 'troponin',
      label: 'Troponina ad alta sensibilità',
      kind: 'lab',
      minutes: 1,
      resultAfter: 55,
      result: 'troponina T hs 38 ng/L (valore di riferimento < 14 ng/L): aumentata.',
      values: [{ name: 'Troponina T hs', value: '38', unit: 'ng/L', reference: '< 14', flag: 'H' }],
      interpretation:
        'Un lieve aumento è frequente nello scompenso acuto (tensione di parete, tachicardia, ipossiemia, insufficienza renale) e indica un danno miocardico, che non equivale a un infarto: per distinguere serve una seconda misurazione (curva in salita o in discesa) insieme a clinica ed ECG. Una sindrome coronarica acuta come causa scatenante va comunque esclusa.',
      topicIds: ['cv.clin.troponin', 'cv.path.acs'],
    },
    {
      id: 'bloods',
      label: 'Emocromo, creatinina, urea, elettroliti, glicemia, PCR',
      kind: 'lab',
      minutes: 1,
      resultAfter: 40,
      result:
        'Hb 12,1 g/dL; leucociti 9.800/µL; PCR 0,4 mg/dL; creatinina 1,3 mg/dL; urea 58 mg/dL; Na⁺ 136 mmol/L; K⁺ 4,6 mmol/L; glicemia 212 mg/dL.',
      values: [
        { name: 'Emoglobina', value: '12,1', unit: 'g/dL', reference: '12–16', flag: 'N' },
        { name: 'Leucociti', value: '9.800', unit: '/µL', reference: '4.000–10.000', flag: 'N' },
        { name: 'PCR', value: '0,4', unit: 'mg/dL', reference: '< 0,5', flag: 'N' },
        { name: 'Creatinina', value: '1,3', unit: 'mg/dL', reference: '0,5–1,0', flag: 'H' },
        { name: 'Urea', value: '58', unit: 'mg/dL', reference: '15–45', flag: 'H' },
        { name: 'Sodio', value: '136', unit: 'mmol/L', reference: '135–145', flag: 'N' },
        { name: 'Potassio', value: '4,6', unit: 'mmol/L', reference: '3,5–5,0', flag: 'N' },
        { name: 'Glicemia', value: '212', unit: 'mg/dL', reference: '70–110', flag: 'H' },
      ],
      interpretation:
        'Funzione renale ridotta (creatinina 1,3 mg/dL, eGFR circa 43 mL/min/1,73 m² con CKD-EPI 2021), da congestione renale, FANS e ipertensione: va ricontrollata dopo la terapia e, con il potassio, guida dose e monitoraggio del diuretico. PCR e leucociti normali con temperatura normale rendono poco probabile una polmonite. Iperglicemia da stress in una paziente diabetica.',
      topicIds: ['cv.pharm.diuretics', 'cv.clin.acute_dyspnoea'],
    },
    {
      id: 'cxr',
      label: 'Radiografia del torace (al letto)',
      kind: 'imaging',
      minutes: 10,
      resultAfter: 0,
      result:
        'proiezione antero-posteriore a paziente seduta: opacità alveolari bilaterali perilari «ad ali di farfalla», ridistribuzione del flusso verso gli apici, linee B di Kerley alle basi, piccolo versamento pleurico bilaterale; ombra cardiaca ai limiti superiori (poco valutabile in proiezione AP); nessun pneumotorace, nessun addensamento lobare.',
      interpretation:
        'Edema polmonare interstiziale e alveolare con versamenti: quadro tipico dello scompenso acuto. La radiografia aiuta a cercare diagnosi alternative (polmonite, pneumotorace), ma può essere quasi normale in circa un paziente su cinque con scompenso acuto e richiede tempo: dieci minuti di radiologia con SpO2 84% senza terapia sono tempo perso. L’ecografia polmonare al letto è più rapida e più sensibile per l’edema interstiziale.',
      topicIds: ['cv.path.pulmonary_oedema', 'cv.clin.acute_dyspnoea'],
    },
    {
      id: 'lung_us',
      label: 'Ecografia polmonare al letto',
      kind: 'bedside',
      minutes: 3,
      resultAfter: 0,
      result:
        'linee B multiple e confluenti (tre o più per campo) in tutti i campi anteriori e laterali, bilateralmente; scivolamento pleurico presente ovunque; piccolo versamento pleurico bilaterale alle basi; nessun consolidamento.',
      interpretation:
        'Sindrome interstiziale bilaterale diffusa: nel contesto clinico indica edema polmonare. Lo scivolamento pleurico presente esclude il pneumotorace nei punti esaminati; distribuzione bilaterale e omogenea e assenza di consolidamenti rendono improbabile una polmonite. È un esame rapido al letto, che non sposta la paziente e non ritarda la terapia.',
      topicIds: ['cv.path.pulmonary_oedema', 'cv.clin.acute_dyspnoea'],
    },
    {
      id: 'echo',
      label: 'Ecocardiografia al letto (POCUS)',
      kind: 'bedside',
      minutes: 5,
      resultAfter: 0,
      result:
        'ventricolo sinistro non dilatato, pareti ispessite (setto circa 14 mm), cinetica conservata senza alterazioni segmentarie; frazione di eiezione stimata circa 55%; atrio sinistro dilatato; ventricolo destro normale; vena cava inferiore dilatata (23 mm) e poco collassabile; valvola aortica sclerotica con apertura conservata; nessun versamento pericardico.',
      interpretation:
        'Ipertrofia ventricolare sinistra con funzione sistolica conservata e segni di pressioni di riempimento elevate (atrio sinistro dilatato, vena cava inferiore dilatata e poco collassabile): quadro compatibile con scompenso con frazione di eiezione preservata (≥ 50% nella classificazione ESC 2026) scatenato da una crisi ipertensiva, da confermare con un ecocardiogramma completo. Nessuna alterazione segmentaria che suggerisca un’ischemia estesa, nessun versamento (esclude il tamponamento), nessuna stenosi aortica severa.',
      topicIds: ['cv.path.heart_failure', 'cv.heart.left_ventricle'],
    },
  ],

  treatments: [
    {
      id: 'oxygen',
      label: 'Ossigeno ad alto flusso (maschera con reservoir)',
      detail:
        'Indicato nello scompenso acuto se SpO2 < 90% o PaO2 < 60 mmHg (ESC 2021, classe I); non di routine nei pazienti senza ipossiemia.',
      minutes: 1,
      effect: {
        vitals: { spo2: 5 },
        message:
          'Ossigeno con maschera con reservoir: la SpO2 sale di qualche punto, ma la paziente resta molto dispnoica.',
      },
      topicIds: ['cv.clin.acute_dyspnoea'],
    },
    {
      id: 'niv',
      label: 'Ventilazione non invasiva a pressione positiva (CPAP o NIV)',
      detail:
        'Da considerare e iniziare il prima possibile se frequenza respiratoria > 25/min e SpO2 < 90% (ESC 2021, classe IIa): riduce il distress respiratorio e il ricorso all’intubazione. Cautela nell’ipotensione.',
      minutes: 4,
      effect: {
        vitals: { spo2: 7, rr: -7, hr: -6, sbp: -10, dbp: -6 },
        message:
          'Ventilazione non invasiva avviata: la paziente tollera la maschera, il lavoro respiratorio si riduce e la saturazione sale. La pressione positiva riduce anche il ritorno venoso e il postcarico del ventricolo sinistro.',
      },
      topicIds: ['cv.path.pulmonary_oedema', 'cv.physio.preload'],
    },
    {
      id: 'nitrates_iv',
      label: 'Nitroglicerina e.v.',
      detail:
        'Vasodilatatore e.v. da considerare se PAS > 110 mmHg per alleviare sintomi e congestione (ESC 2021, classe IIb): infusione da 10–20 µg/min, aumentabile fino a 200 µg/min. Nell’emergenza ipertensiva con edema polmonare è il farmaco di prima scelta con un diuretico dell’ansa, con obiettivo PAS < 140 mmHg (ESC/ESH 2018). Controindicata con ipotensione e dopo inibitori della PDE5; cautela nelle stenosi valvolari significative.',
      minutes: 2,
      effect: {
        vitals: { sbp: -28, dbp: -14, rr: -3, spo2: 1, hr: -4, pain: -1 },
        message: 'Nitroglicerina e.v. avviata e titolata: la pressione scende, la paziente respira un po’ meglio.',
      },
      lowPressure: {
        belowSbp: 110,
        effect: {
          vitals: { sbp: -25, dbp: -14, hr: 10 },
          message:
            'Nitroglicerina con PAS già sotto 110 mmHg: ipotensione. I vasodilatatori e.v. sono indicati solo con PAS > 110 mmHg.',
        },
      },
      later: {
        afterMinutes: 10,
        effect: {
          vitals: { sbp: -20, dbp: -8, rr: -3, spo2: 1, hr: -6 },
          message:
            'Nitroglicerina titolata: la pressione continua a scendere e i crepitii si riducono. La paziente riesce a dire frasi intere.',
        },
      },
      topicIds: ['cv.pharm.nitrates', 'cv.physio.afterload'],
    },
    {
      id: 'furosemide',
      label: 'Furosemide e.v.',
      detail:
        'Diuretico dell’ansa e.v., raccomandato nello scompenso acuto con segni di sovraccarico di liquidi (ESC 2021, classe I): 20–40 mg in bolo nei pazienti che non assumono diuretici, oppure 1–2 volte la dose orale abituale. Risposta adeguata: sodio urinario > 50–70 mEq/L dopo 2 ore e/o diuresi > 100–150 mL/h nelle prime 6 ore.',
      minutes: 1,
      effect: {
        message:
          'Furosemide 40 mg e.v. in bolo. La diuresi comincia nei minuti successivi; l’effetto sulla congestione è più lento di quello dei nitrati.',
      },
      later: {
        afterMinutes: 20,
        effect: {
          vitals: { spo2: 1, rr: -2, hr: -2, sbp: -4, dbp: -2 },
          message:
            'La furosemide sta agendo: circa 300 mL di urine nei primi 20 minuti. La dispnea si attenua ancora un poco.',
        },
      },
      topicIds: ['cv.pharm.diuretics'],
    },
    {
      id: 'morphine',
      label: 'Morfina e.v.',
      detail:
        'Non raccomandata di routine nello scompenso acuto (ESC 2021, classe III); da considerare con cautela solo per dolore o ansia gravi e refrattari. Effetti avversi: depressione respiratoria, nausea, ipotensione.',
      minutes: 1,
      effect: {
        vitals: { rr: -4, spo2: -3, sbp: -8, dbp: -4, hr: -4 },
        message:
          'Morfina e.v.: la paziente è un po’ più tranquilla, ma il respiro si fa più superficiale e la saturazione scende.',
      },
      topicIds: ['cv.path.pulmonary_oedema'],
    },
    {
      id: 'fluids',
      label: 'Bolo di cristalloidi e.v. (500 mL)',
      detail: 'Espansione volemica rapida con soluzione fisiologica.',
      minutes: 2,
      effect: {
        vitals: { spo2: -4, rr: 4, sbp: 6, dbp: 2, hr: 4 },
        message:
          'Bolo di 500 mL: la dispnea peggiora e la saturazione scende. Si aggiunge volume a un circolo polmonare già congesto.',
      },
      topicIds: ['cv.physio.preload', 'cv.path.pulmonary_oedema'],
    },
    {
      id: 'beta_iv',
      label: 'Beta-bloccante e.v. per ridurre la frequenza',
      detail:
        'Riduce frequenza e contrattilità. Nello scompenso acuto congesto non va iniziato per via e.v.: la tachicardia sinusale è secondaria a ipossiemia, ipertensione e attivazione adrenergica.',
      minutes: 2,
      effect: {
        vitals: { hr: -16, sbp: -10, dbp: -6, spo2: -2, rr: 2 },
        message: 'Beta-bloccante e.v.: la frequenza scende, ma la paziente è più dispnoica e la saturazione cala.',
      },
      topicIds: ['cv.pharm.beta_blockers'],
    },
    {
      id: 'intubation',
      label: 'Intubazione orotracheale (chiamo il rianimatore)',
      detail:
        'Indicata nell’insufficienza respiratoria che progredisce nonostante ossigeno o ventilazione non invasiva (ESC 2021, classe I).',
      minutes: 10,
      effect: {
        message:
          'Il rianimatore intuba la paziente, che viene trasferita in terapia intensiva in ventilazione meccanica.',
      },
      ends: true,
      topicIds: ['cv.path.pulmonary_oedema'],
    },
    {
      id: 'admit_ccu',
      label: 'Ricovero in UTIC',
      detail:
        'Ricovero in terapia intensiva cardiologica per proseguire ventilazione non invasiva, vasodilatatori e diuretico con monitoraggio continuo.',
      minutes: 3,
      requires: ['order:ecg12'],
      blockedMessage:
        'Il cardiologo dell’UTIC chiede prima un ECG a 12 derivazioni, per escludere una sindrome coronarica acuta.',
      effect: {
        message: 'La paziente viene trasferita in UTIC con la ventilazione non invasiva e le infusioni in corso.',
      },
      ends: true,
      topicIds: ['cv.path.heart_failure'],
    },
  ],

  diagnoses: [
    {
      id: 'apo_hypertensive',
      label: 'Edema polmonare acuto da scompenso cardiaco ipertensivo',
      topicIds: ['cv.path.pulmonary_oedema', 'cv.path.heart_failure', 'cv.path.hypertension'],
    },
    { id: 'acs_hf', label: 'Sindrome coronarica acuta con scompenso', topicIds: ['cv.path.acs'] },
    { id: 'pneumonia', label: 'Polmonite', topicIds: ['cv.clin.acute_dyspnoea'] },
    { id: 'copd', label: 'Riacutizzazione di BPCO', topicIds: ['cv.clin.acute_dyspnoea'] },
    { id: 'asthma', label: 'Crisi asmatica', topicIds: ['cv.clin.acute_dyspnoea'] },
    { id: 'pe', label: 'Embolia polmonare', topicIds: ['cv.path.pulmonary_embolism'] },
    { id: 'pneumothorax', label: 'Pneumotorace', topicIds: ['cv.clin.acute_dyspnoea'] },
    { id: 'ards', label: 'Sindrome da distress respiratorio acuto (ARDS)', topicIds: ['cv.path.pulmonary_oedema'] },
    { id: 'tamponade', label: 'Tamponamento cardiaco', topicIds: ['cv.heart.pericardium'] },
    { id: 'panic', label: 'Attacco di panico', topicIds: ['cv.clin.acute_dyspnoea'] },
  ],
  correctDiagnosis: 'apo_hypertensive',

  events: [
    {
      id: 'hypoxia_worse',
      atMinute: 6,
      unless: ['treat:oxygen', 'treat:niv'],
      effect: {
        vitals: { spo2: -4, rr: 2, hr: 4 },
        message:
          'La saturazione continua a scendere: la paziente è sempre più agitata e riesce a dire solo una parola alla volta.',
      },
    },
    {
      id: 'tiring',
      atMinute: 15,
      unless: ['treat:niv', 'treat:nitrates_iv'],
      effect: {
        vitals: { spo2: -3, rr: 3, hr: 6 },
        message:
          'La paziente è esausta e sudata e usa tutti i muscoli accessori: senza ventilazione non invasiva né vasodilatatori la situazione peggiora.',
      },
    },
    {
      id: 'exhausted',
      atMinute: 25,
      unless: ['treat:niv', 'treat:nitrates_iv'],
      effect: {
        vitals: { spo2: -8, rr: -14, hr: 10 },
        message:
          'La paziente diventa soporosa e il respiro rallenta: è l’esaurimento respiratorio. Il rianimatore la intuba in sala.',
      },
      ends: true,
    },
  ],

  rubric: [
    {
      id: 'o2_10',
      label: 'Ossigeno o ventilazione non invasiva entro 10 minuti',
      category: 'critical',
      criterion: { kind: 'any_within', any: ['treat:oxygen', 'treat:niv'], minutes: 10 },
      met: 'Con SpO2 84% hai iniziato subito il supporto respiratorio.',
      missed:
        'Con SpO2 < 90% l’ossigeno è indicato subito (ESC 2021, classe I): all’arrivo la saturazione era 84%, e ogni minuto di ipossiemia stanca di più la paziente.',
      topicIds: ['cv.path.pulmonary_oedema', 'cv.clin.acute_dyspnoea'],
      sources: [HF21('ossigenoterapia e supporto ventilatorio')],
    },
    {
      id: 'niv',
      label: 'Ventilazione non invasiva a pressione positiva',
      category: 'critical',
      criterion: { kind: 'done', any: ['treat:niv'] },
      met: 'Con frequenza respiratoria 34/min e SpO2 84%, la ventilazione non invasiva ha ridotto il lavoro respiratorio e il ritorno venoso e migliorato l’ossigenazione.',
      missed:
        'Con frequenza respiratoria > 25/min e SpO2 < 90% la ventilazione non invasiva a pressione positiva va iniziata il prima possibile (ESC 2021, classe IIa): riduce il distress respiratorio e il rischio di intubazione.',
      topicIds: ['cv.path.pulmonary_oedema'],
      sources: [HF21('ossigenoterapia e supporto ventilatorio')],
    },
    {
      id: 'vasodilator',
      label: 'Vasodilatatore e.v. (nitroglicerina) con PAS elevata',
      category: 'critical',
      criterion: { kind: 'done', any: ['treat:nitrates_iv'] },
      met: 'Nella crisi ipertensiva con edema polmonare la nitroglicerina e.v. riduce in pochi minuti precarico e postcarico: è la terapia che agisce più in fretta sul meccanismo.',
      missed:
        'Con PAS > 110 mmHg i vasodilatatori e.v. possono essere considerati per alleviare i sintomi e la congestione (ESC 2021, classe IIb); nell’emergenza ipertensiva con edema polmonare la nitroglicerina, con un diuretico dell’ansa, è il trattamento di prima scelta, con l’obiettivo di portare subito la PAS sotto 140 mmHg (ESC/ESH 2018).',
      topicIds: ['cv.pharm.nitrates', 'cv.physio.afterload', 'cv.physio.preload'],
      sources: [HF21('vasodilatatori e.v.'), HTN18],
    },
    {
      id: 'dx_apo',
      label: 'Riconoscere l’edema polmonare acuto da crisi ipertensiva',
      category: 'critical',
      criterion: { kind: 'done', any: ['diagnose:apo_hypertensive'] },
      met: 'Dispnea improvvisa con ortopnea, crepitii bilaterali, PAS oltre 200 mmHg, linee B diffuse: edema polmonare acuto da scompenso cardiaco scatenato da una crisi ipertensiva.',
      missed:
        'Esordio notturno, ortopnea, espettorato schiumoso rosato, crepitii bilaterali, PAS oltre 200 mmHg e linee B diffuse indicavano un edema polmonare acuto da scompenso cardiaco scatenato da una crisi ipertensiva.',
      topicIds: ['cv.path.pulmonary_oedema', 'cv.path.heart_failure', 'cv.path.hypertension'],
      sources: [HF21('presentazioni cliniche dello scompenso acuto'), HF26],
    },
    {
      id: 'diuretic',
      label: 'Diuretico dell’ansa e.v.',
      category: 'important',
      criterion: { kind: 'done', any: ['treat:furosemide'] },
      met: 'La furosemide e.v. tratta il sovraccarico di liquidi accumulato nelle ultime due settimane.',
      missed:
        'Con segni di sovraccarico di liquidi (edemi, aumento di peso, giugulari turgide) il diuretico dell’ansa e.v. è raccomandato (ESC 2021, classe I).',
      topicIds: ['cv.pharm.diuretics'],
      sources: [HF21('diuretici')],
    },
    {
      id: 'ecg_acs',
      label: 'ECG a 12 derivazioni entro 15 minuti (obiettivo del caso)',
      category: 'important',
      criterion: { kind: 'done_within', key: 'order:ecg12', minutes: 15 },
      met: 'L’ECG ha escluso uno STEMI e un’aritmia come causa scatenante e ha mostrato i segni di ipertrofia ventricolare sinistra.',
      missed:
        'Nello scompenso acuto vanno cercate subito le cause scatenanti che richiedono una terapia specifica (sindrome coronarica acuta, emergenza ipertensiva, aritmie, cause meccaniche, embolia polmonare, infezioni, tamponamento): l’ECG è il primo esame.',
      topicIds: ['cv.ep.ecg_leads', 'cv.path.acs'],
      sources: [HF21('cause scatenanti dello scompenso acuto')],
    },
    {
      id: 'adherence',
      label: 'Chiedere se la terapia viene davvero assunta',
      category: 'important',
      criterion: { kind: 'done', any: ['ask:medications'] },
      met: 'Hai scoperto che la paziente aveva sospeso gli antipertensivi da 10 giorni: è una causa scatenante frequente e correggibile.',
      missed:
        'La sospensione della terapia antipertensiva (qui da 10 giorni) è una causa scatenante frequente di scompenso acuto: chiedi sempre quali farmaci il paziente prende davvero.',
      topicIds: ['cv.path.heart_failure', 'cv.path.hypertension'],
      sources: [HF21('cause scatenanti dello scompenso acuto')],
    },
    {
      id: 'nsaid',
      label: 'Chiedere dei farmaci da banco (FANS)',
      category: 'important',
      criterion: { kind: 'done', any: ['ask:nsaid'] },
      met: 'Hai scoperto l’ibuprofene: i FANS trattengono sodio e acqua, alzano la pressione e peggiorano scompenso e funzione renale.',
      missed:
        'I FANS (qui ibuprofene da una settimana) trattengono sodio e acqua, alzano la pressione e riducono l’effetto dei diuretici: possono scatenare uno scompenso. Chiedi sempre dei farmaci presi senza ricetta.',
      topicIds: ['cv.path.heart_failure', 'cv.pharm.diuretics'],
      sources: [KATZ('FANS'), HF21('farmaci da evitare nello scompenso')],
    },
    {
      id: 'differential',
      label: 'Diagnosi differenziale della dispnea acuta',
      category: 'important',
      criterion: {
        kind: 'done',
        any: [
          'differential:pneumonia',
          'differential:pe',
          'differential:copd',
          'differential:acs_hf',
          'differential:pneumothorax',
          'ask:fever',
          'ask:pe_risk',
          'ask:lungs',
        ],
      },
      met: 'Hai considerato polmonite, embolia polmonare, BPCO o sindrome coronarica (o ne hai cercato gli indizi).',
      missed:
        'Nella dispnea acuta vanno considerate anche polmonite, embolia polmonare, riacutizzazione di BPCO o asma, pneumotorace e sindrome coronarica acuta.',
      topicIds: ['cv.clin.acute_dyspnoea'],
      sources: [HF21('diagnosi differenziale della dispnea acuta'), BATES],
    },
    {
      id: 'np',
      label: 'Dosare i peptidi natriuretici',
      category: 'important',
      criterion: { kind: 'done', any: ['order:ntprobnp'] },
      met: 'Il NT-proBNP molto aumentato ha confermato il sospetto di scompenso.',
      missed:
        'Nella dispnea acuta con sospetto scompenso i peptidi natriuretici sono raccomandati (ESC 2021, classe I): valori bassi lo rendono improbabile.',
      topicIds: ['cv.clin.natriuretic_peptides'],
      sources: [HF21('peptidi natriuretici')],
    },
    {
      id: 'echo',
      label: 'Ecocardiografia',
      category: 'important',
      criterion: { kind: 'done', any: ['order:echo'] },
      met: 'L’ecografia ha mostrato ipertrofia con frazione di eiezione conservata e ha escluso tamponamento e stenosi aortica severa.',
      missed:
        'Nello scompenso acuto di nuova insorgenza l’ecocardiografia va eseguita presto (subito se il paziente è instabile): definisce frazione di eiezione, valvole e pericardio.',
      topicIds: ['cv.path.heart_failure'],
      sources: [HF21('ecocardiografia nello scompenso acuto')],
    },
    {
      id: 'congestion_exam',
      label: 'Valutare la perfusione periferica (profilo caldo o freddo)',
      category: 'important',
      criterion: { kind: 'done', any: ['examine:perfusion'] },
      met: 'Estremità calde e sensorio integro: profilo «caldo e umido», congestione senza ipoperfusione. È il profilo in cui vasodilatatori e diuretici sono la terapia.',
      missed:
        'Nello scompenso acuto la perfusione periferica (estremità, sensorio, diuresi) distingue i pazienti «caldi» da quelli «freddi» con ipoperfusione, e cambia la terapia: nei pazienti freddi, spesso con pressione bassa, i vasodilatatori sono pericolosi.',
      topicIds: ['cv.path.heart_failure', 'cv.clin.physical_exam'],
      sources: [HF21('profili clinici dello scompenso acuto'), BATES],
    },
    {
      id: 'nitrate_safety',
      label: 'Prima dei nitrati, escludere le controindicazioni',
      category: 'important',
      criterion: {
        kind: 'before',
        first: ['ask:pde5', 'examine:heart', 'order:echo'],
        then: ['treat:nitrates_iv'],
        otherwise: 'na',
      },
      met: 'Prima della nitroglicerina hai verificato le controindicazioni: oltre alla pressione (qui ben sopra 110 mmHg), inibitori della PDE5 o stenosi valvolare significativa (auscultazione o ecografia).',
      missed:
        'I nitrati richiedono una PAS adeguata e vanno evitati dopo inibitori della PDE5; nelle stenosi valvolari significative si usano con cautela. Prima di iniziare guarda la pressione, chiedi dei farmaci e ascolta il cuore: bastano un paio di minuti.',
      topicIds: ['cv.pharm.nitrates'],
      sources: [HF21('vasodilatatori e.v.'), KATZ('nitrati')],
    },
    {
      id: 'no_fluids',
      label: 'Niente liquidi e.v. in una paziente congesta',
      category: 'avoid',
      criterion: { kind: 'not_done', any: ['treat:fluids'] },
      met: 'Non hai aggiunto volume a una paziente già congesta.',
      missed:
        'Un bolo di liquidi aumenta il precarico e la pressione nei capillari polmonari: in un edema polmonare peggiora lo scambio dei gas.',
      topicIds: ['cv.path.pulmonary_oedema', 'cv.physio.preload'],
      sources: [GUYTON('cap. 39'), HF21('terapia dello scompenso acuto')],
    },
    {
      id: 'no_routine_opioids',
      label: 'Niente oppioidi di routine',
      category: 'avoid',
      criterion: { kind: 'not_done', any: ['treat:morphine'] },
      met: 'Non hai usato oppioidi di routine.',
      missed:
        'Gli oppioidi non sono raccomandati di routine nello scompenso acuto (ESC 2021, classe III): deprimono il respiro, causano nausea e ipotensione e nei dati osservazionali si associano a esiti peggiori.',
      topicIds: ['cv.path.pulmonary_oedema'],
      sources: [HF21('oppioidi')],
    },
    {
      id: 'no_iv_beta',
      label: 'Niente beta-bloccante e.v. nello scompenso acuto congesto',
      category: 'avoid',
      criterion: { kind: 'not_done', any: ['treat:beta_iv'] },
      met: 'Non hai rallentato con un beta-bloccante una tachicardia di compenso.',
      missed:
        'Nello scompenso acuto congesto un beta-bloccante e.v. riduce la contrattilità e può peggiorare la congestione: la tachicardia sinusale si corregge trattando ipossiemia, ipertensione e congestione.',
      topicIds: ['cv.pharm.beta_blockers', 'cv.path.heart_failure'],
      sources: [KATZ('cap. 13')],
    },
    {
      id: 'niv_before_intubation',
      label: 'Non intubare senza aver provato la ventilazione non invasiva',
      category: 'avoid',
      criterion: { kind: 'before', first: ['treat:niv'], then: ['treat:intubation'], otherwise: 'met' },
      met: 'L’intubazione è stata evitata, o riservata a dopo la ventilazione non invasiva.',
      missed:
        'Nell’edema polmonare acuto la ventilazione non invasiva, con nitrati e diuretico, spesso evita l’intubazione: l’intubazione è indicata quando l’insufficienza respiratoria progredisce nonostante questi trattamenti (ESC 2021, classe I).',
      topicIds: ['cv.path.pulmonary_oedema'],
      sources: [HF21('ossigenoterapia e supporto ventilatorio')],
    },
  ],

  milestones: [
    {
      id: 'oxygen',
      label: 'Arrivo → supporto respiratorio',
      to: ['treat:oxygen', 'treat:niv'],
      target: 10,
      hint: 'Obiettivo del caso: entro 10 minuti (SpO2 84% all’arrivo)',
      missing: 'non avviato',
    },
    {
      id: 'vasodilator',
      label: 'Arrivo → nitroglicerina e.v.',
      to: ['treat:nitrates_iv'],
      target: 15,
      hint: 'Obiettivo del caso: entro 15 minuti',
      missing: 'non somministrata',
    },
    {
      id: 'diuretic',
      label: 'Arrivo → diuretico e.v.',
      to: ['treat:furosemide'],
      hint: 'Presto, ma agisce più lentamente dei nitrati',
      missing: 'non somministrato',
    },
  ],
  outcomes: {
    'treat:admit_ccu': {
      title: 'La paziente è ricoverata in UTIC.',
      text: 'Hai stabilizzato la paziente e l’hai affidata alla terapia intensiva cardiologica.',
    },
    'treat:intubation': {
      title: 'La paziente è stata intubata.',
      text: 'Nell’edema polmonare acuto ventilazione non invasiva, nitrati e diuretico spesso evitano l’intubazione: nel debriefing vedi che cosa è stato fatto e quando.',
    },
    exhausted: {
      title: 'La paziente si è esaurita ed è stata intubata.',
      text: 'Senza ventilazione non invasiva né vasodilatatori l’insufficienza respiratoria è progredita fino all’esaurimento.',
    },
  },

  physiology: {
    title: 'Perché la nitroglicerina agisce così in fretta',
    text: [
      'L’edema polmonare si forma quando la pressione nei capillari polmonari supera le difese del polmone: normalmente è circa 7 mmHg, contro una pressione oncotica del plasma di circa 28 mmHg, e il drenaggio linfatico aumenta finché può (Guyton, cap. 39). Nella crisi ipertensiva questa pressione sale in pochi minuti, senza bisogno di un grande aumento del volume totale.',
      'Il ventricolo ipertrofico e rigido di questa paziente ha bisogno di una pressione alta per riempirsi e, con un postcarico così elevato, si svuota meno: la pressione si trasmette all’indietro all’atrio sinistro e ai capillari polmonari.',
      'La nitroglicerina dilata soprattutto le vene, che trattengono più sangue e riducono il precarico, e a dosi più alte anche le arteriole, riducendo il postcarico. Nel modello qui sotto cambiano solo questi due parametri: il volume di sangue «stressato» e le resistenze sistemiche. La pressione atriale sinistra scende, e con lei la pressione che spinge liquido negli alveoli.',
      'Il diuretico dell’ansa toglie volume attraverso il rene, e l’effetto sulla congestione richiede più tempo: per questo nella crisi ipertensiva la nitroglicerina agisce prima, e il diuretico tratta il sovraccarico accumulato nei giorni precedenti.',
    ],
    before: { label: 'All’arrivo (crisi ipertensiva)', patch: CRISIS },
    after: {
      label: 'Dopo la nitroglicerina',
      patch: { ...CRISIS, systemic: { ...CRISIS.systemic, rSys: 1.1 }, stressedVolume: 1100 },
    },
    watch: ['laMean', 'lvedp', 'aorticSystolic', 'edv', 'sv', 'ef'],
    limit:
      'Modello a parametri concentrati (0D): frequenza e contrattilità restano fisse, non c’è regolazione nervosa né un compartimento di liquido polmonare. La pressione atriale sinistra media fa da indice della pressione nei capillari polmonari. I numeri sono del modello, non della paziente: contano le direzioni dei cambiamenti.',
    links: [
      { label: 'BioLab: cambia il postcarico', href: '/biolab?experiment=afterload' },
      { label: 'BioLab: la disfunzione diastolica', href: '/biolab?pathology=diastolic_dysfunction' },
    ],
    topicIds: ['cv.physio.afterload', 'cv.physio.preload', 'cv.pharm.nitrates'],
    sources: [GUYTON('cap. 39'), KATZ('cap. 12')],
  },

  topicIds: [
    'cv.path.pulmonary_oedema',
    'cv.clin.acute_dyspnoea',
    'cv.pharm.nitrates',
    'cv.pharm.diuretics',
    'cv.clin.natriuretic_peptides',
    'cv.path.heart_failure',
    'cv.physio.afterload',
    'cv.path.hypertension',
  ],
  next: [
    {
      label: 'Il postcarico e il ciclo pressione–volume in HeartLab',
      href: '/heartlab?topic=cv.physio.afterload',
      topicId: 'cv.physio.afterload',
    },
    {
      label: 'Esperimento in BioLab: il postcarico',
      href: '/biolab?experiment=afterload',
      topicId: 'cv.physio.afterload',
    },
    {
      label: 'Scheda: edema polmonare',
      href: '/argomenti/cv.path.pulmonary_oedema',
      topicId: 'cv.path.pulmonary_oedema',
    },
    {
      label: 'Quiz sull’edema polmonare',
      href: '/quiz?topic=cv.path.pulmonary_oedema',
      topicId: 'cv.path.pulmonary_oedema',
    },
    { label: 'Interrogazione: emodinamica', href: '/orale?rubric=oral.hemodynamics', topicId: 'cv.physio.afterload' },
  ],
};

/** Parsed (and so validated) when the module loads: an invalid scenario never reaches the engine. */
export const APO_HYPERTENSIVE: Scenario = Scenario.parse(DATA);
