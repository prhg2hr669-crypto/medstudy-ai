import { Scenario, type ScenarioInput } from '../schema';

const AF24 = (locator: string) => ({ sourceId: 'src.esc_af_2024', locator });
const GUYTON = (locator: string) => ({ sourceId: 'src.guyton14', locator });
const KATZ = (locator: string) => ({ sourceId: 'src.katzung15', locator });
const BATES = { sourceId: 'src.bates13' };
const TTE19 = { sourceId: 'src.ase_tte_2019' };

/**
 * The 0D model state of this patient: atrial fibrillation (no atrial
 * contraction, so the left atrium's elastance is flat), a mildly stiff and
 * hypertrophic left ventricle, stiff arteries. Only the heart rate differs
 * between the two states the debrief compares, because that is what rate
 * control changes.
 */
const AF_MODEL = {
  lv: { emin: 0.14, emax: 2.6 },
  la: { emax: 0.15 },
  systemic: { rSys: 1.15, cArt: 1.2 },
  stressedVolume: 1050,
};

/**
 * "Palpitazioni in pronto soccorso": first-diagnosed atrial fibrillation with
 * a rapid ventricular response, haemodynamically stable, 30 hours from onset
 * (HEARTLAB_SPEC, "Clinical simulation"). Educational scenario, not clinical
 * guidance; the patient is fictional. Every recommendation is taken from the
 * 2024 ESC atrial fibrillation guidelines, with the class of recommendation
 * written next to it; the intravenous doses are deliberately left out,
 * because they must be read on the guideline's drug table and on the summary
 * of product characteristics. Status: draft for review by a physician.
 */
