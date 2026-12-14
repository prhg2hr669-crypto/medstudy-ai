import type { KnowledgeCard, SourceRef } from './schema';

const G = (locator: string): SourceRef => ({ sourceId: 'src.guyton14', locator });
const GRAY = (locator: string): SourceRef => ({ sourceId: 'src.grays_students4', locator });
const TA: SourceRef = { sourceId: 'src.ta2' };
const ESC_ACS: SourceRef = { sourceId: 'src.esc_acs_2023' };
const UDMI: SourceRef = { sourceId: 'src.udmi4' };
const KATZ = (locator: string): SourceRef => ({ sourceId: 'src.katzung15', locator });
const HF21 = (locator: string): SourceRef => ({ sourceId: 'src.esc_hf_2021', locator });
const HF26: SourceRef = { sourceId: 'src.esc_hf_2026' };
const ASE_TTE = (locator: string): SourceRef => ({ sourceId: 'src.ase_tte_2019', locator });
const IVCD: SourceRef = { sourceId: 'src.aha_ecg_2009_ivcd' };
const BRADY18: SourceRef = { sourceId: 'src.acc_aha_brady_2018' };
const BATES: SourceRef = { sourceId: 'src.bates13' };
const AF24: SourceRef = { sourceId: 'src.esc_af_2024' };
const EUROPACE_AF: SourceRef = { sourceId: 'src.europace_af_2024_spotlight' };
const SVT15: SourceRef = { sourceId: 'src.acc_aha_svt_2015' };
const SVT19: SourceRef = { sourceId: 'src.esc_svt_2019' };
const VA17: SourceRef = { sourceId: 'src.aha_va_2017' };

type CardInput = Omit<KnowledgeCard, 'status' | 'misconceptions'> & {
  misconceptions?: KnowledgeCard['misconceptions'];
};
const card = (c: CardInput): KnowledgeCard => ({ status: 'draft', misconceptions: [], ...c });

/**
 * Knowledge cards: the reviewed-knowledge layer the professor is grounded
 * in. Written in Italian for Italian students. Status "draft" until the
 * physician reviewer signs off (DECISION_LOG, HEARTLAB_SPEC).
 */
export const CARDS: KnowledgeCard[] = [
  /* ─────────────── Anatomy ─────────────── */
  card({
    id: 'card.heart',
    topicId: 'cv.heart',
    title: 'Il cuore: posizione e organizzazione',
    summary:
      'Il cuore è una pompa muscolare a quattro camere nel mediastino medio, con asse orientato in avanti, in basso e a sinistra.',
    keyPoints: [
      'Si trova nel mediastino medio, avvolto dal pericardio, con circa due terzi della massa a sinistra della linea mediana.',
      'Due pompe in serie: il cuore destro spinge il sangue nella circolazione polmonare, il sinistro in quella sistemica.',
      'La base (posteriore) è formata soprattutto dall’atrio sinistro; l’apice (anteriore, in basso a sinistra) dal ventricolo sinistro.',
      'La faccia anteriore (sternocostale) è formata soprattutto dal ventricolo destro; la faccia inferiore (diaframmatica) dai ventricoli.',
    ],
    body: [
      'Il cuore ha quattro camere: due atri che ricevono il sangue e due ventricoli che lo spingono nelle arterie. Le valvole atrioventricolari (tricuspide a destra, mitrale a sinistra) separano atri e ventricoli; le valvole semilunari (polmonare e aortica) separano i ventricoli dalle grandi arterie.',
      'I solchi esterni indicano i confini interni: il solco coronario (atrioventricolare) separa atri e ventricoli e contiene la coronaria destra e la circonflessa; i solchi interventricolari anteriore e posteriore contengono la discendente anteriore e la discendente posteriore.',
    ],
    clinical:
      'La proiezione dell’apice sul torace (normalmente al V spazio intercostale sinistro sulla linea emiclaveare) è il punto in cui si palpa l’itto della punta.',
    sources: [GRAY('cap. 3, Torace: cuore'), TA],
  }),
  card({
    id: 'card.left_ventricle',
    topicId: 'cv.heart.left_ventricle',
    title: 'Ventricolo sinistro',
    summary: 'Camera ad alta pressione con parete spessa che genera la pressione sistemica e forma l’apice del cuore.',
    keyPoints: [
      'La parete è circa tre volte più spessa di quella del ventricolo destro, perché lavora contro pressioni sistemiche (circa 120 mmHg in sistole).',
      'Riceve sangue dall’atrio sinistro attraverso la mitrale e lo espelle in aorta attraverso la valvola aortica.',
      'Contiene due muscoli papillari, anterolaterale e posteromediale, collegati alla mitrale dalle corde tendinee.',
      'La parete interna presenta trabecole carnee fini; il tratto di efflusso sotto la valvola aortica (vestibolo aortico) ha parete liscia.',
    ],
    body: [
      'In sistole il ventricolo sinistro si contrae dall’apice verso la base con una combinazione di accorciamento longitudinale, ispessimento radiale e torsione. A riposo espelle circa 70 mL per battito da un volume telediastolico di circa 120 mL.',
      'Il muscolo papillare anterolaterale ha spesso una doppia irrorazione (discendente anteriore e circonflessa), mentre il posteromediale dipende di solito da un solo vaso: per questo è più esposto a rottura negli infarti inferiori.',
    ],
    misconceptions: [
      {
        wrong: 'Il ventricolo sinistro contiene più sangue del destro perché è più spesso.',
        right:
          'I due ventricoli espellono in media la stessa gittata sistolica; lo spessore riflette la pressione da generare, non il volume.',
      },
    ],
    clinical:
      'L’ipertrofia ventricolare sinistra è la risposta all’aumento cronico del postcarico (ipertensione, stenosi aortica).',
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 9')],
  }),
  card({
    id: 'card.right_ventricle',
    topicId: 'cv.heart.right_ventricle',
    title: 'Ventricolo destro',
    summary:
      'Pompa a bassa pressione verso il circolo polmonare; forma la maggior parte della faccia anteriore del cuore.',
    keyPoints: [
      'Genera pressioni sistoliche di circa 25 mmHg perché le resistenze polmonari sono basse.',
      'Ha la forma di una mezzaluna avvolta attorno al ventricolo sinistro.',
      'La trabecola settomarginale (banda moderatrice) porta la branca destra al muscolo papillare anteriore.',
      'Il tratto di efflusso liscio (infundibolo o cono arterioso) conduce alla valvola polmonare.',
    ],
    body: [
      'Il ventricolo destro riceve sangue dall’atrio destro attraverso la tricuspide e lo spinge nel tronco polmonare. La sua parete sottile lo rende sensibile agli aumenti acuti del postcarico, come nell’embolia polmonare massiva.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 9')],
  }),
  card({
    id: 'card.left_atrium',
    topicId: 'cv.heart.left_atrium',
    title: 'Atrio sinistro',
    summary: 'Riceve sangue ossigenato dalle vene polmonari; è la camera più posteriore, in rapporto con l’esofago.',
    keyPoints: [
      'Di norma riceve quattro vene polmonari, due per lato.',
      'Forma la maggior parte della base del cuore.',
      'Posteriormente è in rapporto con l’esofago: per questo l’ecocardiografia transesofagea lo visualizza molto bene.',
      'L’auricola sinistra è la sede tipica dei trombi nella fibrillazione atriale.',
    ],
    body: [
      'In diastole l’atrio sinistro funziona prima come condotto (riempimento rapido passivo) e poi come pompa (sistole atriale), che a riposo aggiunge una quota minore del riempimento ventricolare ma diventa importante quando la frequenza aumenta o il ventricolo è rigido.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 9')],
  }),
  card({
    id: 'card.right_atrium',
    topicId: 'cv.heart.right_atrium',
    title: 'Atrio destro',
    summary: 'Riceve il sangue venoso sistemico e contiene il nodo senoatriale e il nodo atrioventricolare.',
    keyPoints: [
      'Vi sboccano la vena cava superiore, la vena cava inferiore e il seno coronarico.',
      'La cresta terminale separa la parte con muscoli pettinati da quella a parete liscia (seno delle vene cave).',
      'Il nodo senoatriale si trova presso lo sbocco della vena cava superiore, all’estremità superiore della cresta terminale.',
      'Il nodo atrioventricolare si trova nel triangolo di Koch, vicino all’orifizio del seno coronarico.',
    ],
    body: [
      'Sul setto interatriale, lato destro, si riconosce la fossa ovale, residuo del forame ovale fetale. La pressione media nell’atrio destro (circa 0–5 mmHg) corrisponde in pratica alla pressione venosa centrale.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), TA],
  }),
  card({
    id: 'card.mitral_valve',
    topicId: 'cv.heart.mitral_valve',
    title: 'Valvola mitrale',
    summary:
      'Valvola atrioventricolare sinistra a due lembi; si apre in diastole e si chiude all’inizio della sistole ventricolare.',
    keyPoints: [
      'Ha un lembo anteriore (in continuità fibrosa con la valvola aortica) e un lembo posteriore.',
      'Le corde tendinee collegano i lembi ai muscoli papillari anterolaterale e posteromediale.',
      'Si chiude quando la pressione ventricolare supera quella atriale: la chiusura contribuisce al primo tono (S1).',
      'Si apre alla fine del rilasciamento isovolumetrico, quando la pressione ventricolare scende sotto quella atriale.',
    ],
    body: [
      'Le valvole cardiache sono passive: si muovono per differenza di pressione. I muscoli papillari non aprono la valvola; contraendosi in sistole tengono tese le corde tendinee ed evitano che i lembi si rovescino (prolasso) nell’atrio.',
      'Il focolaio di auscultazione mitralico corrisponde all’apice cardiaco.',
    ],
    misconceptions: [
      {
        wrong: 'I muscoli papillari si contraggono per chiudere la mitrale.',
        right:
          'La mitrale si chiude per l’inversione del gradiente pressorio; i papillari impediscono il prolasso dei lembi.',
      },
    ],
    clinical:
      'L’insufficienza mitralica acuta da rottura di muscolo papillare è una complicanza meccanica dell’infarto e causa edema polmonare improvviso.',
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 9'), { sourceId: 'src.esc_valve_2021' }],
  }),
  card({
    id: 'card.tricuspid_valve',
    topicId: 'cv.heart.tricuspid_valve',
    title: 'Valvola tricuspide',
    summary: 'Valvola atrioventricolare destra con tre lembi: anteriore, posteriore e settale.',
    keyPoints: [
      'È la valvola atrioventricolare destra, tra atrio e ventricolo destro.',
      'I lembi sono ancorati ai muscoli papillari anteriore, posteriore e settale.',
      'Si chiude insieme alla mitrale all’inizio della sistole (componente del primo tono).',
    ],
    body: [
      'Il lembo settale è in rapporto con la porzione membranacea del setto e con il percorso del fascio di His; per questo la chirurgia e gli interventi percutanei sulla tricuspide possono interferire con la conduzione.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), TA],
  }),
  card({
    id: 'card.aortic_valve',
    topicId: 'cv.heart.aortic_valve',
    title: 'Valvola aortica',
    summary:
      'Valvola semilunare a tre cuspidi; si apre quando la pressione ventricolare supera quella aortica e si chiude alla fine dell’eiezione.',
    keyPoints: [
      'Ha tre cuspidi: coronarica destra, coronarica sinistra e non coronarica.',
      'Dai seni aortici destro e sinistro originano le arterie coronarie.',
      'Si apre alla fine della contrazione isovolumetrica e si chiude all’inizio del rilasciamento isovolumetrico.',
      'La sua chiusura produce la componente aortica del secondo tono (A2) e l’incisura dicrota della curva aortica.',
    ],
    body: [
      'Alla fine dell’eiezione il flusso rallenta e si inverte per un istante: un piccolo volume torna verso il ventricolo e chiude le cuspidi. L’arresto brusco di questo reflusso e il rimbalzo elastico della parete aortica producono l’incisura dicrota.',
      'Il focolaio aortico si ausculta al II spazio intercostale destro, lungo il margine sternale.',
    ],
    clinical:
      'Nella stenosi aortica il ventricolo deve generare una pressione molto più alta di quella aortica: compare un gradiente sistolico ventricolo-aorta e, nel tempo, ipertrofia concentrica.',
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 9'), G('cap. 23')],
  }),
  card({
    id: 'card.pulmonary_valve',
    topicId: 'cv.heart.pulmonary_valve',
    title: 'Valvola polmonare',
    summary: 'Valvola semilunare a tre cuspidi all’uscita del ventricolo destro.',
    keyPoints: [
      'Separa l’infundibolo del ventricolo destro dal tronco polmonare.',
      'Si chiude poco dopo la valvola aortica: la componente P2 del secondo tono segue A2.',
      'In inspirazione lo sdoppiamento fisiologico di S2 aumenta perché P2 si ritarda.',
    ],
    body: [
      'Il focolaio polmonare si ausculta al II spazio intercostale sinistro. Lo sdoppiamento fisiologico del secondo tono è il riferimento per riconoscere gli sdoppiamenti patologici (fisso, paradosso).',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 23')],
  }),
  card({
    id: 'card.papillary_muscles',
    topicId: 'cv.heart.papillary_muscles',
    title: 'Muscoli papillari',
    summary: 'Proiezioni muscolari dei ventricoli che tendono le corde tendinee in sistole.',
    keyPoints: [
      'Nel ventricolo sinistro: anterolaterale e posteromediale.',
      'Nel ventricolo destro: anteriore, posteriore e settale.',
      'Si contraggono con il ventricolo e impediscono il prolasso dei lembi atrioventricolari.',
    ],
    body: [
      'Il muscolo papillare posteromediale riceve di solito sangue da un solo vaso (la discendente posteriore), mentre l’anterolaterale ha spesso una doppia irrorazione: la differenza spiega perché la rottura papillare è più frequente negli infarti inferiori.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), { sourceId: 'src.hra_heart' }],
  }),
  card({
    id: 'card.interventricular_septum',
    topicId: 'cv.heart.interventricular_septum',
    title: 'Setto interventricolare',
    summary: 'Parete muscolare (con una piccola porzione membranacea in alto) tra i due ventricoli.',
    keyPoints: [
      'La porzione muscolare costituisce la maggior parte del setto; la membranacea è sottile e vicina alle valvole aortica e tricuspide.',
      'Contiene il fascio di His e l’origine delle branche destra e sinistra.',
      'I due terzi anteriori sono irrorati dai rami settali della discendente anteriore; il terzo posteriore dalla discendente posteriore.',
    ],
    body: [
      'Funzionalmente il setto appartiene soprattutto al ventricolo sinistro e partecipa attivamente alla sua contrazione. I difetti del setto interventricolare sono le cardiopatie congenite più comuni.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  card({
    id: 'card.coronary',
    topicId: 'cv.coronary',
    title: 'Circolazione coronarica',
    summary:
      'Due coronarie originano dai seni aortici e decorrono nei solchi del cuore; le vene drenano nel seno coronarico.',
    keyPoints: [
      'Coronaria sinistra (tronco comune) → discendente anteriore e circonflessa.',
      'Coronaria destra → rami per atrio e ventricolo destro, marginale acuto e, nella dominanza destra, discendente posteriore.',
      'La dominanza è definita dall’arteria che dà origine alla discendente posteriore: destra nella maggioranza delle persone.',
      'Il flusso nel ventricolo sinistro avviene soprattutto in diastole, perché in sistole i vasi intramurali sono compressi.',
    ],
    body: [
      'Ogni territorio coronarico corrisponde a un gruppo di derivazioni ECG: discendente anteriore ↔ V1–V4 (parete anteriore e setto), circonflessa ↔ I, aVL, V5–V6 (parete laterale), coronaria destra ↔ II, III, aVF (parete inferiore) nella dominanza destra.',
    ],
    clinical:
      'Questa corrispondenza permette di localizzare l’arteria colpita in uno STEMI partendo dalle derivazioni con sopraslivellamento del tratto ST.',
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 21'), ESC_ACS],
  }),
  card({
    id: 'card.lad',
    topicId: 'cv.coronary.lad',
    title: 'Arteria discendente anteriore',
    summary: 'Ramo del tronco comune sinistro che decorre nel solco interventricolare anteriore verso l’apice.',
    keyPoints: [
      'Dà rami diagonali per la parete anterolaterale e rami settali per i due terzi anteriori del setto.',
      'Irrora la parete anteriore del ventricolo sinistro e spesso l’apice.',
      'La sua occlusione prossimale mette a rischio una grande quantità di miocardio.',
      'Lo STEMI anteriore si manifesta con sopraslivellamento ST nelle derivazioni V1–V4.',
    ],
    body: [
      'Poiché i rami settali irrorano anche il fascio di His e le branche, un infarto anteriore esteso può complicarsi con blocchi di branca o blocchi atrioventricolari infranodali.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), ESC_ACS],
  }),
  card({
    id: 'card.rca',
    topicId: 'cv.coronary.rca',
    title: 'Arteria coronaria destra',
    summary: 'Origina dal seno aortico destro e decorre nel solco atrioventricolare destro.',
    keyPoints: [
      'Dà l’arteria del nodo senoatriale nella maggioranza dei casi e, nella dominanza destra, l’arteria del nodo atrioventricolare.',
      'Il ramo marginale acuto irrora la parete libera del ventricolo destro.',
      'Nella dominanza destra continua come discendente posteriore nel solco interventricolare posteriore.',
    ],
    body: [
      'Un’occlusione della coronaria destra provoca tipicamente un infarto inferiore (ST sopraslivellato in II, III, aVF) e può causare bradicardia o blocco atrioventricolare per ischemia del nodo AV, oltre a infarto del ventricolo destro.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), ESC_ACS],
  }),
  card({
    id: 'card.lcx',
    topicId: 'cv.coronary.lcx',
    title: 'Arteria circonflessa',
    summary:
      'Ramo del tronco comune sinistro che decorre nel solco atrioventricolare sinistro verso la faccia posteriore.',
    keyPoints: [
      'Dà rami marginali ottusi per la parete laterale del ventricolo sinistro.',
      'Nella dominanza sinistra dà origine alla discendente posteriore.',
      'Le occlusioni della circonflessa possono dare alterazioni ECG poco evidenti nelle derivazioni standard.',
    ],
    body: [
      'Gli infarti posteriori da circonflessa si vedono spesso come sottoslivellamento ST in V1–V3 (immagine speculare): le derivazioni posteriori V7–V9 aiutano a riconoscerli.',
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), ESC_ACS],
  }),
  card({
    id: 'card.conduction',
    topicId: 'cv.conduction',
    title: 'Sistema di conduzione',
    summary:
      'L’impulso nasce nel nodo senoatriale, rallenta nel nodo atrioventricolare e si distribuisce rapidamente ai ventricoli tramite His, branche e Purkinje.',
    keyPoints: [
      'Nodo SA: segnapassi fisiologico (circa 60–100 impulsi al minuto a riposo).',
      'Nodo AV: ritardo di circa un decimo di secondo che permette alla sistole atriale di completare il riempimento.',
      'Il fascio di His è l’unica via normale attraverso lo scheletro fibroso isolante.',
      'Le fibre di Purkinje conducono a 1,5–4 m/s e attivano i ventricoli quasi simultaneamente, dall’endocardio all’epicardio e dall’apice alla base.',
    ],
    body: [
      'Ogni tessuto del sistema di conduzione ha una frequenza intrinseca decrescente: nodo SA più veloce, poi nodo AV (40–60/min) e Purkinje (15–40/min). Il ritmo è imposto dal segnapassi più rapido; se il nodo SA si ferma, prende il comando un segnapassi a valle.',
      'L’attivazione elettrica precede sempre quella meccanica: l’onda P precede la sistole atriale, il complesso QRS precede la contrazione ventricolare.',
    ],
    misconceptions: [
      {
        wrong: 'Il ritardo nel nodo AV è un difetto della conduzione.',
        right: 'È fisiologico e necessario: lascia il tempo agli atri di contrarsi prima dei ventricoli.',
      },
    ],
    sources: [G('cap. 10'), GRAY('cap. 3, Torace: cuore')],
  }),
  card({
    id: 'card.sa_node',
    topicId: 'cv.conduction.sa_node',
    title: 'Nodo senoatriale',
    summary:
      'Gruppo di cellule specializzate nella parete dell’atrio destro, presso lo sbocco della vena cava superiore.',
    keyPoints: [
      'Le sue cellule non hanno un potenziale di riposo stabile: si depolarizzano spontaneamente in diastole.',
      'Il simpatico aumenta la pendenza della depolarizzazione diastolica (frequenza più alta); il vago la riduce.',
      'È irrorato dall’arteria del nodo senoatriale, ramo della coronaria destra nella maggioranza dei casi.',
    ],
    body: [
      'Il nodo SA genera il ritmo sinusale. Sull’ECG la sua attività non si vede direttamente: si vede l’onda P, cioè la depolarizzazione atriale che ne deriva.',
    ],
    sources: [G('cap. 10'), GRAY('cap. 3, Torace: cuore')],
  }),
  card({
    id: 'card.av_node',
    topicId: 'cv.conduction.av_node',
    title: 'Nodo atrioventricolare',
    summary: 'Struttura nel triangolo di Koch che rallenta l’impulso tra atri e ventricoli.',
    keyPoints: [
      'Il triangolo di Koch è delimitato dal tendine di Todaro, dall’inserzione del lembo settale della tricuspide e dall’orifizio del seno coronarico.',
      'La conduzione lenta nel nodo AV è la componente principale dell’intervallo PR.',
      'Protegge i ventricoli da frequenze atriali molto elevate (per esempio nella fibrillazione atriale).',
    ],
    body: [
      'Un intervallo PR superiore a 0,20 secondi indica un blocco atrioventricolare di primo grado: ogni impulso passa, ma con ritardo.',
    ],
    sources: [G('cap. 10'), G('cap. 13')],
  }),

  /* ─────────────── Physiology ─────────────── */
  card({
    id: 'card.cardiac_cycle',
    topicId: 'cv.physio.cardiac_cycle',
    title: 'Il ciclo cardiaco in sette fasi',
    summary:
      'Ogni battito alterna sistole e diastole; le fasi si riconoscono dallo stato delle valvole atrioventricolari e semilunari.',
    keyPoints: [
      'Contrazione isovolumetrica: valvole AV chiuse (S1) e semilunari chiuse; la pressione sale a volume costante.',
      'Eiezione rapida ed eiezione ridotta: semilunari aperte, AV chiuse; il volume ventricolare scende.',
      'Rilasciamento isovolumetrico: tutte le valvole chiuse (S2 all’inizio); la pressione scende a volume costante.',
      'Riempimento rapido, diastasi e sistole atriale: AV aperte, semilunari chiuse; il ventricolo si riempie.',
      'Quando la frequenza aumenta si accorcia soprattutto la diastole, e per prima la diastasi.',
    ],
    body: [
      'Le valvole si aprono e si chiudono solo per differenze di pressione. La mitrale si chiude quando la pressione ventricolare supera quella atriale; l’aortica si apre quando la pressione ventricolare supera quella aortica (circa 80 mmHg a riposo) e si chiude quando, alla fine dell’eiezione, il flusso si inverte brevemente.',
      'A 72 battiti al minuto un ciclo dura circa 0,83 secondi: la sistole ventricolare circa un terzo, la diastole circa due terzi. A riposo il ventricolo si riempie soprattutto nel riempimento rapido; la sistole atriale aggiunge una quota minore, più importante ad alta frequenza o con un ventricolo rigido.',
      'In HeartLab il ciclo è calcolato da un modello fisiologico: puoi fermarlo in ogni fase e vedere insieme valvole, pressioni, volume ed ECG.',
    ],
    misconceptions: [
      {
        wrong: 'Durante la contrazione isovolumetrica il sangue esce già dal ventricolo.',
        right:
          'Tutte le valvole sono chiuse: la pressione sale ma il volume resta costante finché non si apre la valvola aortica.',
      },
      {
        wrong: 'La sistole atriale è la fase principale del riempimento ventricolare.',
        right:
          'A riposo la maggior parte del riempimento avviene nella fase di riempimento rapido, prima della sistole atriale.',
      },
    ],
    sources: [G('cap. 9'), { sourceId: 'src.boron3', locator: 'cap. 21' }],
  }),
  card({
    id: 'card.wiggers',
    topicId: 'cv.physio.wiggers',
    title: 'Diagramma di Wiggers',
    summary:
      'Mette sullo stesso asse dei tempi pressioni (aorta, ventricolo, atrio), volume ventricolare, ECG e toni cardiaci.',
    keyPoints: [
      'Gli incroci tra le curve di pressione segnano l’apertura e la chiusura delle valvole.',
      'L’onda a della pressione atriale corrisponde alla sistole atriale; l’onda c al rigonfiamento della valvola AV nella contrazione isovolumetrica; l’onda v al riempimento atriale durante la sistole ventricolare.',
      'L’incisura dicrota della pressione aortica coincide con la chiusura della valvola aortica e con S2.',
      'Il complesso QRS precede la contrazione ventricolare; l’onda T precede la fine dell’eiezione.',
    ],
    body: [
      'Il modo più efficace di studiarlo è seguire una linea verticale alla volta: in ogni istante chiediti quali valvole sono aperte, dove sta andando il sangue e quale evento elettrico è appena avvenuto.',
    ],
    sources: [G('cap. 9')],
  }),
  card({
    id: 'card.pv_loop',
    topicId: 'cv.physio.pv_loop',
    title: 'Loop pressione-volume',
    summary:
      'Il ventricolo sinistro percorre in ogni battito un ciclo antiorario nel piano pressione-volume; l’area racchiusa è il lavoro sistolico.',
    keyPoints: [
      'Lato destro verticale: contrazione isovolumetrica, al volume telediastolico.',
      'Lato superiore: eiezione; lato sinistro verticale: rilasciamento isovolumetrico, al volume telesistolico.',
      'Lato inferiore: riempimento lungo la curva telediastolica passiva.',
      'La larghezza del loop è la gittata sistolica; la pendenza della relazione telesistolica (Emax) indica la contrattilità.',
    ],
    body: [
      'Aumentare il precarico allarga il loop verso destra; aumentare il postcarico lo rende più alto e più stretto (volume telesistolico maggiore); aumentare la contrattilità sposta il punto telesistolico verso sinistra lungo una relazione più ripida.',
      'Nell’insufficienza mitralica il loop perde il lato isovolumetrico destro, perché il sangue torna in atrio già all’inizio della sistole.',
    ],
    sources: [G('cap. 9'), { sourceId: 'src.boron3', locator: 'cap. 22' }],
  }),
  card({
    id: 'card.heart_sounds',
    topicId: 'cv.physio.heart_sounds',
    title: 'Toni cardiaci',
    summary:
      'S1 segna l’inizio della sistole (chiusura delle AV), S2 la fine dell’eiezione (chiusura delle semilunari).',
    keyPoints: [
      'S1: chiusura di mitrale e tricuspide, all’inizio della contrazione isovolumetrica.',
      'S2: chiusura di aortica (A2) e polmonare (P2), all’inizio del rilasciamento isovolumetrico.',
      'S3: nel riempimento rapido; può essere normale nei giovani, patologico nell’adulto con scompenso.',
      'S4: durante la sistole atriale contro un ventricolo rigido.',
    ],
    body: [
      'I toni non sono il rumore dei lembi che sbattono: nascono dalle vibrazioni di valvole, sangue e pareti quando il flusso viene arrestato bruscamente.',
    ],
    sources: [G('cap. 23'), { sourceId: 'src.bates13', locator: 'cap. 9' }],
  }),
  card({
    id: 'card.stroke_volume',
    topicId: 'cv.physio.stroke_volume',
    title: 'Gittata sistolica e frazione di eiezione',
    summary:
      'La gittata sistolica è il volume espulso per battito; la frazione di eiezione è la quota del volume telediastolico che viene espulsa.',
    keyPoints: [
      'Gittata sistolica = volume telediastolico − volume telesistolico (circa 120 − 50 = 70 mL a riposo).',
      'Frazione di eiezione = gittata sistolica / volume telediastolico (normale circa 55–70%).',
      'Determinanti: precarico, postcarico e contrattilità.',
    ],
    body: [
      'La frazione di eiezione classifica lo scompenso secondo le linee guida ESC 2026: ridotta (< 50%) o conservata (≥ 50%). La fascia «lievemente ridotta» (41–49%) delle linee guida 2021 è stata abolita.',
    ],
    sources: [G('cap. 9'), HF26],
  }),
  card({
    id: 'card.cardiac_output',
    topicId: 'cv.physio.cardiac_output',
    title: 'Gittata cardiaca',
    summary: 'Volume di sangue pompato da ciascun ventricolo in un minuto: frequenza × gittata sistolica.',
    keyPoints: [
      'A riposo nell’adulto è di circa 5 L/min (per esempio 70 battiti × 70 mL).',
      'Nel lungo periodo è uguale al ritorno venoso: il cuore pompa ciò che riceve.',
      'L’indice cardiaco la normalizza per la superficie corporea.',
    ],
    body: [
      'Aumentare la frequenza aumenta la gittata cardiaca solo finché il riempimento non si riduce troppo: a frequenze molto alte la diastole si accorcia e la gittata sistolica cade.',
    ],
    sources: [G('cap. 20')],
  }),
  card({
    id: 'card.preload',
    topicId: 'cv.physio.preload',
    title: 'Precarico',
    summary: 'Lo stiramento delle fibre ventricolari a fine diastole, stimato in pratica dal volume telediastolico.',
    keyPoints: [
      'Dipende soprattutto dal ritorno venoso e dalla durata della diastole.',
      'Aumenta con l’infusione di liquidi e il decubito supino; diminuisce con emorragia, disidratazione, venodilatazione.',
      'Attraverso il meccanismo di Frank–Starling un precarico maggiore produce una gittata maggiore.',
    ],
    body: [
      'Pressione e volume telediastolici non sono la stessa cosa: un ventricolo rigido può avere pressione alta con volume normale. Per questo la pressione di riempimento è solo un indice indiretto del precarico.',
    ],
    sources: [G('cap. 9'), G('cap. 20')],
  }),
  card({
    id: 'card.afterload',
    topicId: 'cv.physio.afterload',
    title: 'Postcarico',
    summary: 'Il carico che il ventricolo deve vincere per espellere il sangue.',
    keyPoints: [
      'Per il ventricolo sinistro dipende da pressione aortica, resistenze periferiche, rigidità arteriosa e da un’eventuale stenosi aortica.',
      'Un postcarico maggiore aumenta il volume telesistolico e riduce la gittata sistolica, a parità di contrattilità.',
      'Nel tempo, un postcarico elevato provoca ipertrofia concentrica.',
    ],
    body: [
      'Secondo la legge di Laplace la tensione di parete è proporzionale a pressione × raggio / spessore: l’ipertrofia aumenta lo spessore e riduce la tensione per unità di parete.',
    ],
    sources: [G('cap. 9'), { sourceId: 'src.boron3', locator: 'cap. 22' }],
  }),
  card({
    id: 'card.contractility',
    topicId: 'cv.physio.contractility',
    title: 'Contrattilità',
    summary: 'La capacità intrinseca del miocardio di generare forza, indipendente da precarico e postcarico.',
    keyPoints: [
      'Aumenta con la stimolazione simpatica (recettori β1) e con farmaci inotropi positivi.',
      'Diminuisce con ischemia, perdita di miocardio, farmaci inotropi negativi.',
      'Nel loop pressione-volume corrisponde alla pendenza della relazione telesistolica (Emax).',
    ],
    body: [
      'Il meccanismo cellulare passa per il calcio: più calcio disponibile per la troponina C (per esempio per fosforilazione dei canali di tipo L e del fosfolambano) significa più ponti actina-miosina attivi.',
    ],
    sources: [G('cap. 9'), { sourceId: 'src.katzung15', locator: 'cap. 13' }],
  }),
  card({
    id: 'card.frank_starling',
    topicId: 'cv.physio.frank_starling',
    title: 'Meccanismo di Frank–Starling',
    summary: 'Entro limiti fisiologici, se il ventricolo si riempie di più si contrae con più forza ed espelle di più.',
    keyPoints: [
      'È un meccanismo intrinseco del cuore: funziona anche nel cuore denervato.',
      'La base cellulare è l’aumento della sensibilità al calcio dei miofilamenti quando il sarcomero è stirato.',
      'Mantiene uguali le gittate dei due ventricoli battito dopo battito.',
    ],
    body: [
      'La curva di Frank–Starling mette in relazione il riempimento (volume o pressione telediastolica) con la gittata o il lavoro sistolico. Inotropi positivi spostano la curva verso l’alto; lo scompenso sistolico la abbassa e la appiattisce.',
    ],
    misconceptions: [
      {
        wrong: 'Il meccanismo di Frank–Starling funziona solo grazie al sistema nervoso simpatico.',
        right: 'È intrinseco al miocardio; il simpatico agisce soprattutto sulla contrattilità, spostando la curva.',
      },
    ],
    sources: [G('cap. 9'), { sourceId: 'src.boron3', locator: 'cap. 22' }],
  }),
  card({
    id: 'card.windkessel',
    topicId: 'cv.physio.windkessel',
    title: 'Compliance arteriosa ed effetto Windkessel',
    summary:
      'L’aorta elastica si distende in sistole e restituisce sangue in diastole, rendendo continuo il flusso periferico.',
    keyPoints: [
      'La compliance è la variazione di volume per variazione di pressione (ΔV/ΔP).',
      'Con l’età la rigidità aortica aumenta: la pressione sistolica e la differenziale crescono.',
      'Senza compliance il flusso periferico sarebbe intermittente come l’eiezione.',
    ],
    body: [
      'Il modello di HeartLab rappresenta questo comportamento con compliance arteriose, una resistenza periferica e l’inerzia della colonna di sangue: abbastanza per riprodurre le curve principali, non i fenomeni d’onda dettagliati.',
    ],
    sources: [G('cap. 15'), { sourceId: 'src.stergiopulos1996' }],
  }),
  card({
    id: 'card.blood_pressure',
    topicId: 'cv.physio.blood_pressure',
    title: 'Pressione arteriosa',
    summary: 'La pressione arteriosa media è il prodotto di gittata cardiaca e resistenze periferiche totali.',
    keyPoints: [
      'Pressione media ≈ diastolica + un terzo della differenziale, a frequenze normali.',
      'La differenziale (sistolica − diastolica) dipende soprattutto da gittata sistolica e compliance arteriosa.',
      'Il controllo rapido è nervoso (baroriflesso); quello a lungo termine è renale e ormonale.',
    ],
    body: [
      'Pressione media = gittata cardiaca × resistenze periferiche totali (più la pressione venosa centrale, piccola). Per questo farmaci e condizioni che modificano gittata o resistenze cambiano la pressione in modo prevedibile.',
    ],
    sources: [G('cap. 14'), G('cap. 18')],
  }),
  card({
    id: 'card.coronary_flow',
    topicId: 'cv.physio.coronary_flow',
    title: 'Flusso coronarico',
    summary: 'Il miocardio estrae già moltissimo ossigeno a riposo: per aumentare l’apporto deve aumentare il flusso.',
    keyPoints: [
      'A riposo il flusso coronarico è circa il 4–5% della gittata cardiaca.',
      'Nel ventricolo sinistro il flusso avviene soprattutto in diastole; il subendocardio è lo strato più vulnerabile.',
      'La regolazione è prevalentemente metabolica (adenosina e altri metaboliti, ossido nitrico).',
      'La tachicardia accorcia la diastole e quindi il tempo di perfusione.',
    ],
    body: [
      'Il consumo miocardico di ossigeno cresce con frequenza, tensione di parete e contrattilità: sono i bersagli dei farmaci antianginosi (beta-bloccanti, nitrati).',
    ],
    sources: [G('cap. 21')],
  }),
  card({
    id: 'card.excitation_contraction',
    topicId: 'cv.cell.excitation_contraction',
    title: 'Accoppiamento eccitazione-contrazione',
    summary:
      'Il potenziale d’azione apre i canali del calcio di tipo L; il calcio entrato libera altro calcio dal reticolo sarcoplasmatico.',
    keyPoints: [
      'Rilascio di calcio indotto dal calcio: canali di tipo L → recettori rianodinici (RyR2).',
      'Il calcio si lega alla troponina C e libera i siti di legame dell’actina per la miosina.',
      'Il rilasciamento richiede la ricaptazione del calcio (SERCA2a, regolata dal fosfolambano) e la sua espulsione (scambiatore Na+/Ca2+).',
    ],
    body: [
      'Il rilasciamento è un processo attivo che consuma ATP: per questo l’ischemia altera precocemente anche la diastole, non solo la contrazione.',
    ],
    sources: [G('cap. 9'), { sourceId: 'src.boron3', locator: 'cap. 22' }],
  }),
  card({
    id: 'card.ventricular_ap',
    topicId: 'cv.ep.ventricular_ap',
    title: 'Potenziale d’azione ventricolare',
    summary: 'Un potenziale d’azione lungo, con plateau, che impedisce la tetanizzazione del cuore.',
    keyPoints: [
      'Fase 0: depolarizzazione rapida per ingresso di sodio.',
      'Fase 1: ripolarizzazione iniziale (corrente transitoria di potassio).',
      'Fase 2: plateau, equilibrio tra ingresso di calcio (tipo L) e uscita di potassio.',
      'Fase 3: ripolarizzazione rapida per uscita di potassio; fase 4: riposo intorno a −90 mV.',
    ],
    body: [
      'Il lungo periodo refrattario, che dura quasi quanto la contrazione, impedisce che un nuovo stimolo produca una contrazione tetanica: il cuore deve rilasciarsi per riempirsi.',
    ],
    sources: [G('cap. 10')],
  }),
  card({
    id: 'card.pacemaker_ap',
    topicId: 'cv.ep.pacemaker_ap',
    title: 'Potenziale pacemaker',
    summary:
      'Le cellule del nodo SA si depolarizzano lentamente in diastole fino alla soglia, senza potenziale di riposo stabile.',
    keyPoints: [
      'La depolarizzazione diastolica è sostenuta dalla corrente "funny" (If, canali HCN) e da correnti del calcio.',
      'La fase di salita è dovuta soprattutto al calcio (non al sodio rapido).',
      'Simpatico e vago modificano la pendenza della fase 4 e quindi la frequenza.',
    ],
    body: [
      'L’ivabradina, che inibisce la corrente If, riduce la frequenza senza ridurre la contrattilità: un esempio di come il meccanismo cellulare diventa un bersaglio farmacologico.',
    ],
    sources: [G('cap. 10'), { sourceId: 'src.katzung15', locator: 'cap. 13' }],
  }),
  card({
    id: 'card.refractoriness',
    topicId: 'cv.ep.refractoriness',
    title: 'Periodo refrattario',
    summary:
      'Finché i canali del sodio non si sono recuperati dall’inattivazione, un nuovo stimolo non produce un potenziale d’azione propagato.',
    keyPoints: [
      'Il periodo refrattario assoluto copre la fase 0, il plateau e gran parte della fase 3: nessuno stimolo, per quanto forte, produce una risposta.',
      'Nel periodo refrattario relativo che segue, uno stimolo più forte del normale può dare un potenziale d’azione, ma con salita più lenta e conduzione più lenta.',
      'Il periodo refrattario efficace finisce vicino alla fine della ripolarizzazione: è questa quasi coincidenza che impedisce al cuore di tetanizzarsi.',
      'Dove il recupero dei canali è lento, come nel tessuto nodale, nell’ischemia e nell’iperkaliemia, la refrattarietà si prolunga oltre la fine della ripolarizzazione.',
    ],
    body: [
      'La refrattarietà non è una proprietà a sé: è la conseguenza di come si recuperano i canali del sodio, che esistono in tre stati (chiuso disponibile, aperto, inattivato) e tornano disponibili solo quando la membrana si è ripolarizzata.',
      'Tutto ciò che allunga la ripolarizzazione allunga anche il periodo refrattario, e questo è insieme il meccanismo antiaritmico dei farmaci di classe III e il loro rischio: un periodo refrattario disomogeneo fra zone vicine del miocardio è il terreno su cui nasce il rientro.',
    ],
    misconceptions: [
      {
        wrong: 'Il periodo refrattario finisce quando finisce il potenziale d’azione.',
        right:
          'Finisce vicino a quel momento, ma non necessariamente con esso: nel nodo atrioventricolare, nell’ischemia e nell’iperkaliemia il recupero dei canali del sodio è così lento che la cellula resta refrattaria anche dopo essersi ripolarizzata.',
      },
    ],
    sources: [{ sourceId: 'src.guyton14' }, { sourceId: 'src.boron3' }],
  }),
  card({
    id: 'card.antiarrhythmic_classes',
    topicId: 'cv.pharm.antiarrhythmics',
    title: 'Antiaritmici: le classi di Vaughan Williams',
    summary:
      'Quattro classi, quattro bersagli: il canale del sodio, il recettore beta, le correnti di potassio e il canale del calcio.',
    keyPoints: [
      'Classe I: bloccanti del canale del sodio, cioè della fase 0. Si suddividono per l’effetto sulla ripolarizzazione: Ia la allunga, Ib la accorcia, Ic la lascia quasi invariata ma rallenta molto la conduzione.',
      'Classe II: beta-bloccanti. Agiscono sul nodo del seno e su quello atrioventricolare riducendo l’effetto del tono simpatico.',
      'Classe III: bloccanti delle correnti di potassio, soprattutto I_Kr. Allungano il potenziale d’azione e il periodo refrattario.',
      'Classe IV: calcio-antagonisti non diidropiridinici, verapamil e diltiazem. Rallentano il nodo del seno e quello atrioventricolare, dove la salita del potenziale è fatta dal calcio.',
    ],
    body: [
      'La classificazione descrive il bersaglio molecolare, non l’uso clinico: l’amiodarone ha proprietà di tutte e quattro le classi, e farmaci della stessa classe possono avere indicazioni diverse.',
      'I bloccanti del sodio si legano di più quando il canale è aperto o inattivato, cioè a frequenze alte e nel tessuto depolarizzato: è la dipendenza dall’uso, il motivo per cui questi farmaci agiscono più sul tessuto malato o tachicardico che su quello sano a riposo.',
      'L’ivabradina non rientra nelle quattro classi: blocca la corrente I_f del nodo del seno e riduce la frequenza senza toccare la contrattilità né la conduzione.',
    ],
    misconceptions: [
      {
        wrong: 'Un farmaco antiaritmico riduce il rischio di aritmia, quindi di morte aritmica.',
        right:
          'Non necessariamente: tutti gli antiaritmici possono essere anche proaritmici. Allungare il periodo refrattario in modo disomogeneo o rallentare la conduzione può creare il substrato di un’aritmia invece di prevenirla.',
      },
    ],
    sources: [{ sourceId: 'src.katzung15' }, { sourceId: 'src.guyton14' }],
  }),
  card({
    id: 'card.ecg_basics',
    topicId: 'cv.ep.ecg_basics',
    title: 'ECG: onde e intervalli',
    summary: 'L’ECG registra in superficie la somma dei fenomeni elettrici del cuore.',
    keyPoints: [
      'Onda P: depolarizzazione atriale. Complesso QRS: depolarizzazione ventricolare. Onda T: ripolarizzazione ventricolare.',
      'Intervallo PR normale: 0,12–0,20 s. Durata del QRS normale: meno di 0,12 s.',
      'Il QT dipende dalla frequenza e va corretto (QTc).',
      'A 25 mm/s un quadratino da 1 mm vale 0,04 s; a 10 mm/mV, 1 mm vale 0,1 mV.',
    ],
    body: [
      'La ripolarizzazione atriale cade durante il QRS e di solito non si vede. Il segmento ST corrisponde al plateau ventricolare, quando tutti i cardiomiociti sono depolarizzati: per questo le sue deviazioni segnalano ischemia o lesione.',
    ],
    sources: [G('cap. 11'), G('cap. 12')],
  }),
  card({
    id: 'card.ecg_leads',
    topicId: 'cv.ep.ecg_leads',
    title: 'Derivazioni ECG e territori',
    summary: 'Dodici derivazioni guardano il cuore da punti di vista diversi sul piano frontale e orizzontale.',
    keyPoints: [
      'Periferiche (piano frontale): I, II, III, aVR, aVL, aVF.',
      'Precordiali (piano orizzontale): V1–V6.',
      'Contigue: inferiori II, III, aVF; laterali I, aVL, V5, V6; anteriori/settali V1–V4.',
    ],
    body: [
      'Un vettore di depolarizzazione che si avvicina a un elettrodo positivo dà una deflessione positiva. Le derivazioni "contigue" sono quelle che guardano la stessa regione: i criteri di STEMI richiedono alterazioni in almeno due di esse.',
    ],
    sources: [G('cap. 11'), UDMI],
  }),

  card({
    id: 'card.sinus_rhythms',
    topicId: 'cv.ep.sinus_rhythms',
    title: 'Ritmo sinusale, bradicardia e tachicardia sinusale',
    summary:
      'Il ritmo è sinusale quando ogni QRS è preceduto da un’onda P di aspetto normale, positiva in I e II e negativa in aVR, con PR costante: la frequenza dice se è normale, lento o veloce.',
    keyPoints: [
      'L’impulso nasce nel nodo seno-atriale e attiva gli atri dall’alto a destra verso il basso a sinistra: per questo l’onda P è positiva in I, II e aVF e negativa in aVR.',
      'Ogni onda P è seguita da un QRS, con PR costante tra 120 e 200 ms.',
      'Tachicardia sinusale: frequenza sopra 100 al minuto (linee guida ACC/AHA/HRS 2015).',
      'Bradicardia sinusale: sotto 50 al minuto per le linee guida ACC/AHA/HRS 2018; molti testi usano ancora la soglia di 60.',
    ],
    body: [
      'Il nodo seno-atriale ha la depolarizzazione diastolica spontanea più rapida e per questo comanda il ritmo. La sua frequenza dipende dall’equilibrio tra tono simpatico e vagale: aumenta con l’esercizio, la febbre o l’ipovolemia, diminuisce nel sonno e negli atleti allenati.',
      'Quando la frequenza sale si accorcia soprattutto la diastole: il segmento T–P si riduce e a frequenze alte l’onda P può sovrapporsi alla T del battito precedente. Si accorcia anche il QT, che per questo va corretto per la frequenza.',
    ],
    clinical:
      'Davanti a una tachicardia sinusale la prima domanda è perché: dolore, febbre, ipovolemia, ipossia, anemia e ansia sono tra le cause più comuni.',
    sources: [G('cap. 10'), G('cap. 13'), SVT15, BRADY18],
  }),
  card({
    id: 'card.atrial_fibrillation',
    topicId: 'cv.ep.atrial_fibrillation',
    title: 'Fibrillazione atriale all’ECG',
    summary:
      'Gli atri non si attivano più in modo organizzato: all’ECG mancano onde P distinte e regolari e gli intervalli R–R non seguono alcuno schema.',
    keyPoints: [
      'Nessuna onda P distinta e ripetitiva; al suo posto, a volte, onde di fibrillazione (f) irregolari, più visibili in V1 e nelle derivazioni inferiori.',
      'Intervalli R–R senza uno schema («irregolarmente irregolari»), se la conduzione atrioventricolare non è bloccata.',
      'Il QRS è di solito stretto: la conduzione nei ventricoli è normale, cambia solo il ritmo con cui arrivano gli impulsi.',
      'La diagnosi di fibrillazione atriale clinica richiede la conferma su un ECG, a 12 derivazioni o a una o più derivazioni (ESC 2024).',
    ],
    body: [
      'Nell’atrio fibrillante molti fronti d’onda girano in modo caotico, con frequenze di attivazione di diverse centinaia al minuto. Il nodo atrioventricolare ne lascia passare solo una parte, in modo irregolare: la frequenza ventricolare dipende quindi dalle sue proprietà di conduzione, dal tono autonomico e dai farmaci.',
      'Senza la sistole atriale il riempimento ventricolare perde il contributo finale, che conta di più quando la diastole è breve o il ventricolo è rigido; una risposta ventricolare rapida accorcia ancora la diastole.',
    ],
    misconceptions: [
      {
        wrong: 'Se il ritmo è irregolare, è fibrillazione atriale.',
        right:
          'Anche extrasistoli frequenti, un flutter con conduzione variabile o un blocco di Wenckebach rendono il ritmo irregolare: nella fibrillazione mancano onde P organizzate e l’irregolarità non segue alcuno schema.',
      },
    ],
    clinical:
      'In acuto il controllo della frequenza è raccomandato come terapia iniziale; l’obiettivo indicato dalle linee guida ESC 2024 è una frequenza a riposo sotto 110 al minuto (controllo «permissivo»), più stretto se i sintomi persistono.',
    sources: [AF24, G('cap. 13')],
  }),
  card({
    id: 'card.atrial_flutter',
    topicId: 'cv.ep.atrial_flutter',
    title: 'Flutter atriale tipico',
    summary:
      'Un unico circuito di rientro gira attorno all’anello della tricuspide a circa 300 giri al minuto: all’ECG compaiono onde F regolari «a dente di sega», spesso condotte ai ventricoli una ogni due.',
    keyPoints: [
      'Flutter tipico antiorario: onde F prevalentemente negative, a dente di sega, in II, III e aVF, con una deflessione positiva in V1 (ACC/AHA/HRS 2015).',
      'Frequenza atriale tipica intorno a 300 al minuto (ciclo di 200 ms); può essere più lenta con farmaci antiaritmici o cicatrici atriali.',
      'Con conduzione 2:1 la frequenza ventricolare è intorno a 150 al minuto: davanti a una tachicardia regolare a QRS stretto a 150 va cercato il flutter, perché un’onda F si nasconde spesso nel QRS o nella T.',
      'La conduzione può essere fissa (2:1, 4:1) o variabile: in quest’ultimo caso il ritmo ventricolare è irregolare e può ricordare una fibrillazione atriale.',
    ],
    body: [
      'Il circuito passa per l’istmo cavo-tricuspidale, la striscia di atrio tra la vena cava inferiore e la tricuspide: nel flutter tipico antiorario il fronte sale lungo il setto e scende lungo la parete laterale dell’atrio destro. L’istmo è il bersaglio dell’ablazione transcatetere.',
      'Nelle derivazioni inferiori le onde F si susseguono senza un tratto isoelettrico tra l’una e l’altra, a differenza delle onde P di una tachicardia atriale focale, separate da un segmento isoelettrico.',
    ],
    clinical:
      'Il rischio tromboembolico è aumentato anche nel flutter: le linee guida ESC 2024 raccomandano l’anticoagulazione orale nei pazienti con flutter a rischio tromboembolico elevato.',
    sources: [SVT15, SVT19, AF24],
  }),
  card({
    id: 'card.av_block',
    topicId: 'cv.ep.av_block',
    title: 'Blocchi atrioventricolari',
    summary:
      'Il passaggio dell’impulso dagli atri ai ventricoli può essere solo rallentato (primo grado), interrotto a intermittenza (secondo grado) o abolito del tutto (terzo grado).',
    keyPoints: [
      'Primo grado: PR oltre 200 ms con ogni P condotta; più che un blocco è un ritardo.',
      'Secondo grado Mobitz I (Wenckebach): il PR si allunga di battito in battito finché una P non è condotta; dopo la pausa il PR torna più corto.',
      'Secondo grado Mobitz II: PR costante e, all’improvviso, una P non condotta. Il blocco 2:1 si classifica a parte: con una sola P condotta per gruppo non si vede se il PR si allungherebbe.',
      'Terzo grado (completo): nessuna P è condotta; atri e ventricoli battono ciascuno al proprio ritmo, con uno scappamento giunzionale a QRS stretto o ventricolare a QRS largo.',
    ],
    body: [
      'Nel Mobitz I il blocco è di solito nel nodo atrioventricolare, la cui conduzione rallenta quando gli impulsi arrivano ravvicinati; nel Mobitz II è più spesso sotto il nodo, nel fascio di His o nelle branche, e per questo può progredire senza preavviso verso il blocco completo.',
      'Nella forma tipica del Wenckebach l’allungamento del PR è massimo tra il primo e il secondo battito e poi si riduce: gli intervalli R–R si accorciano prima della pausa, e la pausa dura meno di due intervalli P–P.',
    ],
    clinical:
      'Nel Mobitz II, nel blocco avanzato e nel blocco completo acquisiti e non dovuti a cause reversibili o fisiologiche, le linee guida ACC/AHA/HRS 2018 raccomandano il pacemaker definitivo anche senza sintomi.',
    sources: [BRADY18, G('cap. 13')],
  }),
  card({
    id: 'card.bundle_branch_block',
    topicId: 'cv.ep.bundle_branch_block',
    title: 'Blocchi di branca destra e sinistra',
    summary:
      'Quando una branca non conduce, il suo ventricolo si attiva in ritardo passando attraverso il miocardio: il QRS si allarga (almeno 120 ms nell’adulto) e prende una forma tipica in V1 e in V6.',
    keyPoints: [
      'Blocco di branca destra completo: QRS di almeno 120 ms; rsr′, rsR′ o rSR′ in V1 o V2; onda S più lunga della R, o oltre 40 ms, in I e V6; picco della R oltre 50 ms in V1.',
      'Blocco di branca sinistra completo: QRS di almeno 120 ms; R larga, slargata o con incisura in I, aVL, V5 e V6, senza onde q in I, V5 e V6; picco della R oltre 60 ms in V5 e V6.',
      'Nel blocco di sinistra il tratto ST e l’onda T sono di solito opposti al QRS: sono alterazioni secondarie, non di per sé un segno di ischemia.',
      'Con la stessa morfologia ma un QRS tra 110 e 119 ms si parla di blocco di branca incompleto (AHA/ACCF/HRS 2009).',
    ],
    body: [
      'Nel blocco di destra la prima parte del QRS è normale, perché setto e ventricolo sinistro si attivano come al solito; il ventricolo destro si attiva per ultimo, e la sua attivazione tardiva, diretta in avanti e a destra, disegna la R′ in V1 e la S larga in I e V6.',
      'Nel blocco di sinistra il setto si attiva da destra verso sinistra: per questo spariscono le piccole q settali in I, V5 e V6. Il ventricolo sinistro si attiva tardi e lentamente, da cui la R larga e con incisura nelle derivazioni laterali e la S profonda in V1–V3.',
    ],
    misconceptions: [
      {
        wrong: 'Un QRS largo è sempre un blocco di branca.',
        right:
          'Anche i battiti nati nei ventricoli (extrasistoli, tachicardia ventricolare, scappamenti) e la preeccitazione danno QRS larghi: prima di parlare di blocco di branca va cercata l’onda P che precede ogni QRS.',
      },
    ],
    clinical:
      'Il blocco di branca sinistra altera il tratto ST e rende difficile riconoscere un infarto all’ECG: va letto insieme alla clinica e confrontato con i tracciati precedenti, se ci sono.',
    sources: [IVCD, G('cap. 12')],
  }),
  card({
    id: 'card.ventricular_arrhythmias',
    topicId: 'cv.ep.ventricular_arrhythmias',
    title: 'Extrasistoli ventricolari e tachicardia ventricolare',
    summary:
      'Un battito che nasce nei ventricoli non segue le vie di conduzione: il QRS è largo e di forma insolita, non è preceduto da un’onda P propria e l’onda T è di solito opposta al QRS.',
    keyPoints: [
      'Extrasistole ventricolare: QRS prematuro e largo, senza onda P che lo preceda, seguito di solito da una pausa compensatoria completa: il nodo del seno non viene azzerato e la P che cade durante l’extrasistole non è condotta.',
      'Bigeminismo: un’extrasistole dopo ogni battito sinusale; trigeminismo: un’extrasistole dopo ogni due battiti sinusali.',
      'Tachicardia ventricolare: tre o più complessi consecutivi di origine ventricolare a frequenza superiore a 100 al minuto; sostenuta se dura oltre 30 secondi o va interrotta prima per compromissione emodinamica (AHA/ACC/HRS 2017).',
      'Sostengono la diagnosi di tachicardia ventricolare: dissociazione atrioventricolare, QRS oltre 140 ms, R monofasica in aVR, concordanza dei QRS nelle precordiali, assenza di complessi RS in tutte le precordiali.',
    ],
    body: [
      'Il fronte d’onda parte da un punto del ventricolo e si propaga lentamente da cellula a cellula invece che lungo il sistema di Purkinje: da qui il QRS largo. Anche la ripolarizzazione segue un percorso anomalo, e la T è di solito opposta al QRS.',
      'Nella tachicardia ventricolare il nodo del seno continua a battere per conto suo: si possono vedere onde P che «marciano» indipendenti dai QRS (dissociazione atrioventricolare), un indizio forte di origine ventricolare.',
    ],
    misconceptions: [
      {
        wrong: 'Una tachicardia a QRS largo ben tollerata non può essere ventricolare.',
        right:
          'La tolleranza emodinamica non dice da dove nasce la tachicardia: nell’adulto con cardiopatia strutturale la maggior parte delle tachicardie a QRS largo è ventricolare (AHA/ACC/HRS 2017).',
      },
    ],
    clinical:
      'Davanti a una tachicardia a QRS largo stabile il primo esame da fare è un ECG a 12 derivazioni durante la tachicardia (AHA/ACC/HRS 2017).',
    sources: [VA17, G('cap. 13')],
  }),

  /* ─────────────── Pathology and clinic ─────────────── */
  card({
    id: 'card.acs',
    topicId: 'cv.path.acs',
    title: 'Sindrome coronarica acuta',
    summary:
      'Spettro di quadri dovuti a ischemia miocardica acuta, di solito da rottura o erosione di placca con trombosi.',
    keyPoints: [
      'Comprende angina instabile, NSTEMI e STEMI.',
      'La distinzione iniziale si basa sull’ECG (sopraslivellamento ST persistente o no) e poi sulla troponina.',
      'Il primo ECG va eseguito e interpretato entro 10 minuti dal primo contatto medico.',
    ],
    body: [
      'Il meccanismo tipico (infarto di tipo 1) è la rottura o l’erosione di una placca aterosclerotica con trombosi sovrapposta. L’occlusione completa e persistente si associa di solito allo STEMI.',
    ],
    sources: [ESC_ACS, UDMI, { sourceId: 'src.robbins10', locator: 'cap. 12' }],
  }),
  card({
    id: 'card.myocardial_infarction',
    topicId: 'cv.path.myocardial_infarction',
    title: 'Infarto miocardico: definizione universale',
    summary: 'Danno miocardico acuto documentato dalla troponina, in presenza di evidenza clinica di ischemia.',
    keyPoints: [
      'Danno miocardico: almeno un valore di troponina sopra il 99° percentile del limite superiore di riferimento.',
      'Danno acuto: aumento e/o calo dei valori nel tempo.',
      'Serve evidenza di ischemia: sintomi, nuove alterazioni ischemiche all’ECG, onde Q patologiche, imaging, trombo all’angiografia.',
      'Tipo 1: aterotrombotico; tipo 2: squilibrio tra apporto e richiesta di ossigeno.',
    ],
    body: [
      'Una troponina elevata non equivale a infarto: anche miocarditi, embolia polmonare, scompenso, insufficienza renale possono dare danno miocardico. Il contesto clinico e la dinamica dei valori fanno la diagnosi.',
    ],
    sources: [UDMI],
  }),
  card({
    id: 'card.stemi',
    topicId: 'cv.path.stemi',
    title: 'STEMI: riconoscimento',
    summary:
      'Infarto con sopraslivellamento persistente del tratto ST, espressione tipica di occlusione coronarica acuta.',
    keyPoints: [
      'Criterio ECG: nuovo sopraslivellamento ST al punto J in almeno due derivazioni contigue.',
      'Soglie: ≥1 mm in tutte le derivazioni tranne V2–V3; in V2–V3 ≥2 mm negli uomini ≥40 anni, ≥2,5 mm negli uomini <40 anni, ≥1,5 mm nelle donne.',
      'La sede del sopraslivellamento suggerisce l’arteria colpita (per esempio V1–V4: discendente anteriore).',
      'Le alterazioni speculari (sottoslivellamento nelle derivazioni opposte) rafforzano la diagnosi.',
    ],
    body: [
      'Lo STEMI è un’emergenza tempo-dipendente: ogni minuto di ritardo nella riperfusione aumenta il miocardio perduto. Nel caso clinico del simulatore le decisioni sono valutate anche sui tempi.',
      'Il dolore toracico con sopraslivellamento ST impone comunque di considerare le alternative pericolose, in particolare la dissezione aortica, prima di farmaci antitrombotici aggressivi quando il quadro è sospetto.',
    ],
    sources: [UDMI, ESC_ACS],
  }),
  card({
    id: 'card.reperfusion',
    topicId: 'cv.clin.reperfusion',
    title: 'Riperfusione nello STEMI',
    summary:
      'L’angioplastica primaria è la strategia preferita se eseguibile in tempi brevi; altrimenti si valuta la fibrinolisi.',
    keyPoints: [
      'Angioplastica primaria (PCI) preferita se il passaggio della guida è previsto entro 120 minuti dalla diagnosi.',
      'Se la PCI non è tempestiva e non ci sono controindicazioni, fibrinolisi entro 10 minuti dalla diagnosi, poi trasferimento in un centro con emodinamica.',
      'Terapia antitrombotica: aspirina e, secondo il contesto, un inibitore P2Y12; anticoagulante parenterale durante la PCI.',
      'L’ossigeno è indicato solo se la saturazione è inferiore al 90%.',
    ],
    body: [
      'Questi punti riassumono a scopo didattico le linee guida ESC 2023 sulle sindromi coronariche acute. Non sono indicazioni per pazienti reali: dosi, controindicazioni e tempi vanno sempre verificati sulle linee guida originali.',
    ],
    sources: [ESC_ACS],
  }),
  card({
    id: 'card.troponin',
    topicId: 'cv.clin.troponin',
    title: 'Troponina cardiaca',
    summary: 'Le troponine I e T ad alta sensibilità sono i marcatori di riferimento del danno miocardico.',
    keyPoints: [
      'Sono proteine del complesso regolatore del sarcomero, specifiche del miocardio.',
      'Si usano algoritmi rapidi con prelievi ripetuti (per esempio a 0 e 1 ora) per includere o escludere l’infarto senza sopraslivellamento ST.',
      'Nello STEMI la riperfusione non deve attendere il risultato della troponina.',
    ],
    body: [
      'La diagnosi di STEMI è elettrocardiografica e clinica: aspettare la troponina ritarda la riperfusione. La troponina resta utile per la stima dell’estensione del danno e per la diagnosi negli altri quadri.',
    ],
    sources: [UDMI, ESC_ACS],
  }),
  card({
    id: 'card.chest_pain',
    topicId: 'cv.clin.chest_pain',
    title: 'Dolore toracico: approccio iniziale',
    summary: 'La priorità è riconoscere subito le cause che mettono in pericolo la vita.',
    keyPoints: [
      'ECG a 12 derivazioni entro 10 minuti dal primo contatto medico.',
      'Cause da escludere attivamente: sindrome coronarica acuta, dissezione aortica, embolia polmonare, pneumotorace iperteso, tamponamento cardiaco, rottura esofagea.',
      'Anamnesi mirata: caratteristiche del dolore, irradiazione, sintomi associati, fattori di rischio.',
      'Esame obiettivo: parametri vitali, pressione ai due arti superiori, polsi, toni e soffi, segni di scompenso.',
    ],
    body: [
      'Un dolore trafittivo irradiato al dorso, una differenza di pressione tra le braccia o un nuovo soffio diastolico aortico devono far pensare alla dissezione aortica, che cambia completamente la gestione.',
    ],
    sources: [ESC_ACS, { sourceId: 'src.bates13', locator: 'cap. 9' }],
  }),
  card({
    id: 'card.aortic_dissection',
    topicId: 'cv.path.aortic_dissection',
    title: 'Dissezione aortica',
    summary: 'Lacerazione dell’intima con passaggio di sangue nella tonaca media e formazione di un falso lume.',
    keyPoints: [
      'Dolore improvviso, molto intenso, spesso descritto come lacerante e irradiato al dorso.',
      'Possibili segni: differenza di pressione o di polso tra gli arti, soffio di insufficienza aortica, deficit neurologici.',
      'Classificazione di Stanford: tipo A coinvolge l’aorta ascendente (in genere chirurgica), tipo B no.',
      'L’angio-TC è l’esame di riferimento nel paziente stabile.',
    ],
    body: [
      'Una dissezione di tipo A può coinvolgere l’ostio della coronaria destra e simulare uno STEMI inferiore: per questo il sospetto clinico conta prima di fibrinolisi o anticoagulazione.',
    ],
    sources: [{ sourceId: 'src.robbins10', locator: 'cap. 11' }],
  }),
  card({
    id: 'card.aortic_stenosis',
    topicId: 'cv.path.aortic_stenosis',
    title: 'Stenosi aortica',
    summary: 'Restringimento dell’orifizio valvolare aortico che aumenta il postcarico del ventricolo sinistro.',
    keyPoints: [
      'Causa più frequente nell’anziano: calcificazione degenerativa della valvola.',
      'Sintomi tipici: dispnea da sforzo, angina, sincope da sforzo.',
      'Soffio sistolico eiettivo crescendo-decrescendo al focolaio aortico, irradiato ai vasi del collo; polso piccolo e tardivo.',
      'Criteri ecocardiografici di severità: velocità massima ≥4 m/s, gradiente medio ≥40 mmHg, area valvolare <1,0 cm².',
    ],
    body: [
      'Il ventricolo deve generare una pressione sistolica molto superiore a quella aortica: compare un gradiente transvalvolare. Nel tempo si sviluppa ipertrofia concentrica, con aumento del consumo di ossigeno e riduzione della riserva coronarica.',
    ],
    sources: [{ sourceId: 'src.esc_valve_2021' }, G('cap. 23')],
  }),
  card({
    id: 'card.mitral_regurgitation',
    topicId: 'cv.path.mitral_regurgitation',
    title: 'Insufficienza mitralica',
    summary: 'Reflusso di sangue dal ventricolo all’atrio sinistro durante la sistole.',
    keyPoints: [
      'Soffio olosistolico all’apice irradiato all’ascella.',
      'Forma acuta (per esempio rottura di corde o di muscolo papillare): edema polmonare improvviso.',
      'Forma cronica: dilatazione di atrio e ventricolo sinistro per sovraccarico di volume.',
    ],
    body: [
      'Nel loop pressione-volume scompare la contrazione isovolumetrica vera: il ventricolo inizia a svuotarsi in atrio prima ancora di aprire la valvola aortica, e la gittata anterograda è minore di quella totale.',
    ],
    sources: [{ sourceId: 'src.esc_valve_2021' }, G('cap. 23')],
  }),
  card({
    id: 'card.heart_failure',
    topicId: 'cv.path.heart_failure',
    title: 'Scompenso cardiaco',
    summary:
      'Sindrome clinica con sintomi e segni causati da un’anomalia del cuore che porta a pressioni intracardiache elevate o gittata inadeguata.',
    keyPoints: [
      'Classificazione ESC 2026 per frazione di eiezione: ridotta (< 50%) o conservata (≥ 50%). La fascia «lievemente ridotta» (41–49%) delle linee guida 2021 non esiste più: quei pazienti somigliano per biologia e risposta alla terapia a quelli con frazione ridotta.',
      'Sintomi: dispnea, ortopnea, dispnea parossistica notturna, astenia; segni: edemi, turgore giugulare, rantoli, terzo tono.',
      'I peptidi natriuretici (BNP, NT-proBNP) aiutano la diagnosi.',
      'Attivazione neuro-ormonale (simpatico, RAAS) inizialmente compensatoria, poi dannosa.',
      'Le linee guida 2026 descrivono la malattia in stadi, dal paziente a rischio (stadio A) allo scompenso avanzato (stadio D), e chiamano «decompensated» lo scompenso che prima si diceva «acuto».',
    ],
    body: [
      'Sulla curva di Frank–Starling lo scompenso sistolico corrisponde a una curva più bassa e più piatta: per mantenere la gittata servono pressioni di riempimento più alte, che causano congestione.',
    ],
    sources: [HF26, G('cap. 22')],
  }),
  card({
    id: 'card.pulmonary_oedema',
    topicId: 'cv.path.pulmonary_oedema',
    title: 'Edema polmonare acuto cardiogeno',
    summary:
      'Quando la pressione nei capillari polmonari supera le forze che trattengono il liquido nei vasi, il liquido passa nell’interstizio e poi negli alveoli: lo scambio dei gas peggiora e compare una dispnea grave.',
    keyPoints: [
      'Forze di Starling: la pressione idrostatica capillare spinge il liquido fuori dal vaso, la pressione oncotica del plasma lo trattiene, i linfatici drenano l’eccesso.',
      'La pressione capillare polmonare normale è di circa 7 mmHg e la pressione oncotica del plasma di circa 28 mmHg: in acuto l’edema compare quando la pressione capillare supera questo margine di sicurezza.',
      'Nella forma cardiogena la pressione capillare sale perché sale la pressione atriale sinistra: ventricolo rigido o che si svuota male, postcarico molto alto, sovraccarico di volume, valvulopatie.',
      'Quadro clinico: dispnea grave a esordio rapido, ortopnea, tachipnea, rantoli crepitanti bilaterali, a volte sibili, espettorato schiumoso rosato, ipossiemia.',
      'Terapia iniziale (ESC 2021): ossigeno se SpO₂ < 90%, ventilazione non invasiva se c’è distress respiratorio, diuretico dell’ansa per la congestione, vasodilatatori e.v. se la pressione sistolica supera 110 mmHg.',
    ],
    body: [
      'Nell’edema polmonare «ipertensivo» un ventricolo sinistro spesso ipertrofico e rigido si trova di colpo davanti a un postcarico molto alto, mentre l’attivazione simpatica contrae le vene e sposta sangue verso il torace. La pressione di riempimento sale in pochi minuti anche senza un grande aumento del liquido totale: per questo vasodilatatori e ventilazione a pressione positiva agiscono in fretta, mentre il diuretico lavora più lentamente.',
      'La ventilazione a pressione positiva (CPAP o NIV) riapre gli alveoli allagati, migliora l’ossigenazione e riduce il lavoro respiratorio; aumentando la pressione intratoracica riduce anche il ritorno venoso e il postcarico del ventricolo sinistro.',
    ],
    misconceptions: [
      {
        wrong: 'Edema polmonare cardiogeno vuol dire sempre un cuore che pompa poco.',
        right:
          'Può comparire con frazione di eiezione conservata: in un ventricolo rigido basta un aumento acuto del postcarico o del volume per far salire molto la pressione di riempimento.',
      },
      {
        wrong: 'I sibili escludono una causa cardiaca della dispnea.',
        right:
          'L’edema delle pareti bronchiali può dare sibili («asma cardiaco»): contesto clinico, ecografia polmonare e peptidi natriuretici aiutano a distinguere.',
      },
    ],
    clinical:
      'Le linee guida ESC 2026 chiamano «decompensated» lo scompenso un tempo detto «acuto». Le raccomandazioni di terapia riportate qui vengono dalle linee guida 2021: il revisore medico le verificherà sul testo 2026.',
    sources: [G('cap. 39, edema polmonare'), HF21('scompenso acuto: presentazioni cliniche e terapia iniziale'), HF26],
  }),
  card({
    id: 'card.loop_diuretics',
    topicId: 'cv.pharm.diuretics',
    title: 'Diuretici dell’ansa',
    summary:
      'Furosemide, torasemide e bumetanide bloccano il riassorbimento di sodio e cloro nel tratto ascendente spesso dell’ansa di Henle: sono i diuretici più potenti e la base della terapia della congestione.',
    keyPoints: [
      'Bersaglio: il cotrasportatore Na⁺-K⁺-2Cl⁻ (NKCC2) sulla membrana luminale del tratto ascendente spesso, che riassorbe circa un quarto del sodio filtrato.',
      'Effetti indesiderati: ipokaliemia e ipomagnesiemia, alcalosi metabolica, ipovolemia con peggioramento della funzione renale, ototossicità ad alte dosi.',
      'Nello scompenso acuto con segni di sovraccarico la dose iniziale e.v. di furosemide è 20–40 mg se il paziente non assumeva diuretici, oppure 1–2 volte la dose orale abituale (ESC 2021).',
      'La risposta si valuta nelle prime ore: sodio urinario dopo 2 ore superiore a 50–70 mEq/L e/o diuresi superiore a 100–150 mL/h nelle prime 6 ore (ESC 2021).',
      'I FANS riducono l’effetto dei diuretici dell’ansa e favoriscono la ritenzione di sodio.',
    ],
    body: [
      'Per agire il farmaco deve raggiungere il lume del tubulo, dove arriva per secrezione nel tubulo prossimale: quando la funzione renale si riduce ne arriva meno e servono dosi più alte.',
    ],
    sources: [KATZ('cap. 15, diuretici'), HF21('scompenso acuto: diuretici')],
  }),
  card({
    id: 'card.natriuretic_peptides',
    topicId: 'cv.clin.natriuretic_peptides',
    title: 'Peptidi natriuretici: BNP e NT-proBNP',
    summary:
      'Il miocardio sottoposto a stiramento libera pro-BNP, che si scinde in BNP (attivo) e NT-proBNP (inattivo). Nella dispnea acuta valori bassi rendono improbabile lo scompenso.',
    keyPoints: [
      'Il BNP favorisce l’eliminazione di sodio e acqua e la vasodilatazione, contrastando il sistema renina-angiotensina-aldosterone.',
      'Nella dispnea acuta lo scompenso è improbabile con BNP < 100 pg/mL o NT-proBNP < 300 pg/mL (ESC 2021).',
      'I valori aumentano anche con l’età, l’insufficienza renale, la fibrillazione atriale, l’embolia polmonare e la sepsi; l’obesità li abbassa.',
      'Aiutano la diagnosi, ma quando il quadro clinico è evidente la terapia non deve aspettare il risultato.',
    ],
    body: [
      'Il valore predittivo negativo è alto: un valore sotto soglia orienta verso una causa non cardiaca della dispnea. Un valore elevato rende probabile lo scompenso ma va letto insieme a clinica, ecografia ed ECG, perché molte condizioni lo aumentano.',
    ],
    sources: [HF21('peptidi natriuretici nella diagnosi dello scompenso acuto'), G('peptidi natriuretici')],
  }),
  card({
    id: 'card.acute_dyspnoea',
    topicId: 'cv.clin.acute_dyspnoea',
    title: 'Dispnea acuta: come ragionare',
    summary:
      'Prima si valutano e si trattano ossigenazione, lavoro respiratorio e stato di coscienza; poi si cerca la causa tra cuore, polmoni, embolia polmonare e altre condizioni.',
    keyPoints: [
      'Segni di gravità: frequenza respiratoria elevata, SpO₂ bassa, uso dei muscoli accessori, frasi spezzate, sudorazione, agitazione o sopore.',
      'Cause cardiache: scompenso con edema polmonare, sindrome coronarica acuta, aritmie, tamponamento.',
      'Cause polmonari: polmonite, riacutizzazione di BPCO o di asma, pneumotorace; e l’embolia polmonare.',
      'Esami iniziali utili: ECG, emogasanalisi, radiografia ed ecografia del torace, peptidi natriuretici; l’ecocardiografia valuta la funzione del cuore e le cause meccaniche.',
    ],
    body: [
      'Anamnesi ed esame obiettivo restano decisivi: ortopnea, dispnea parossistica notturna, edemi, turgore giugulare e rantoli bilaterali orientano verso il cuore; febbre, espettorato purulento e reperti focali verso la polmonite; un esordio improvviso con fattori di rischio tromboembolico verso l’embolia polmonare.',
    ],
    sources: [{ sourceId: 'src.bates13', locator: 'cap. 8, torace e polmoni' }, HF21('diagnosi dello scompenso acuto')],
  }),
  card({
    id: 'card.echo_views',
    topicId: 'cv.clin.echocardiography',
    title: 'Le viste ecocardiografiche transtoraciche standard',
    summary:
      'Tre finestre acustiche e due gesti della sonda, ruotare attorno al fascio e inclinarlo, bastano per le viste di base.',
    keyPoints: [
      'Parasternale (3° o 4° spazio intercostale a sinistra dello sterno): asse lungo con il repere verso la spalla destra; ruotando di 90° in senso orario si passa all’asse corto, che inclinando la sonda scorre dai grandi vasi alla punta.',
      'Apicale (itto della punta): nella 4 camere la punta è in alto al centro e le sezioni sinistre sono a destra dello schermo; circa 60° in senso antiorario c’è la 2 camere, altri 60° circa la 3 camere (asse lungo apicale).',
      'Sottocostale (sotto l’apofisi xifoide, paziente supino): 4 camere viste dal basso, con il repere verso il lato sinistro del paziente.',
      'Nell’asse corto parasternale il ventricolo destro appare a mezzaluna, in alto e a sinistra del ventricolo sinistro.',
    ],
    body: [
      'Ogni vista è un piano. La sonda decide dove passa con due gesti: la rotazione attorno al proprio asse e l’inclinazione del fascio. Sull’immagine la sonda è in alto, la profondità cresce verso il basso e il lato del repere compare a destra dello schermo.',
      'Le viste si riconoscono dalle strutture che contengono: la valvola aortica tagliata di traverso con l’atrio sinistro dietro è il livello aortico dell’asse corto; i lembi mitralici dentro l’anello del ventricolo sinistro sono il livello mitralico; i due muscoli papillari il livello medio; quattro camere con mitrale e tricuspide sono una 4 camere, apicale o sottocostale.',
    ],
    misconceptions: [
      {
        wrong: 'Nella 4 camere apicale il ventricolo sinistro è a sinistra dello schermo.',
        right:
          'Con la convenzione dell’ecocardiografia dell’adulto le sezioni sinistre compaiono a destra dello schermo e le destre a sinistra.',
      },
    ],
    clinical:
      'Sulle stesse viste si valutano dimensioni e funzione delle camere, valvole e pericardio; misure e criteri diagnostici seguono raccomandazioni specifiche e richiedono un esaminatore esperto.',
    sources: [ASE_TTE('§ II.A, § IV; tabella 2')],
  }),
  card({
    id: 'card.antiplatelets',
    topicId: 'cv.pharm.antiplatelets',
    title: 'Antiaggreganti piastrinici',
    summary: 'Riducono l’aggregazione piastrinica: fondamentali nelle sindromi coronariche acute.',
    keyPoints: [
      'Aspirina: acetila in modo irreversibile la COX-1 piastrinica e riduce la sintesi di trombossano A2.',
      'Inibitori P2Y12: clopidogrel e prasugrel (profarmaci, legame irreversibile), ticagrelor (azione diretta, reversibile).',
      'La doppia antiaggregazione aumenta il rischio emorragico: il bilancio va valutato caso per caso.',
    ],
    body: [
      'Poiché le piastrine non hanno nucleo e non sintetizzano nuova COX-1, l’effetto dell’aspirina dura per la vita della piastrina (circa 7–10 giorni).',
    ],
    sources: [{ sourceId: 'src.katzung15', locator: 'cap. 34' }, ESC_ACS],
  }),

  /* ─────────────── Fibrillazione atriale: clinica ─────────────── */
  card({
    id: 'card.palpitations',
    topicId: 'cv.clin.palpitations',
    title: 'Palpitazioni: come inquadrarle',
    summary:
      'Davanti al cardiopalmo contano tre cose: documentare il ritmo con un ECG durante l’episodio, sapere quando è iniziato e cercare i sintomi di allarme.',
    keyPoints: [
      'L’episodio va documentato: la diagnosi di fibrillazione atriale clinica richiede la conferma su un ECG, a 12 derivazioni o a una o più derivazioni (ESC 2024).',
      'L’ora di esordio cambia le opzioni terapeutiche: oltre le 24 ore la cardioversione precoce senza anticoagulazione adeguata o ecocardiogramma transesofageo non è raccomandata (ESC 2024, classe III, livello C).',
      'Sintomi di allarme da cercare subito: dolore toracico, dispnea a riposo, sincope, segni di ipoperfusione.',
      'Un ritmo irregolare non è sinonimo di fibrillazione atriale: extrasistoli frequenti, flutter a conduzione variabile e blocchi di Wenckebach danno anch’essi irregolarità.',
    ],
    body: [
      'Il polso periferico può essere più lento della frequenza cardiaca reale: i battiti che seguono una diastole molto breve riempiono poco il ventricolo e generano un’onda sfigmica troppo piccola per essere palpata. È il deficit di polso, e per questo la frequenza va contata auscultando il cuore o leggendola sul monitor, non al polso.',
      'Nella fibrillazione atriale anche il primo tono varia di intensità da battito a battito, perché la posizione dei lembi mitralici all’inizio della sistole dipende dalla durata della diastole precedente.',
    ],
    misconceptions: [
      {
        wrong: 'Se il paziente sente il cuore irregolare ma l’ECG di oggi è normale, l’aritmia è esclusa.',
        right:
          'Un ECG normale fuori dall’episodio non esclude nulla: serve documentare il ritmo durante i sintomi, con un ECG, un monitoraggio prolungato o un dispositivo validato.',
      },
    ],
    clinical:
      'Nella valutazione iniziale le linee guida ESC 2024 elencano per tutti i pazienti emocromo, funzione renale, elettroliti, funzione epatica, glicemia o emoglobina glicata e funzione tiroidea, e un ecocardiogramma transtoracico quando guida le decisioni terapeutiche (classe I, livello C).',
    sources: [AF24, BATES, G('cap. 13')],
  }),
  card({
    id: 'card.stroke_prevention_af',
    topicId: 'cv.clin.stroke_prevention_af',
    title: 'Prevenzione dell’ictus nella fibrillazione atriale',
    summary:
      'Il rischio tromboembolico si stima con il punteggio CHA₂DS₂-VA: da 2 punti in su l’anticoagulazione orale è raccomandata, preferendo un anticoagulante orale diretto.',
    keyPoints: [
      'Componenti del punteggio CHA₂DS₂-VA: scompenso cardiaco (1 punto), ipertensione (1), età ≥ 75 anni (2), diabete mellito (1), pregresso ictus, TIA o tromboembolismo arterioso (2), malattia vascolare (1), età 65–74 anni (1).',
      'Un punteggio di 2 o più è raccomandato come indicatore di rischio tromboembolico elevato (ESC 2024, classe I, livello C); un punteggio di 1 va considerato indicatore di rischio elevato (classe IIa, livello C).',
      'Con rischio elevato l’anticoagulazione orale è raccomandata (classe I, livello A), con gli anticoagulanti orali diretti in preferenza agli antagonisti della vitamina K nei pazienti eleggibili (classe I, livello A): sono esclusi i portatori di protesi valvolari meccaniche e la stenosi mitralica moderata-severa.',
      'Una dose ridotta di anticoagulante orale diretto non è raccomandata se il paziente non soddisfa i criteri specifici del farmaco (classe III, livello B), per non sottodosare.',
      'Gli antiaggreganti da soli non sono indicati per la prevenzione dell’ictus nella fibrillazione atriale, e aggiungerli all’anticoagulante per prevenire ictus o tromboembolismo non è raccomandato (classe III, livello B).',
    ],
    body: [
      'Rispetto al CHA₂DS₂-VASc, nelle linee guida ESC 2024 il punteggio CHA₂DS₂-VA non considera il sesso: le soglie sono le stesse per uomini e donne, e il sesso femminile resta un modificatore del rischio nei pazienti più anziani. Il nome perde infatti la «Sc» (sex category).',
      'I punteggi di rischio emorragico servono a individuare e correggere i fattori di rischio modificabili, non a negare l’anticoagulazione: le linee guida indicano di non usare i punteggi di rischio per non anticoagulare (classe III).',
    ],
    misconceptions: [
      {
        wrong: 'Nell’anziano fragile l’aspirina è un’alternativa più sicura all’anticoagulante.',
        right:
          'Nella fibrillazione atriale l’antiaggregante da solo non è indicato per la prevenzione dell’ictus: non sostituisce l’anticoagulante, e il rischio emorragico alto va affrontato correggendo i fattori modificabili, non togliendo la protezione.',
      },
    ],
    clinical:
      'Esempio: una donna di 78 anni con ipertensione e un pregresso TIA ha già 2 punti per l’età e 2 per il TIA, quindi un punteggio molto sopra la soglia di 2: l’anticoagulazione orale è raccomandata, e l’aspirina presa dopo il TIA non la sostituisce.',
    sources: [AF24, EUROPACE_AF],
  }),
  card({
    id: 'card.cardioversion_af',
    topicId: 'cv.clin.cardioversion',
    title: 'Cardioversione della fibrillazione atriale',
    summary:
      'Ripristinare il ritmo sinusale è sicuro solo a condizioni precise: l’orologio parte dall’esordio dell’aritmia, e la soglia per la cardioversione precoce è 24 ore.',
    keyPoints: [
      'La cardioversione precoce non è raccomandata senza anticoagulazione adeguata o ecocardiogramma transesofageo quando la fibrillazione atriale dura da più di 24 ore, o quando c’è spazio per attendere una conversione spontanea (ESC 2024, classe III, livello C).',
      'Nelle linee guida ESC 2024 la soglia di durata per la cardioversione precoce è stata ridotta da 48 a 24 ore rispetto all’edizione precedente.',
      'Entro 48 ore dall’esordio, nei pazienti senza compromissione emodinamica, va considerata l’attesa della conversione spontanea come alternativa alla cardioversione immediata (classe IIa, livello B).',
      'Nei pazienti sottoposti a cardioversione gli anticoagulanti orali diretti sono raccomandati in preferenza agli antagonisti della vitamina K (classe I, livello A).',
      'Nei percorsi delle linee guida l’instabilità emodinamica è la condizione in cui si interviene subito (classe I), senza attendere.',
    ],
    body: [
      'Il rischio della cardioversione è embolizzare un trombo formatosi nell’atrio che non si contrae: per questo le condizioni riguardano l’anticoagulazione e l’esclusione del trombo con l’ecocardiogramma transesofageo, non la tecnica con cui si cardioverte.',
      'Ripristinare il ritmo sinusale non elimina l’indicazione all’anticoagulazione: questa dipende dal rischio tromboembolico del paziente, non dal ritmo che si vede sul monitor in quel momento.',
    ],
    misconceptions: [
      {
        wrong: 'Se la fibrillazione atriale dura da meno di 48 ore si può sempre cardiovertire subito.',
        right:
          'Nelle linee guida ESC 2024 la soglia per la cardioversione precoce è 24 ore, e anche sotto le 48 ore va considerata l’attesa della conversione spontanea nei pazienti stabili.',
      },
      {
        wrong: 'Dopo una cardioversione riuscita l’anticoagulante si può sospendere.',
        right:
          'L’indicazione all’anticoagulazione dipende dal rischio tromboembolico, non dal ritmo del momento: la decisione va presa sul punteggio CHA₂DS₂-VA, non sul tracciato.',
      },
    ],
    clinical:
      'Un cardiopalmo iniziato «ieri sera» va trasformato in un’ora precisa: a 30 ore dall’esordio la cardioversione immediata senza anticoagulazione adeguata o ecocardiogramma transesofageo ricade nella raccomandazione negativa di classe III.',
    sources: [AF24, EUROPACE_AF],
  }),
];

export const CARD_BY_TOPIC = new Map<string, KnowledgeCard[]>();
for (const c of CARDS) {
  const list = CARD_BY_TOPIC.get(c.topicId) ?? [];
  list.push(c);
  CARD_BY_TOPIC.set(c.topicId, list);
}