const DATA: ScenarioInput = {
  id: 'ed.palpitations.af_rapid',
  version: '0.1.0',
  title: 'Palpitazioni in pronto soccorso',
  subtitle: 'Donna di 78 anni con cardiopalmo irregolare da ieri sera',
  setting:
    'Pronto soccorso di un ospedale con cardiologia, ecocardiografo portatile in sala visita e laboratorio disponibile. Sei il medico che accoglie la paziente.',
  disclaimer:
    'Simulazione didattica con paziente fittizia. Non è una linea guida clinica e non va usata per decisioni su pazienti reali. Le raccomandazioni vengono dalle linee guida ESC 2024 sulla fibrillazione atriale, con la classe indicata accanto a ciascuna. Le dosi dei farmaci non sono riportate: vanno lette sulla tabella dei farmaci delle linee guida e sulla scheda tecnica.',
  status: 'draft',
  sources: [
    AF24('raccomandazioni su controllo della frequenza, anticoagulazione e cardioversione'),
    AF24('percorso AF-CARE'),
    GUYTON('cap. 9 e cap. 13'),
  ],
  patient: {
    label: 'Sig.ra A. B., 78 anni (paziente simulata)',
    age: 78,
    sex: 'F',
    chiefComplaint: 'Cardiopalmo irregolare continuo da ieri sera',
    arrival:
      'Minuto 0. Una donna di 78 anni entra in sala visita accompagnata dalla figlia. È seduta sulla barella, vigile, orientata, parla a frasi intere senza affanno; dice di sentire «il cuore che corre e inciampa» da ieri sera. Il monitor è collegato: la traccia è veloce e irregolare. Non ha ancora ricevuto farmaci.',
  },
  initial: {
    vitals: { hr: 148, sbp: 112, dbp: 74, spo2: 95, rr: 20, temp: 36.7, pain: 1 },
    rhythm: 'af',
  },
  minutesPerQuestion: 0.5,
  timeLimit: 60,
  unknownReply:
    'Non so, dottore. (Suggerimento: chiedi quando è cominciato e se è continuo, se è la prima volta, se ha dolore al petto, affanno o è svenuta, che malattie ha avuto, che farmaci prende davvero, se ha avuto sanguinamenti, caffè, alcol, e se russa.)',

  facts: [
    {
      id: 'presenting',
      category: 'presenting',
      label: 'Cardiopalmo irregolare continuo',
      intents: [
        ['come', 'sta|sente|va'],
        ['cosa', 'succede|successo|porta|sente'],
        ['perche', 'qui|venut|pronto soccorso'],
        ['che', 'problema|disturbo|sintomo'],
      ],
      answer:
        'Sento il cuore che corre e inciampa, dottore. Non si ferma mai: va avanti così da ieri sera, anche quando sto ferma.',
      topicIds: ['cv.clin.palpitations', 'cv.ep.atrial_fibrillation'],
    },
    {
      id: 'onset',
      category: 'symptom',
      label: 'Esordio ieri sera verso le 20, circa 30 ore fa, continuo da allora',
      intents: [
        ['quando', 'iniziat|cominciat|comparso|partito|inizio|successo'],
        ['da quanto'],
        ['esordio'],
        ['ieri|stanotte|notte|ore|giorni'],
        ['continu|intermittent|a tratti|va e viene'],
        ['come', 'iniziat|cominciat'],
      ],
      answer:
        'Ieri sera, verso le otto, dopo cena. Di colpo. E da allora non si è più fermato, nemmeno per un momento. Sono passate più di ventiquattro ore, sì.',
      important: true,
      topicIds: ['cv.ep.atrial_fibrillation', 'cv.clin.cardioversion'],
    },
    {
      id: 'first_episode',
      category: 'history',
      label: 'Primo episodio noto: non le è mai stata detta un’aritmia',
      intents: [
        ['prima volta|mai', 'successo|capitat|sentit'],
        ['altre volte|altre occasioni|episodi|ricapitat'],
        ['aritmia|fibrillazione'],
        ['nota|conosciut|diagnosi'],
      ],
      answer:
        'È la prima volta. Nessuno mi ha mai detto che ho un’aritmia; agli elettrocardiogrammi del controllo della pressione era sempre tutto regolare.',
      important: true,
      topicIds: ['cv.ep.atrial_fibrillation'],
    },
    {
      id: 'dyspnoea',
      category: 'associated',
      label: 'Affanno solo sotto sforzo e stanchezza; non dorme peggio, non ha gonfiore',
      intents: [
        ['affann|fiato|respir|dispnea'],
        ['sforzo|scale|camminare|cammina|salire'],
        ['stanc|debol|astenia'],
        ['sdraiat|cuscin|notte', 'respir|affann'],
        ['gonfi|edem|caviglie|gambe'],
        ['altri sintomi|altro sintomo|sintomi associati|altri disturbi'],
      ],
      answer:
        'Un po’ di fiato corto quando salgo le scale, e mi sento stanca. Di notte dormo normale, con un cuscino. Le gambe non sono gonfie.',
      important: true,
      topicIds: ['cv.clin.acute_dyspnoea', 'cv.path.heart_failure'],
    },
    {
      id: 'red_flags',
      category: 'negatives',
      label: 'Nessun dolore toracico, nessuna sincope, nessuna febbre',
      intents: [
        ['dolore', 'petto|torac|toracico'],
        ['petto|torac'],
        ['sincope|svenut|perso', 'coscienza|sensi'],
        ['capogir|vertigin|testa'],
        ['febbre|temperatura'],
      ],
      answer:
        'No, dolore al petto no, mai. Non sono svenuta. Un po’ di testa leggera quando mi alzo, ma passa. Febbre no.',
      important: true,
      topicIds: ['cv.clin.chest_pain', 'cv.clin.palpitations'],
    },
    {
      id: 'history',
      category: 'history',
      label: 'Ipertensione da quindici anni; TIA tre anni fa',
      intents: [
        ['malattie|patologie|anamnesi|soffre|soffert'],
        ['pressione|ipertension'],
        ['ictus|tia|ischemia', 'cerebral|transitoria'],
        ['neurolog|parola|braccio', 'debole|perso'],
        ['diabete'],
        ['cuore|cardiac|infarto|scompenso'],
      ],
      answer:
        'La pressione alta da quindici anni. Tre anni fa, una mattina, non riuscivo a parlare bene e avevo il braccio destro debole: in ospedale mi hanno detto che era un TIA, un attacco ischemico transitorio, e che era passato tutto. Diabete no, infarti no.',
      important: true,
      topicIds: ['cv.path.hypertension', 'cv.clin.stroke_prevention_af'],
    },
    {
      id: 'medications',
      category: 'medications',
      label: 'Amlodipina e aspirina 100 mg dal TIA; nessun anticoagulante',
      intents: [
        ['farmaci|medicine|terapia|pastiglie|compresse|cura'],
        ['prende|assume|preso'],
        ['aspirina|cardioaspirin|antiaggregant'],
        ['anticoagulant|scoagulant|warfarin|coumadin|apixaban|dabigatran|edoxaban|rivaroxaban'],
      ],
      answer:
        'Amlodipina cinque milligrammi la mattina per la pressione e l’aspirinetta da cento, quella me l’hanno data dopo il TIA e non l’ho mai smessa. Anticoagulanti no, mai presi.',
      important: true,
      topicIds: ['cv.pharm.antiplatelets', 'cv.clin.stroke_prevention_af'],
    },
    {
      id: 'bleeding',
      category: 'negatives',
      label: 'Nessun sanguinamento, nessuna ulcera, nessuna caduta recente',
      intents: [
        ['sanguinament|sangue|emorragi|perdite'],
        ['ulcer|gastrite|stomaco'],
        ['cadut|cade|caduta|trauma'],
        ['anemia|trasfusion'],
      ],
      answer:
        'No, non ho mai perso sangue. Lo stomaco mi brucia qualche volta con l’aspirina, ma niente di più. Non sono mai caduta.',
      topicIds: ['cv.pharm.anticoagulants'],
    },
    {
      id: 'triggers',
      category: 'risk',
      label: 'Ieri cena fuori: due caffè e due bicchieri di vino; non bene abitualmente',
      intents: [
        ['caffe|caffein|the|te|energetic'],
        ['alcol|vino|birra|bere|bevut|bevande'],
        ['ieri', 'mangiat|cenat|fatt|serata|cena'],
        ['stress|sforzo|fatica', 'ieri|prima'],
        ['fuma|sigarette|tabacco'],
      ],
      answer:
        'Ieri sera eravamo a cena fuori per il compleanno di mia figlia: ho preso due caffè e due bicchieri di vino, più del solito. Normalmente un bicchiere a pranzo. Non fumo da trent’anni.',
      topicIds: ['cv.ep.atrial_fibrillation'],
    },
    {
      id: 'apnoea',
      category: 'risk',
      label: 'Russa molto, con pause riferite dal marito; sovrappeso',
      intents: [
        ['russ|apnee|sonno|dorme|dormire'],
        ['peso|chili|sovrappeso|obes|dieta'],
        ['attivita fisica|sport|cammina', 'quanto|abitual'],
      ],
      answer:
        'Russo molto, mio marito dice che certe volte smetto di respirare per qualche secondo. E sono una decina di chili sopra il mio peso, lo so.',
      topicIds: ['cv.ep.atrial_fibrillation', 'cv.path.hypertension'],
    },
    {
      id: 'thyroid',
      category: 'history',
      label: 'Nessun problema di tiroide noto',
      intents: [['tiroide|tiroidea|tsh'], ['tremor|sudorazion|caldo|magrit', 'tiroide|ultim']],
      answer: 'La tiroide no, non ho mai avuto problemi. Me l’avevano controllata un anno fa e andava bene.',
      topicIds: ['cv.ep.atrial_fibrillation'],
    },
    {
      id: 'renal',
      category: 'history',
      label: 'Ultimi esami un anno fa: creatinina «un po’ alta»',
      intents: [['esami|sangue|analisi', 'ultim|fatt|quando'], ['reni|renale|creatinina|clearance|filtrato']],
      answer:
        'Gli ultimi esami li ho fatti un anno fa. Il medico mi ha detto che la creatinina era un po’ alta per la mia età, ma niente di preoccupante.',
      topicIds: ['cv.pharm.anticoagulants'],
    },
    {
      id: 'allergies',
      category: 'history',
      label: 'Nessuna allergia nota',
      intents: [['allergi|intolleranz|reazion']],
      answer: 'Allergie no, nessuna.',
      topicIds: ['cv.clin.palpitations'],
    },
    {
      id: 'family',
      category: 'history',
      label: 'Padre con fibrillazione atriale',
      intents: [['famigli|familiar|parenti|padre|madre|fratell'], ['ereditar|genetic']],
      answer: 'Mio padre aveva la fibrillazione atriale, prendeva le gocce per il sangue. È morto a ottantotto anni.',
      topicIds: ['cv.ep.atrial_fibrillation'],
    },
  ],

  exam: [
    {
      id: 'pulse',
      label: 'Polso radiale e frequenza centrale',
      minutes: 2,
      finding:
        'Polso radiale completamente irregolare, di ampiezza variabile da battito a battito, circa 130 al minuto; auscultando il cuore se ne contano circa 148: alcuni battiti non arrivano al polso (deficit di polso).',
      important: true,
      topicIds: ['cv.clin.physical_exam', 'cv.ep.atrial_fibrillation'],
    },
    {
      id: 'auscultation',
      label: 'Auscultazione cardiaca',
      minutes: 2,
      finding:
        'Toni cardiaci tachicardici e irregolari, primo tono di intensità variabile da battito a battito; nessun soffio apprezzabile, nessuno sfregamento.',
      important: true,
      topicIds: ['cv.clin.auscultation', 'cv.ep.atrial_fibrillation'],
    },
    {
      id: 'chest_jvp',
      label: 'Giugulari, torace e segni di congestione',
      minutes: 2,
      finding:
        'Giugulari non turgide a 45°; murmure vescicolare presente su tutti i campi, nessun crepitio, nessun sibilo. Non edemi declivi. Cute calda e asciutta, riempimento capillare normale.',
      important: true,
      topicIds: ['cv.clin.physical_exam', 'cv.path.heart_failure'],
    },
    {
      id: 'neuro',
      label: 'Esame neurologico rapido',
      minutes: 2,
      finding:
        'Vigile e orientata, parola fluida, nessun deficit di forza o di sensibilità, campo visivo e mimica simmetrici, nessun segno di lato.',
      topicIds: ['cv.clin.stroke_prevention_af'],
    },
    {
      id: 'thyroid_exam',
      label: 'Tiroide, cute e tremore',
      minutes: 1,
      finding:
        'Tiroide non palpabile, nessun nodulo; nessun tremore fine alle mani, nessuna sudorazione, cute normale.',
      topicIds: ['cv.ep.atrial_fibrillation'],
    },
  ],

  investigations: [
    {
      id: 'ecg12',
      label: 'ECG a 12 derivazioni',
      kind: 'ecg',
      minutes: 3,
      resultAfter: 0,
      ecgProfile: 'normal',
      result:
        'Tracciato a 12 derivazioni: QRS stretto (circa 90 ms), frequenza ventricolare media circa 145 al minuto, intervalli R–R senza alcuno schema, nessuna onda P riconoscibile prima dei QRS; linea di base fine e irregolare, più evidente in V1. Nessuna sopraelevazione né sottoslivellamento del tratto ST.',
      values: [],
      interpretation:
        'Fibrillazione atriale con risposta ventricolare rapida: assenza di onde P organizzate, intervalli R–R irregolarmente irregolari, QRS stretto. La diagnosi di fibrillazione atriale clinica richiede la conferma su un ECG (ESC 2024). Il tracciato non mostra segni di ischemia acuta.',
      topicIds: ['cv.ep.atrial_fibrillation', 'cv.ep.ecg_basics'],
    },
    {
      id: 'labs',
      label: 'Esami del sangue (emocromo, funzione renale, elettroliti, funzione epatica, glicemia, TSH)',
      kind: 'lab',
      minutes: 2,
      resultAfter: 12,
      result: 'Risultati del laboratorio disponibili.',
      values: [
        { name: 'Emoglobina', value: '13,1', unit: 'g/dL', reference: '12,0–15,5', flag: 'N' },
        { name: 'Piastrine', value: '232', unit: '10⁹/L', reference: '150–400', flag: 'N' },
        { name: 'Creatinina', value: '1,12', unit: 'mg/dL', reference: '0,50–0,95', flag: 'H' },
        { name: 'Filtrato glomerulare stimato', value: '48', unit: 'mL/min/1,73 m²', reference: '> 60', flag: 'L' },
        { name: 'Potassio', value: '4,1', unit: 'mmol/L', reference: '3,5–5,1', flag: 'N' },
        { name: 'Sodio', value: '139', unit: 'mmol/L', reference: '136–145', flag: 'N' },
        { name: 'Magnesio', value: '0,82', unit: 'mmol/L', reference: '0,70–1,00', flag: 'N' },
        { name: 'ALT', value: '22', unit: 'U/L', reference: '< 35', flag: 'N' },
        { name: 'Glicemia', value: '104', unit: 'mg/dL', reference: '70–100', flag: 'H' },
        { name: 'TSH', value: '1,8', unit: 'mU/L', reference: '0,4–4,0', flag: 'N' },
      ],
      interpretation:
        'Nella valutazione iniziale della fibrillazione atriale le linee guida ESC 2024 elencano fra gli esami di tutti i pazienti emocromo, funzione renale, elettroliti, funzione epatica, glicemia o emoglobina glicata e funzione tiroidea (tabella del percorso diagnostico). Qui una funzione renale moderatamente ridotta e una tiroide normale: il filtrato glomerulare serve per la scelta e la dose dell’anticoagulante orale diretto, da verificare sui criteri specifici del farmaco.',
      topicIds: ['cv.pharm.anticoagulants', 'cv.ep.atrial_fibrillation'],
    },
    {
      id: 'echo_bedside',
      label: 'Ecocardiogramma transtoracico al letto',
      kind: 'bedside',
      minutes: 8,
      resultAfter: 0,
      result:
        'Ventricolo sinistro non dilatato, pareti lievemente ipertrofiche, funzione sistolica visivamente conservata (frazione di eiezione stimata circa 55%); atrio sinistro dilatato; valvola mitrale senza stenosi né insufficienza significativa; nessun versamento pericardico; vena cava inferiore di calibro normale.',
      values: [],
      interpretation:
        'L’ecocardiogramma transtoracico è raccomandato nei pazienti con diagnosi di fibrillazione atriale quando guida le decisioni terapeutiche (ESC 2024, classe I, livello C). Qui dice tre cose che contano subito: la frazione di eiezione è superiore al 40%, quindi beta-bloccanti, diltiazem, verapamil e digossina sono tutti fra i farmaci di prima scelta per il controllo della frequenza; non c’è stenosi mitralica significativa, condizione che insieme alle protesi valvolari meccaniche esclude l’uso degli anticoagulanti orali diretti; non c’è disfunzione sistolica né congestione.',
      topicIds: ['cv.clin.echocardiography', 'cv.path.heart_failure'],
    },
    {
      id: 'cxr',
      label: 'Radiografia del torace',
      kind: 'imaging',
      minutes: 4,
      resultAfter: 15,
      result:
        'Campi polmonari liberi, nessun addensamento, nessun segno di congestione; indice cardio-toracico ai limiti superiori; seni costofrenici liberi.',
      values: [],
      interpretation:
        'Radiografia senza congestione né addensamenti: utile per escludere una causa polmonare dei sintomi, ma non necessaria in tutti i pazienti con fibrillazione atriale.',
      topicIds: ['cv.clin.acute_dyspnoea'],
    },
  ],

  treatments: [
    {
      id: 'beta_iv',
      label: 'Beta-bloccante e.v., titolato sulla frequenza',
      detail:
        'Il controllo della frequenza è raccomandato come terapia iniziale nel contesto acuto (ESC 2024, classe I, livello B). Con frazione di eiezione superiore al 40% beta-bloccanti, diltiazem, verapamil e digossina sono tutti farmaci di prima scelta (classe I, livello B); con frazione di eiezione ≤ 40% le linee guida indicano beta-bloccante o digossina. Obiettivo iniziale: frequenza a riposo sotto 110 al minuto (controllo permissivo, classe IIa), più stretto se i sintomi persistono. Dose non riportata in questa simulazione: va letta sulla tabella dei farmaci per il controllo della frequenza delle linee guida e sulla scheda tecnica.',
      minutes: 4,
      effect: {
        vitals: { hr: -38, sbp: -6, dbp: -4, rr: -2 },
        message:
          'Beta-bloccante e.v. somministrato lentamente e titolato: la frequenza media scende verso 110 al minuto e la paziente dice di sentire meno il cardiopalmo. Il ritmo resta irregolare: il farmaco rallenta la conduzione nel nodo atrioventricolare, non ripristina il ritmo sinusale.',
      },
      later: {
        afterMinutes: 12,
        effect: {
          vitals: { hr: -14, rr: -1, pain: -1 },
          message:
            'Seconda titolazione: la frequenza media si stabilizza intorno a 95 al minuto, sotto l’obiettivo permissivo di 110. L’affanno da sforzo riferito è migliorato.',
        },
      },
      topicIds: ['cv.pharm.beta_blockers', 'cv.ep.atrial_fibrillation'],
    },
    {
      id: 'diltiazem_iv',
      label: 'Diltiazem e.v., titolato sulla frequenza',
      detail:
        'Calcio-antagonista non diidropiridinico. Nelle linee guida ESC 2024 diltiazem e verapamil sono fra i farmaci di prima scelta nei pazienti con frazione di eiezione superiore al 40% (classe I, livello B): per questo serve conoscere la funzione sistolica prima di scegliere. Dose non riportata in questa simulazione: va letta sulla tabella dei farmaci delle linee guida e sulla scheda tecnica.',
      minutes: 4,
      requires: ['order:echo_bedside'],
      blockedMessage:
        'Prima di scegliere diltiazem o verapamil serve sapere com’è la funzione sistolica: le linee guida li indicano fra i farmaci di prima scelta nei pazienti con frazione di eiezione superiore al 40%. Un ecocardiogramma al letto risponde in pochi minuti; in alternativa, con una funzione sistolica non nota o ridotta, le linee guida indicano beta-bloccante o digossina.',
      effect: {
        vitals: { hr: -40, sbp: -10, dbp: -6, rr: -2 },
        message:
          'Diltiazem e.v. titolato: la frequenza media scende verso 105 al minuto, la pressione cala di qualche millimetro. Il ritmo resta irregolare.',
      },
      topicIds: ['cv.ep.atrial_fibrillation', 'cv.pharm.beta_blockers'],
    },
    {
      id: 'digoxin_iv',
      label: 'Digossina e.v.',
      detail:
        'La digossina è fra i farmaci di prima scelta per il controllo della frequenza (ESC 2024, classe I, livello B), da sola o in associazione; agisce più lentamente dei beta-bloccanti e dei calcio-antagonisti e la sua efficacia è ridotta quando il tono adrenergico è alto. Nella funzione renale ridotta serve cautela per l’accumulo. Dose non riportata in questa simulazione: va letta sulla tabella dei farmaci delle linee guida e sulla scheda tecnica.',
      minutes: 3,
      effect: {
        vitals: { hr: -12, rr: -1 },
        message:
          'Digossina e.v.: nei primi minuti la frequenza scende poco, da 148 a circa 136 al minuto. L’effetto pieno arriva più tardi.',
      },
      later: {
        afterMinutes: 25,
        effect: {
          vitals: { hr: -22 },
          message: 'La digossina sta agendo: la frequenza media scende intorno a 114 al minuto.',
        },
      },
      topicIds: ['cv.ep.atrial_fibrillation', 'cv.pharm.beta_blockers'],
    },
    {
      id: 'anticoag_doac',
      label: 'Anticoagulante orale diretto (DOAC), prima dose',
      detail:
        'L’anticoagulazione orale è raccomandata nei pazienti con fibrillazione atriale clinica a rischio tromboembolico elevato (ESC 2024, classe I, livello A), e un punteggio CHA₂DS₂-VA di 2 o più è raccomandato come indicatore di rischio elevato (classe I, livello C). In questa paziente due soli elementi, l’età ≥ 75 anni e il pregresso TIA, valgono 2 punti ciascuno. Gli anticoagulanti orali diretti sono raccomandati in preferenza agli antagonisti della vitamina K nei pazienti eleggibili (classe I, livello A), con l’eccezione delle protesi valvolari meccaniche e della stenosi mitralica moderata-severa. Una dose ridotta non è raccomandata se il paziente non soddisfa i criteri specifici del farmaco (classe III, livello B): qui il filtrato glomerulare va confrontato con quei criteri. Dose non riportata in questa simulazione: va letta sulla scheda tecnica del farmaco scelto.',
      minutes: 3,
      effect: {
        message:
          'Prima dose di anticoagulante orale diretto somministrata, con la scelta e la dose verificate sui criteri del farmaco e sulla funzione renale. Annotata in cartella la data di inizio e il piano di controllo.',
      },
      topicIds: ['cv.pharm.anticoagulants', 'cv.clin.stroke_prevention_af'],
    },
    {
      id: 'stop_aspirin',
      label: 'Sospendere l’aspirina',
      detail:
        'Aggiungere un antiaggregante all’anticoagulante orale non è raccomandato nei pazienti con fibrillazione atriale per prevenire ictus ischemico o tromboembolismo (ESC 2024, classe III, livello B): aumenta il rischio emorragico senza beneficio dimostrato. L’antiaggregante da solo non è indicato per la prevenzione dell’ictus nella fibrillazione atriale.',
      minutes: 1,
      effect: {
        message:
          'Aspirina sospesa e spiegato alla paziente perché: dopo un TIA senza altra indicazione all’antiaggregante, nella fibrillazione atriale la protezione la dà l’anticoagulante, e sommare i due farmaci aumenta solo il rischio di sanguinamento.',
      },
      topicIds: ['cv.pharm.antiplatelets', 'cv.clin.stroke_prevention_af'],
    },
    {
      id: 'aspirin_only',
      label: 'Lasciare la sola aspirina come prevenzione dell’ictus',
      detail: 'Lasciare la paziente con il solo antiaggregante come protezione dall’ictus cardioembolico.',
      minutes: 1,
      effect: {
        message:
          'Aspirina lasciata come unica protezione. Nella fibrillazione atriale l’antiaggregante da solo non è indicato per la prevenzione dell’ictus: la paziente resta senza anticoagulazione pur avendo un rischio tromboembolico elevato.',
      },
      topicIds: ['cv.pharm.antiplatelets', 'cv.clin.stroke_prevention_af'],
    },
    {
      id: 'cardiovert_now',
      label: 'Cardioversione elettrica immediata',
      detail: 'Cardioversione elettrica sincronizzata in sedazione, subito, per ripristinare il ritmo sinusale.',
      minutes: 15,
      effect: {
        rhythm: 'sinus',
        vitals: { hr: -70, sbp: 4, rr: -2, pain: 1 },
        message:
          'La cardioversione ripristina il ritmo sinusale a circa 78 al minuto. È stata però eseguita con una fibrillazione atriale iniziata più di 24 ore prima, senza anticoagulazione adeguata e senza ecocardiogramma transesofageo: le linee guida ESC 2024 non raccomandano la cardioversione precoce in queste condizioni (classe III, livello C), per il rischio di embolizzare un trombo atriale.',
      },
      topicIds: ['cv.clin.cardioversion', 'cv.clin.stroke_prevention_af'],
    },
    {
      id: 'toe_cardiovert',
      label: 'Ecocardiogramma transesofageo e, se non ci sono trombi, cardioversione',
      detail:
        'Le linee guida ESC 2024 non raccomandano la cardioversione precoce senza anticoagulazione adeguata o ecocardiogramma transesofageo quando la fibrillazione atriale dura da più di 24 ore o c’è spazio per attendere una conversione spontanea (classe III, livello C). L’ecocardiogramma transesofageo esclude il trombo in atrio sinistro e rende possibile la cardioversione precoce. Negli interventi di cardioversione gli anticoagulanti orali diretti sono raccomandati in preferenza agli antagonisti della vitamina K (classe I, livello A).',
      minutes: 30,
      effect: {
        rhythm: 'sinus',
        vitals: { hr: -68, sbp: 2, rr: -2 },
        message:
          'L’ecocardiogramma transesofageo non mostra trombi in atrio sinistro né in auricola: la cardioversione elettrica viene eseguita e ripristina il ritmo sinusale a circa 80 al minuto. L’anticoagulazione prosegue secondo il piano concordato con il cardiologo.',
      },
      topicIds: ['cv.clin.cardioversion', 'cv.clin.echocardiography'],
    },
    {
      id: 'wait_and_see',
      label: 'Attendere la conversione spontanea controllando la frequenza (wait-and-see)',
      detail:
        'Nei pazienti senza compromissione emodinamica le linee guida ESC 2024 indicano di considerare un approccio di attesa della conversione spontanea entro 48 ore dall’esordio, come alternativa alla cardioversione immediata (classe IIa, livello B). Questa paziente è a circa 30 ore dall’esordio ed è stabile.',
      minutes: 5,
      effect: {
        message:
          'Scelta l’attesa della conversione spontanea, con controllo della frequenza e rivalutazione programmata: la paziente resta in osservazione monitorata e viene informata di segnalare subito dolore toracico, affanno a riposo o vertigini.',
      },
      topicIds: ['cv.clin.cardioversion', 'cv.ep.atrial_fibrillation'],
    },
    {
      id: 'risk_factors',
      label: 'Piano sui fattori di rischio (pressione, alcol, peso, apnee notturne)',
      detail:
        'Ipertensione, scompenso cardiaco, diabete, obesità, apnee ostruttive del sonno, inattività fisica e consumo elevato di alcol vanno valutati e trattati per evitare recidive e progressione della fibrillazione atriale (ESC 2024): è la lettera C del percorso AF-CARE, la gestione delle comorbidità e dei fattori di rischio.',
      minutes: 4,
      effect: {
        message:
          'Concordato con la paziente un piano sui fattori di rischio: controllo domiciliare della pressione, riduzione dell’alcol, calo di peso, e richiesta di una valutazione per le apnee notturne, dato il russamento con pause riferite.',
      },
      topicIds: ['cv.path.hypertension', 'cv.ep.atrial_fibrillation'],
    },
    {
      id: 'amiodarone_iv',
      label: 'Amiodarone e.v. per riportare il ritmo sinusale',
      detail: 'Antiaritmico di classe III per la cardioversione farmacologica.',
      minutes: 6,
      effect: {
        vitals: { hr: -18, sbp: -8, dbp: -5 },
        message:
          'Amiodarone e.v.: la frequenza scende di qualche battito ma il ritmo resta fibrillante. Una cardioversione, elettrica o farmacologica, con una fibrillazione atriale iniziata più di 24 ore prima e senza anticoagulazione adeguata né ecocardiogramma transesofageo ricade nella stessa raccomandazione negativa delle linee guida ESC 2024 (classe III, livello C).',
      },
      topicIds: ['cv.clin.cardioversion'],
    },
    {
      id: 'admit_observation',
      label: 'Ricovero in osservazione con piano di frequenza, anticoagulazione e controllo',
      detail:
        'Ricovero in osservazione breve cardiologica, con il piano scritto: controllo della frequenza, anticoagulazione, gestione dei fattori di rischio e rivalutazione del ritmo.',
      minutes: 5,
      effect: {
        message:
          'La paziente passa in osservazione breve cardiologica con il piano scritto in cartella e un appuntamento di controllo. Caso concluso.',
      },
      ends: true,
      topicIds: ['cv.ep.atrial_fibrillation'],
    },
    {
      id: 'discharge_no_oac',
      label: 'Dimissione con solo beta-bloccante e controllo dal curante',
      detail: 'Dimissione a domicilio con la terapia per la frequenza e nessun altro provvedimento.',
      minutes: 4,
      effect: {
        message:
          'La paziente viene dimessa con il solo controllo della frequenza. Caso concluso: resta senza anticoagulazione pur avendo un rischio tromboembolico elevato.',
      },
      ends: true,
      topicIds: ['cv.clin.stroke_prevention_af'],
    },
  ],

  diagnoses: [
    {
      id: 'af_rapid',
      label: 'Fibrillazione atriale con risposta ventricolare rapida',
      topicIds: ['cv.ep.atrial_fibrillation'],
    },
    { id: 'atrial_flutter', label: 'Flutter atriale con conduzione variabile', topicIds: ['cv.ep.atrial_flutter'] },
    { id: 'avnrt', label: 'Tachicardia da rientro nodale (AVNRT)', topicIds: ['cv.ep.sinus_rhythms'] },
    { id: 'sinus_tachy', label: 'Tachicardia sinusale da ansia', topicIds: ['cv.ep.sinus_rhythms'] },
    { id: 'thyrotoxicosis', label: 'Tachiaritmia da tireotossicosi', topicIds: ['cv.ep.atrial_fibrillation'] },
  ],
  correctDiagnosis: 'af_rapid',

  events: [
    {
      id: 'more_symptoms',
      atMinute: 18,
      unless: [
        'treat:beta_iv',
        'treat:diltiazem_iv',
        'treat:digoxin_iv',
        'treat:cardiovert_now',
        'treat:toe_cardiovert',
      ],
      effect: {
        vitals: { hr: 6, rr: 2, sbp: -4, pain: 1 },
        message:
          'La paziente diventa più sintomatica: sente il cardiopalmo anche a riposo, comincia a respirare più frequentemente e chiede quanto durerà.',
      },
    },
    {
      id: 'congestion',
      atMinute: 36,
      unless: [
        'treat:beta_iv',
        'treat:diltiazem_iv',
        'treat:digoxin_iv',
        'treat:cardiovert_now',
        'treat:toe_cardiovert',
      ],
      effect: {
        vitals: { hr: 10, rr: 5, spo2: -3, sbp: -12, dbp: -6 },
        message:
          'Con la frequenza ancora sopra 150 da ore, la paziente si siede più sporta in avanti: compaiono crepitii alle basi, la saturazione scende e la pressione comincia a calare. La diastole è troppo breve perché il ventricolo si riempia.',
      },
    },
    {
      id: 'instability',
      atMinute: 50,
      unless: [
        'treat:beta_iv',
        'treat:diltiazem_iv',
        'treat:digoxin_iv',
        'treat:cardiovert_now',
        'treat:toe_cardiovert',
      ],
      effect: {
        vitals: { hr: 8, sbp: -22, dbp: -12, spo2: -4, rr: 4 },
        message:
          'La paziente diventa emodinamicamente instabile: pressione sistolica sotto 80 mmHg, sudorazione fredda, confusione. Serve l’anestesista e una cardioversione elettrica in emergenza: il caso si chiude qui.',
      },
      ends: true,
    },
  ],

  rubric: [
    {
      id: 'ecg_early',
      label: 'ECG a 12 derivazioni nei primi 10 minuti',
      category: 'critical',
      criterion: { kind: 'done_within', key: 'order:ecg12', minutes: 10 },
      met: 'Bene: davanti a un polso irregolare l’ECG è il primo esame, ed è l’unico modo per porre la diagnosi. La diagnosi di fibrillazione atriale clinica richiede la conferma su un tracciato (ESC 2024).',
      missed:
        'Il tracciato è arrivato tardi o non è arrivato. Un polso irregolare non basta: extrasistoli frequenti, flutter con conduzione variabile e blocchi di Wenckebach danno anch’essi un ritmo irregolare, e la diagnosi di fibrillazione atriale richiede un ECG (ESC 2024).',
      topicIds: ['cv.ep.atrial_fibrillation', 'cv.ep.ecg_basics'],
      sources: [AF24('diagnosi: conferma elettrocardiografica')],
    },
    {
      id: 'rate_control',
      label: 'Controllo della frequenza entro 30 minuti',
      category: 'critical',
      criterion: {
        kind: 'any_within',
        any: ['treat:beta_iv', 'treat:diltiazem_iv', 'treat:digoxin_iv'],
        minutes: 30,
      },
      met: 'Bene: il controllo della frequenza è raccomandato come terapia iniziale nel contesto acuto (ESC 2024, classe I, livello B), con obiettivo a riposo sotto 110 al minuto (classe IIa) e controllo più stretto se i sintomi persistono.',
      missed:
        'La frequenza è rimasta senza trattamento. Nel contesto acuto il controllo della frequenza è la terapia iniziale raccomandata (ESC 2024, classe I, livello B): con frazione di eiezione superiore al 40% beta-bloccanti, diltiazem, verapamil e digossina sono tutti di prima scelta.',
      topicIds: ['cv.ep.atrial_fibrillation', 'cv.pharm.beta_blockers'],
      sources: [AF24('controllo della frequenza: terapia iniziale nel contesto acuto, classe I B')],
    },
    {
      id: 'oac_started',
      label: 'Anticoagulazione orale iniziata',
      category: 'critical',
      criterion: { kind: 'done', any: ['treat:anticoag_doac'] },
      met: 'Bene: con età ≥ 75 anni e un pregresso TIA il punteggio CHA₂DS₂-VA è almeno 4, molto sopra la soglia di 2 che indica un rischio tromboembolico elevato (ESC 2024, classe I, livello C), e l’anticoagulazione orale in quel caso è raccomandata (classe I, livello A).',
      missed:
        'Nessun anticoagulante. È l’errore che pesa di più in questo caso: due soli elementi, l’età ≥ 75 anni e il TIA, valgono 2 punti ciascuno nel CHA₂DS₂-VA, e con un punteggio di 2 o più l’anticoagulazione orale è raccomandata (ESC 2024, classe I, livello A), preferendo un anticoagulante orale diretto (classe I, livello A).',
      topicIds: ['cv.clin.stroke_prevention_af', 'cv.pharm.anticoagulants'],
      sources: [AF24('prevenzione del tromboembolismo: CHA₂DS₂-VA e anticoagulazione orale, classe I')],
    },
    {
      id: 'onset_asked',
      label: 'Chiesto quando è iniziata l’aritmia',
      category: 'important',
      criterion: { kind: 'done', any: ['ask:onset'] },
      met: 'Bene: l’ora di esordio decide le opzioni. Oltre le 24 ore la cardioversione precoce senza anticoagulazione adeguata o ecocardiogramma transesofageo non è raccomandata (ESC 2024, classe III, livello C); entro 48 ore si può considerare l’attesa della conversione spontanea (classe IIa, livello B).',
      missed:
        'Non è stato chiesto quando è cominciata. È il dato che decide se si può cardiovertire subito: oltre le 24 ore serve un’anticoagulazione adeguata o un ecocardiogramma transesofageo (ESC 2024, classe III, livello C).',
      topicIds: ['cv.clin.cardioversion', 'cv.ep.atrial_fibrillation'],
      sources: [AF24('cardioversione: durata dell’aritmia e anticoagulazione')],
    },
    {
      id: 'tia_history',
      label: 'Raccolta l’anamnesi di ipertensione e TIA',
      category: 'important',
      criterion: { kind: 'done', any: ['ask:history'] },
      met: 'Bene: ipertensione e pregresso TIA sono due elementi del punteggio CHA₂DS₂-VA, e il TIA da solo ne vale 2.',
      missed:
        'Non è stata raccolta l’anamnesi cardiovascolare e neurologica: senza di essa il rischio tromboembolico non si può stimare. Nel CHA₂DS₂-VA il pregresso ictus, TIA o tromboembolismo arterioso vale 2 punti.',
      topicIds: ['cv.clin.stroke_prevention_af'],
      sources: [AF24('componenti del punteggio CHA₂DS₂-VA')],
    },
    {
      id: 'medications_asked',
      label: 'Chiesta la terapia in corso',
      category: 'important',
      criterion: { kind: 'done', any: ['ask:medications'] },
      met: 'Bene: scoprire che prende aspirina da tre anni cambia il piano, perché l’antiaggregante da solo non protegge dall’ictus cardioembolico.',
      missed:
        'Non è stata chiesta la terapia in corso: l’aspirina presa dal TIA sarebbe rimasta invisibile, e con essa il rischio di sommare antiaggregante e anticoagulante.',
      topicIds: ['cv.pharm.antiplatelets'],
      sources: [AF24('antiaggreganti e anticoagulazione: classe III')],
    },
    {
      id: 'irregular_pulse',
      label: 'Polso e auscultazione: ritmo irregolare e deficit di polso',
      category: 'important',
      criterion: { kind: 'done', any: ['examine:pulse', 'examine:auscultation'] },
      met: 'Bene: il polso completamente irregolare, di ampiezza variabile e più lento della frequenza auscultata (deficit di polso), con primo tono di intensità variabile, è il quadro semeiologico della fibrillazione atriale.',
      missed:
        'Polso e auscultazione non sono stati valutati. Sono il primo segno dell’aritmia e spiegano perché la frequenza contata al polso sottostima quella reale: i battiti che seguono una diastole molto breve riempiono poco il ventricolo e non generano un’onda sfigmica apprezzabile.',
      topicIds: ['cv.clin.physical_exam', 'cv.clin.auscultation'],
      sources: [BATES, AF24('valutazione clinica iniziale')],
    },
    {
      id: 'echo_done',
      label: 'Ecocardiogramma transtoracico',
      category: 'important',
      criterion: { kind: 'done', any: ['order:echo_bedside'] },
      met: 'Bene: l’ecocardiogramma transtoracico è raccomandato quando guida le decisioni (ESC 2024, classe I, livello C). Qui dice se la frazione di eiezione è sopra il 40% e se c’è stenosi mitralica, due informazioni che scelgono i farmaci.',
      missed:
        'Nessun ecocardiogramma. È raccomandato nei pazienti con diagnosi di fibrillazione atriale quando guida le decisioni terapeutiche (ESC 2024, classe I, livello C): senza frazione di eiezione la scelta fra i farmaci di prima scelta resta al buio.',
      topicIds: ['cv.clin.echocardiography'],
      sources: [AF24('valutazione: ecocardiogramma transtoracico, classe I C'), TTE19],
    },
    {
      id: 'labs_done',
      label: 'Esami del sangue, compresa la funzione tiroidea',
      category: 'important',
      criterion: { kind: 'done', any: ['order:labs'] },
      met: 'Bene: emocromo, funzione renale, elettroliti, funzione epatica, glicemia e funzione tiroidea sono gli esami che le linee guida ESC 2024 elencano per tutti i pazienti con fibrillazione atriale; il filtrato glomerulare serve anche per la dose dell’anticoagulante.',
      missed:
        'Nessun esame del sangue. Le linee guida ESC 2024 elencano per tutti i pazienti emocromo, funzione renale, elettroliti, funzione epatica, glicemia o emoglobina glicata e funzione tiroidea: qui servono anche per scegliere la dose dell’anticoagulante.',
      topicIds: ['cv.pharm.anticoagulants', 'cv.ep.atrial_fibrillation'],
      sources: [AF24('percorso diagnostico: esami per tutti i pazienti')],
    },
    {
      id: 'aspirin_stopped',
      label: 'Aspirina sospesa quando è iniziato l’anticoagulante',
      category: 'important',
      criterion: { kind: 'done', any: ['treat:stop_aspirin'] },
      met: 'Bene: aggiungere un antiaggregante all’anticoagulante per prevenire ictus o tromboembolismo non è raccomandato (ESC 2024, classe III, livello B), perché aumenta il sanguinamento senza beneficio dimostrato.',
      missed:
        'L’aspirina è rimasta in terapia. Nella fibrillazione atriale l’antiaggregante da solo non protegge dall’ictus cardioembolico, e aggiungerlo all’anticoagulante orale per prevenire ictus o tromboembolismo non è raccomandato (ESC 2024, classe III, livello B), a meno di un’indicazione vascolare acuta.',
      topicIds: ['cv.pharm.antiplatelets', 'cv.pharm.anticoagulants'],
      sources: [AF24('aggiunta di antiaggregante all’anticoagulante: classe III B')],
    },
    {
      id: 'risk_factor_plan',
      label: 'Piano sui fattori di rischio',
      category: 'important',
      criterion: { kind: 'done', any: ['treat:risk_factors'] },
      met: 'Bene: la gestione di ipertensione, alcol, peso e apnee notturne è parte del percorso AF-CARE, per evitare recidive e progressione (ESC 2024).',
      missed:
        'Manca il piano sui fattori di rischio. Ipertensione, obesità, apnee ostruttive del sonno, inattività e alcol vanno valutati e trattati per evitare recidive e progressione della fibrillazione atriale (ESC 2024).',
      topicIds: ['cv.path.hypertension', 'cv.ep.atrial_fibrillation'],
      sources: [AF24('AF-CARE: comorbidità e fattori di rischio')],
    },
    {
      id: 'no_early_cardioversion',
      label: 'Nessuna cardioversione precoce senza anticoagulazione o ecocardiogramma transesofageo',
      category: 'avoid',
      criterion: { kind: 'not_done', any: ['treat:cardiovert_now', 'treat:amiodarone_iv'] },
      met: 'Bene: con un esordio di oltre 24 ore e nessuna instabilità, la cardioversione precoce senza anticoagulazione adeguata o ecocardiogramma transesofageo non è raccomandata (ESC 2024, classe III, livello C).',
      missed:
        'È stata tentata una cardioversione precoce, elettrica o farmacologica, senza anticoagulazione adeguata né ecocardiogramma transesofageo, con una fibrillazione atriale iniziata da più di 24 ore: le linee guida ESC 2024 non la raccomandano (classe III, livello C), per il rischio di embolizzare un trombo atriale.',
      topicIds: ['cv.clin.cardioversion', 'cv.clin.stroke_prevention_af'],
      sources: [AF24('cardioversione precoce: classe III C oltre le 24 ore')],
    },
    {
      id: 'no_antiplatelet_alone',
      label: 'Nessun antiaggregante come sostituto dell’anticoagulante',
      category: 'avoid',
      criterion: { kind: 'not_done', any: ['treat:aspirin_only', 'treat:discharge_no_oac'] },
      met: 'Bene: l’antiaggregante da solo non è indicato per la prevenzione dell’ictus nella fibrillazione atriale.',
      missed:
        'La paziente è rimasta protetta solo dall’antiaggregante, o è stata dimessa senza anticoagulante: nella fibrillazione atriale l’antiaggregante da solo non è indicato per la prevenzione dell’ictus, e con un CHA₂DS₂-VA di 2 o più l’anticoagulazione orale è raccomandata (ESC 2024, classe I, livello A).',
      topicIds: ['cv.pharm.antiplatelets', 'cv.clin.stroke_prevention_af'],
      sources: [AF24('antiaggreganti nella prevenzione dell’ictus')],
    },
  ],

  milestones: [
    {
      id: 'ecg',
      label: 'Arrivo → ECG',
      to: ['order:ecg12'],
      target: 10,
      hint: 'La diagnosi di fibrillazione atriale richiede un ECG (ESC 2024).',
      missing: 'Il tracciato non è stato eseguito.',
    },
    {
      id: 'rate',
      label: 'Arrivo → controllo della frequenza',
      to: ['treat:beta_iv', 'treat:diltiazem_iv', 'treat:digoxin_iv'],
      target: 30,
      hint: 'Nel contesto acuto il controllo della frequenza è la terapia iniziale raccomandata (classe I B).',
      missing: 'La frequenza non è stata trattata.',
    },
    {
      id: 'oac',
      label: 'Arrivo → anticoagulante',
      to: ['treat:anticoag_doac'],
      target: 45,
      hint: 'Con CHA₂DS₂-VA ≥ 2 l’anticoagulazione orale è raccomandata (classe I A).',
      missing: 'L’anticoagulante non è stato iniziato.',
    },
    {
      id: 'echo',
      label: 'Arrivo → ecocardiogramma',
      to: ['order:echo_bedside'],
      target: 40,
      hint: 'L’ecocardiogramma transtoracico è raccomandato quando guida le decisioni (classe I C).',
      missing: 'L’ecocardiogramma non è stato eseguito.',
    },
  ],

  outcomes: {
    'treat:admit_observation': {
      title: 'Paziente in osservazione con un piano completo',
      text: 'La frequenza è controllata, il rischio tromboembolico è stato stimato e coperto, i fattori di rischio hanno un piano: è il percorso che le linee guida ESC 2024 descrivono per la fibrillazione atriale di nuova diagnosi stabile.',
    },
    'treat:discharge_no_oac': {
      title: 'Dimessa senza anticoagulante',
      text: 'La frequenza è stata trattata, ma la paziente torna a casa senza la protezione che pesa di più sul suo rischio: con età ≥ 75 anni e un pregresso TIA il punteggio CHA₂DS₂-VA è almeno 4.',
    },
    instability: {
      title: 'La paziente si è instabilizzata',
      text: 'Ore di frequenza oltre 150 al minuto hanno ridotto il riempimento ventricolare fino all’ipotensione e alla congestione: serve una cardioversione elettrica in emergenza. Il controllo della frequenza nel contesto acuto è raccomandato come terapia iniziale (classe I B).',
    },
    timeout: {
      title: 'Il tempo è finito con l’aritmia ancora in corso',
      text: 'Un’ora in pronto soccorso senza chiudere il piano su frequenza e anticoagulazione: la diagnosi era a portata di un ECG, e i due provvedimenti che contano hanno una raccomandazione di classe I.',
    },
    stopped: {
      title: 'Caso interrotto',
      text: 'Hai chiuso il caso prima della fine: il debriefing qui sotto riporta comunque quello che è stato fatto.',
    },
  },

  physiology: {
    title: 'Perché una frequenza di 148 al minuto fa male',
    text: [
      'Nella fibrillazione atriale l’atrio non si contrae più in modo coordinato: il contributo finale al riempimento ventricolare, la «spinta atriale», scompare. Nel modello qui sotto questo è rappresentato da un’elastanza atriale sinistra piatta, cioè atrio che si riempie e si svuota passivamente, in entrambi gli stati confrontati.',
      'Il riempimento ventricolare avviene in diastole, e la diastole è la parte del ciclo che si accorcia di più quando la frequenza sale: a 148 al minuto il ciclo dura circa 400 ms, a 95 circa 630 ms, e quasi tutta la differenza è tempo di riempimento (Guyton, cap. 9). Fra i due stati del modello cambia solo la frequenza, cioè quello che modifica il controllo della frequenza.',
      'Il risultato: il volume telediastolico e la gittata sistolica salgono nettamente quando la frequenza scende. La gittata cardiaca, nel modello, non sale: a frequenza alta il numero di battiti compensa il volume ridotto di ciascuno. È un punto importante da capire bene, perché spiega perché una paziente così può restare normotesa per ore e poi scompensare.',
      'Il beneficio del controllo della frequenza non sta quindi nel numero della gittata cardiaca: sta nei sintomi, nel tempo di perfusione coronarica, che avviene in diastole, e nell’evitare che settimane di tachiaritmia portino a una cardiomiopatia da tachicardia. Sono cose che questo modello non contiene.',
    ],
    before: { label: 'All’arrivo: fibrillazione atriale a 148/min', patch: { ...AF_MODEL, hr: 148 } },
    after: { label: 'Dopo il controllo della frequenza: 95/min', patch: { ...AF_MODEL, hr: 95 } },
    watch: ['edv', 'sv', 'ef', 'co', 'lvedp', 'laMean'],
    limit:
      'Modello a parametri concentrati (0D): contrattilità, volemia e resistenze restano fisse, non c’è regolazione nervosa né dipendenza della forza dalla frequenza, e la variabilità battito-battito della fibrillazione atriale non è rappresentata (ogni battito usa lo stesso intervallo medio). I numeri sono del modello, non della paziente: contano le direzioni.',
    links: [
      { label: 'BioLab: cambia la frequenza cardiaca', href: '/biolab?experiment=heart_rate' },
      { label: 'Laboratorio ECG: fibrillazione atriale', href: '/heartlab/ecg?pattern=af' },
    ],
    topicIds: ['cv.physio.stroke_volume', 'cv.physio.preload', 'cv.ep.atrial_fibrillation'],
    sources: [GUYTON('cap. 9: il ciclo cardiaco'), KATZ('cap. 14: farmaci antiaritmici')],
  },

  topicIds: [
    'cv.ep.atrial_fibrillation',
    'cv.clin.palpitations',
    'cv.clin.stroke_prevention_af',
    'cv.clin.cardioversion',
    'cv.pharm.anticoagulants',
    'cv.pharm.beta_blockers',
    'cv.pharm.antiplatelets',
    'cv.clin.echocardiography',
  ],
  next: [
    {
      label: 'Laboratorio ECG: riconoscere la fibrillazione atriale',
      href: '/heartlab/ecg?pattern=af',
      topicId: 'cv.ep.atrial_fibrillation',
    },
    {
      label: 'Scheda: prevenzione dell’ictus nella fibrillazione atriale',
      href: '/argomenti/cv.clin.stroke_prevention_af',
      topicId: 'cv.clin.stroke_prevention_af',
    },
    {
      label: 'Scheda: cardioversione',
      href: '/argomenti/cv.clin.cardioversion',
      topicId: 'cv.clin.cardioversion',
    },
    {
      label: 'BioLab: la frequenza cardiaca e il riempimento',
      href: '/biolab?experiment=heart_rate',
      topicId: 'cv.physio.stroke_volume',
    },
    {
      label: 'Quiz sulla fibrillazione atriale',
      href: '/quiz?topic=cv.ep.atrial_fibrillation',
      topicId: 'cv.ep.atrial_fibrillation',
    },
  ],
};

export const AF_RVR: Scenario = Scenario.parse(DATA);
