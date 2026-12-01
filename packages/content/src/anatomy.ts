import type { AnatomyStructure, SourceRef } from './schema';

const GRAY: SourceRef = { sourceId: 'src.grays_students4', locator: 'cap. 3, Torace: cuore' };
const TA: SourceRef = { sourceId: 'src.ta2' };
const HRA: SourceRef = { sourceId: 'src.hra_heart' };
const G = (locator: string): SourceRef => ({ sourceId: 'src.guyton14', locator });

type S = Omit<AnatomyStructure, 'sources'> & { sources?: SourceRef[] };
const seg = (s: S): AnatomyStructure => ({ ...s, sources: s.sources ?? [GRAY, TA, HRA] });
const sch = (s: S): AnatomyStructure => ({ ...s, sources: s.sources ?? [GRAY, TA] });

/**
 * Selectable structures of the 3D heart (HeartLab, Anatomy Universe).
 *
 * Segmented geometry (schematic: false) comes from the HuBMAP Human Reference
 * Atlas male heart (VH_M_Heart, CCF v1.3, CC BY 4.0): 14 meshes. Everything
 * else (great vessels, coronaries, conduction system) is a procedural,
 * clearly labelled schematic placed against the HRA chambers (D-014): it
 * teaches course and relations, not exact morphology.
 */
export const ANATOMY_STRUCTURES: AnatomyStructure[] = [
  /* ── Chambers (HRA) ── */
  seg({
    id: 'left_ventricle',
    topicId: 'cv.heart.left_ventricle',
    layer: 'chambers',
    mesh: 'VH_M_heart_left_ventricle',
    schematic: false,
    names: { it: 'Ventricolo sinistro', en: 'Left ventricle', la: 'Ventriculus sinister' },
    description:
      'Camera a parete spessa che genera la pressione sistemica; forma l’apice e gran parte della faccia sinistra del cuore.',
    relations: [
      'Riceve sangue dall’atrio sinistro attraverso la mitrale',
      'Espelle in aorta attraverso la valvola aortica',
      'Separato dal ventricolo destro dal setto interventricolare',
    ],
    clinical:
      'Sede dell’infarto nella maggior parte delle sindromi coronariche acute; l’ipertrofia riflette un aumento cronico del postcarico.',
  }),
  seg({
    id: 'right_ventricle',
    topicId: 'cv.heart.right_ventricle',
    layer: 'chambers',
    mesh: 'VH_M_heart_right_ventricle',
    schematic: false,
    names: { it: 'Ventricolo destro', en: 'Right ventricle', la: 'Ventriculus dexter' },
    description:
      'Camera a bassa pressione a forma di mezzaluna che avvolge il setto; forma gran parte della faccia anteriore del cuore.',
    relations: [
      'Riceve sangue dall’atrio destro attraverso la tricuspide',
      'Espelle nel tronco polmonare attraverso la valvola polmonare',
      'Contiene la trabecola settomarginale (banda moderatrice) con la branca destra',
    ],
    clinical:
      'Coinvolto in una parte importante degli infarti inferiori; si dilata e va in sofferenza nell’embolia polmonare acuta grave.',
  }),
  seg({
    id: 'left_atrium',
    topicId: 'cv.heart.left_atrium',
    layer: 'chambers',
    mesh: 'VH_M_left_cardiac_atrium',
    schematic: false,
    names: { it: 'Atrio sinistro', en: 'Left atrium', la: 'Atrium sinistrum' },
    description: 'Camera più posteriore del cuore; riceve le quattro vene polmonari e forma gran parte della base.',
    relations: [
      'Posteriormente è in rapporto con l’esofago',
      'Comunica con il ventricolo sinistro attraverso l’orifizio mitralico',
      'La sua auricola sporge anteriormente a sinistra del tronco polmonare',
    ],
    clinical:
      'Si dilata nella stenosi mitralica e favorisce la fibrillazione atriale; l’auricola è la sede tipica dei trombi.',
  }),
  seg({
    id: 'right_atrium',
    topicId: 'cv.heart.right_atrium',
    layer: 'chambers',
    mesh: 'VH_M_right_cardiac_atrium',
    schematic: false,
    names: { it: 'Atrio destro', en: 'Right atrium', la: 'Atrium dextrum' },
    description:
      'Riceve il sangue venoso sistemico dalle vene cave e dal seno coronarico; contiene il nodo senoatriale e il nodo atrioventricolare.',
    relations: [
      'Vena cava superiore e inferiore sboccano nella sua parte posteriore liscia',
      'La cresta terminale separa la parte liscia da quella con muscoli pettinati',
      'Nel setto interatriale si trova la fossa ovale',
    ],
    clinical: 'La sua pressione si stima al letto del paziente con la pressione venosa giugulare.',
  }),
  seg({
    id: 'interventricular_septum',
    topicId: 'cv.heart.interventricular_septum',
    layer: 'chambers',
    mesh: 'VH_M_interventricular_septum',
    schematic: false,
    names: { it: 'Setto interventricolare', en: 'Interventricular septum', la: 'Septum interventriculare' },
    description:
      'Parete tra i ventricoli, quasi tutta muscolare con una piccola porzione membranacea in alto; contiene le branche del fascio di His.',
    relations: [
      'I due terzi anteriori sono irrorati dai rami settali della discendente anteriore',
      'Il terzo posteriore dalla discendente posteriore',
      'La porzione membranacea è vicina alla valvola aortica',
    ],
    clinical: 'Sede dei difetti interventricolari congeniti e, raramente, della rottura settale post-infartuale.',
  }),

  /* ── Valves (HRA) ── */
  seg({
    id: 'mitral_valve',
    topicId: 'cv.heart.mitral_valve',
    layer: 'valves',
    mesh: 'VH_M_mitral_valve',
    schematic: false,
    names: { it: 'Valvola mitrale', en: 'Mitral valve', la: 'Valva mitralis' },
    description:
      'Valvola atrioventricolare sinistra a due lembi, anteriore e posteriore, ancorati ai muscoli papillari dalle corde tendinee.',
    relations: [
      'Il lembo anteriore è in continuità fibrosa con la valvola aortica',
      'Si apre in diastole quando la pressione atriale supera quella ventricolare',
      'Si chiude all’inizio della sistole (componente del primo tono)',
    ],
    clinical: 'Insufficienza (prolasso, rottura di papillare) e stenosi (di solito reumatica).',
  }),
  seg({
    id: 'tricuspid_valve',
    topicId: 'cv.heart.tricuspid_valve',
    layer: 'valves',
    mesh: 'VH_M_tricuspid_valve',
    schematic: false,
    names: { it: 'Valvola tricuspide', en: 'Tricuspid valve', la: 'Valva tricuspidalis' },
    description: 'Valvola atrioventricolare destra a tre lembi (anteriore, posteriore, settale).',
    relations: [
      'Tra atrio e ventricolo destro',
      'Il lembo settale è vicino al nodo atrioventricolare e al fascio di His',
      'Ancorata ai papillari anteriore, posteriore e settale',
    ],
    clinical: 'L’insufficienza tricuspidale funzionale accompagna la dilatazione del ventricolo destro.',
  }),
  seg({
    id: 'aortic_valve',
    topicId: 'cv.heart.aortic_valve',
    layer: 'valves',
    mesh: 'VH_M_aortic_valve',
    schematic: false,
    names: { it: 'Valvola aortica', en: 'Aortic valve', la: 'Valva aortae' },
    description: 'Valvola semilunare a tre cuspidi; dietro le cuspidi destra e sinistra si aprono gli osti coronarici.',
    relations: [
      'Tra ventricolo sinistro e aorta ascendente',
      'Al centro dello scheletro fibroso del cuore',
      'Si chiude a fine sistole (componente aortica del secondo tono)',
    ],
    clinical: 'Stenosi degenerativa calcifica nell’anziano; bicuspide congenita in circa l’1–2% della popolazione.',
  }),
  seg({
    id: 'pulmonary_valve',
    topicId: 'cv.heart.pulmonary_valve',
    layer: 'valves',
    mesh: 'VH_M_pulmonary_valve',
    schematic: false,
    names: { it: 'Valvola polmonare', en: 'Pulmonary valve', la: 'Valva trunci pulmonalis' },
    description:
      'Valvola semilunare a tre cuspidi all’origine del tronco polmonare; è la valvola più anteriore e più alta.',
    relations: [
      'Tra infundibolo del ventricolo destro e tronco polmonare',
      'Anteriore e a sinistra della valvola aortica',
      'Si chiude poco dopo l’aortica (sdoppiamento fisiologico di S2)',
    ],
    clinical: 'La stenosi polmonare è soprattutto congenita.',
  }),

  /* ── Subvalvular apparatus (HRA) ── */
  seg({
    id: 'papillary_lv_anterolateral',
    topicId: 'cv.heart.papillary_muscles',
    layer: 'subvalvular',
    mesh: 'VH_M_papillary_muscle_of_heart_anterolateral',
    schematic: false,
    names: {
      it: 'Muscolo papillare anterolaterale',
      en: 'Anterolateral papillary muscle',
      la: 'Musculus papillaris anterior ventriculi sinistri',
    },
    description:
      'Muscolo papillare del ventricolo sinistro collegato con le corde tendinee a entrambi i lembi mitralici.',
    relations: [
      'Origina dalla parete anterolaterale del ventricolo sinistro',
      'Di solito ha doppia irrorazione (discendente anteriore e circonflessa)',
    ],
    clinical: 'La doppia irrorazione lo rende meno esposto a rottura ischemica rispetto al posteromediale.',
  }),
  seg({
    id: 'papillary_lv_posteromedial',
    topicId: 'cv.heart.papillary_muscles',
    layer: 'subvalvular',
    mesh: 'VH_M_papillary_muscle_of_heart_posteromedial',
    schematic: false,
    names: {
      it: 'Muscolo papillare posteromediale',
      en: 'Posteromedial papillary muscle',
      la: 'Musculus papillaris posterior ventriculi sinistri',
    },
    description: 'Muscolo papillare inferiore-settale del ventricolo sinistro, collegato a entrambi i lembi mitralici.',
    relations: [
      'Origina dalla parete inferiore del ventricolo sinistro',
      'Irrorato di solito solo dalla discendente posteriore',
    ],
    clinical: 'La sua rottura negli infarti inferiori causa insufficienza mitralica acuta ed edema polmonare.',
  }),
  seg({
    id: 'papillary_rv_anterior',
    topicId: 'cv.heart.papillary_muscles',
    layer: 'subvalvular',
    mesh: 'VH_M_papillary_muscle_of_heart_anterior',
    schematic: false,
    names: {
      it: 'Muscolo papillare anteriore (ventricolo destro)',
      en: 'Anterior papillary muscle (right ventricle)',
      la: 'Musculus papillaris anterior ventriculi dextri',
    },
    description: 'Il più grande dei papillari del ventricolo destro; riceve la trabecola settomarginale.',
    relations: [
      'Collegato ai lembi anteriore e posteriore della tricuspide',
      'Vi arriva la branca destra attraverso la trabecola settomarginale',
    ],
  }),
  seg({
    id: 'papillary_rv_posterior',
    topicId: 'cv.heart.papillary_muscles',
    layer: 'subvalvular',
    mesh: 'VH_M_papillary_muscle_of_heart_posterior',
    schematic: false,
    names: {
      it: 'Muscolo papillare posteriore (ventricolo destro)',
      en: 'Posterior papillary muscle (right ventricle)',
      la: 'Musculus papillaris posterior ventriculi dextri',
    },
    description: 'Papillare della parete inferiore del ventricolo destro, spesso formato da più capi.',
    relations: ['Collegato ai lembi posteriore e settale della tricuspide'],
  }),
  seg({
    id: 'papillary_rv_septal',
    topicId: 'cv.heart.papillary_muscles',
    layer: 'subvalvular',
    mesh: 'VH_M_papillary_muscle_of_heart_medial',
    schematic: false,
    names: {
      it: 'Muscolo papillare settale (ventricolo destro)',
      en: 'Septal papillary muscle (right ventricle)',
      la: 'Musculus papillaris septalis',
    },
    description:
      'Piccolo papillare (o gruppo di corde) che nasce dal setto interventricolare. Nell’atlante HRA è etichettato come “medial”.',
    relations: ['Collegato ai lembi anteriore e settale della tricuspide'],
  }),

  /* ── Great vessels (schematic) ── */
  sch({
    id: 'aorta',
    topicId: 'cv.vessels.aorta',
    layer: 'vessels',
    schematic: true,
    names: { it: 'Aorta', en: 'Aorta', la: 'Aorta' },
    description:
      'Schema dell’aorta ascendente, dell’arco e dell’inizio dell’aorta discendente. Il decorso è indicativo.',
    relations: [
      'Origina dal ventricolo sinistro attraverso la valvola aortica',
      'Dall’arco nascono tronco brachiocefalico, carotide comune sinistra e succlavia sinistra',
      'L’arco passa sopra il bronco principale sinistro e l’arteria polmonare destra',
    ],
    clinical: 'Dissezione aortica, aneurismi; l’elasticità della parete produce l’effetto Windkessel.',
    sources: [GRAY, TA, G('cap. 15')],
  }),
  sch({
    id: 'pulmonary_trunk',
    topicId: 'cv.vessels.pulmonary_trunk',
    layer: 'vessels',
    schematic: true,
    names: { it: 'Tronco polmonare', en: 'Pulmonary trunk', la: 'Truncus pulmonalis' },
    description: 'Schema del tronco polmonare e della sua biforcazione nelle arterie polmonari destra e sinistra.',
    relations: [
      'Origina dal ventricolo destro attraverso la valvola polmonare',
      'Si dirige indietro e in alto a sinistra dell’aorta ascendente',
      'Il legamento arterioso lo collega all’arco aortico',
    ],
    clinical: 'L’embolia polmonare massiva può occludere il tronco o le arterie principali.',
  }),
  sch({
    id: 'superior_vena_cava',
    topicId: 'cv.vessels.svc',
    layer: 'vessels',
    schematic: true,
    names: { it: 'Vena cava superiore', en: 'Superior vena cava', la: 'Vena cava superior' },
    description: 'Schema della vena cava superiore che drena testa, collo e arti superiori nell’atrio destro.',
    relations: [
      'Formata dalla confluenza delle vene brachiocefaliche',
      'Sbocca nella parte superiore dell’atrio destro, vicino al nodo senoatriale',
    ],
    clinical: 'La sindrome della vena cava superiore è spesso dovuta a compressione neoplastica.',
  }),
  sch({
    id: 'inferior_vena_cava',
    topicId: 'cv.vessels.ivc',
    layer: 'vessels',
    schematic: true,
    names: { it: 'Vena cava inferiore', en: 'Inferior vena cava', la: 'Vena cava inferior' },
    description:
      'Schema del breve tratto toracico della vena cava inferiore, che attraversa il diaframma e sbocca nell’atrio destro.',
    relations: ['Attraversa il diaframma all’altezza circa di T8', 'Sbocca nella parte inferiore dell’atrio destro'],
  }),
  sch({
    id: 'pulmonary_veins',
    topicId: 'cv.vessels.pulmonary_veins',
    layer: 'vessels',
    schematic: true,
    names: { it: 'Vene polmonari', en: 'Pulmonary veins', la: 'Venae pulmonales' },
    description:
      'Schema delle quattro vene polmonari (superiori e inferiori, destre e sinistre) che sboccano nell’atrio sinistro.',
    relations: ['Portano sangue ossigenato dai polmoni', 'Sboccano nella parete posteriore dell’atrio sinistro'],
    clinical: 'Gli osti delle vene polmonari sono il bersaglio dell’ablazione della fibrillazione atriale.',
  }),

  /* ── Coronary circulation (schematic) ── */
  sch({
    id: 'left_main_coronary',
    topicId: 'cv.coronary.lca',
    layer: 'coronary',
    schematic: true,
    names: {
      it: 'Tronco comune della coronaria sinistra',
      en: 'Left main coronary artery',
      la: 'Arteria coronaria sinistra',
    },
    description:
      'Schema del breve tronco comune che nasce dal seno aortico sinistro e passa dietro al tronco polmonare.',
    relations: ['Si divide in discendente anteriore e circonflessa', 'Talvolta dà anche un ramo intermedio'],
    clinical: 'Un’occlusione acuta del tronco comune mette a rischio gran parte del ventricolo sinistro.',
  }),
  sch({
    id: 'lad',
    topicId: 'cv.coronary.lad',
    layer: 'coronary',
    schematic: true,
    names: {
      it: 'Arteria discendente anteriore',
      en: 'Left anterior descending artery',
      la: 'Ramus interventricularis anterior',
    },
    description:
      'Schema della discendente anteriore nel solco interventricolare anteriore, con rami diagonali e settali.',
    relations: [
      'Irrora parete anteriore del ventricolo sinistro, apice e due terzi anteriori del setto',
      'Spesso gira attorno all’apice',
    ],
    clinical: 'La sua occlusione prossimale causa lo STEMI anteriore esteso (sopraslivellamento V1–V4).',
    sources: [GRAY, TA, { sourceId: 'src.esc_acs_2023' }],
  }),
  sch({
    id: 'lcx',
    topicId: 'cv.coronary.lcx',
    layer: 'coronary',
    schematic: true,
    names: {
      it: 'Arteria circonflessa',
      en: 'Left circumflex artery',
      la: 'Ramus circumflexus arteriae coronariae sinistrae',
    },
    description: 'Schema della circonflessa nel solco atrioventricolare sinistro, con rami marginali ottusi.',
    relations: [
      'Irrora la parete laterale del ventricolo sinistro e l’atrio sinistro',
      'Nella dominanza sinistra dà la discendente posteriore',
    ],
    clinical: 'Gli infarti della circonflessa possono essere poco evidenti all’ECG standard.',
  }),
  sch({
    id: 'rca',
    topicId: 'cv.coronary.rca',
    layer: 'coronary',
    schematic: true,
    names: { it: 'Arteria coronaria destra', en: 'Right coronary artery', la: 'Arteria coronaria dextra' },
    description: 'Schema della coronaria destra nel solco atrioventricolare destro, con il ramo marginale destro.',
    relations: [
      'Nasce dal seno aortico destro',
      'Spesso irrora il nodo senoatriale (circa 60%) e il nodo atrioventricolare',
      'Nella dominanza destra dà la discendente posteriore',
    ],
    clinical:
      'La sua occlusione causa tipicamente lo STEMI inferiore, talvolta con bradiaritmie e infarto del ventricolo destro.',
    sources: [GRAY, TA, { sourceId: 'src.esc_acs_2023' }],
  }),
  sch({
    id: 'pda',
    topicId: 'cv.coronary.pda',
    layer: 'coronary',
    schematic: true,
    names: {
      it: 'Arteria discendente posteriore',
      en: 'Posterior descending artery',
      la: 'Ramus interventricularis posterior',
    },
    description: 'Schema della discendente posteriore nel solco interventricolare posteriore.',
    relations: [
      'Irrora la parete inferiore e il terzo posteriore del setto',
      'Irrora il papillare posteromediale',
      'La sua origine definisce la dominanza coronarica',
    ],
  }),
  sch({
    id: 'coronary_sinus',
    topicId: 'cv.coronary.veins',
    layer: 'coronary',
    schematic: true,
    names: { it: 'Seno coronarico', en: 'Coronary sinus', la: 'Sinus coronarius' },
    description:
      'Schema del seno coronarico nel solco atrioventricolare posteriore, dove confluiscono le vene cardiache.',
    relations: [
      'Riceve le vene grande, media e piccola del cuore',
      'Sbocca nell’atrio destro tra vena cava inferiore e tricuspide',
    ],
    clinical: 'Via di accesso per l’elettrocatetere ventricolare sinistro nella resincronizzazione cardiaca.',
  }),

  /* ── Conduction system (schematic) ── */
  sch({
    id: 'sa_node',
    topicId: 'cv.conduction.sa_node',
    layer: 'conduction',
    schematic: true,
    names: { it: 'Nodo senoatriale', en: 'Sinoatrial node', la: 'Nodus sinuatrialis' },
    description:
      'Segnapassi fisiologico nella parete dell’atrio destro, all’estremità superiore della cresta terminale.',
    relations: [
      'Vicino allo sbocco della vena cava superiore',
      'Irrorato dall’arteria del nodo SA (coronaria destra o circonflessa)',
    ],
    clinical: 'La sua disfunzione causa bradicardie sinusali e pause.',
    sources: [GRAY, TA, G('cap. 10')],
  }),
  sch({
    id: 'av_node',
    topicId: 'cv.conduction.av_node',
    layer: 'conduction',
    schematic: true,
    names: { it: 'Nodo atrioventricolare', en: 'Atrioventricular node', la: 'Nodus atrioventricularis' },
    description: 'Nel triangolo di Koch, alla base del setto interatriale; rallenta la conduzione verso i ventricoli.',
    relations: ['Tra ostio del seno coronarico e lembo settale della tricuspide', 'Continua nel fascio di His'],
    clinical: 'I blocchi atrioventricolari originano spesso a questo livello.',
    sources: [GRAY, TA, G('cap. 10')],
  }),
  sch({
    id: 'his_bundle',
    topicId: 'cv.conduction.his_bundle',
    layer: 'conduction',
    schematic: true,
    names: { it: 'Fascio di His', en: 'Bundle of His', la: 'Fasciculus atrioventricularis' },
    description:
      'Unica via di conduzione normale che attraversa lo scheletro fibroso, sotto la porzione membranacea del setto.',
    relations: ['Origina dal nodo atrioventricolare', 'Si divide nelle branche destra e sinistra'],
    sources: [GRAY, TA, G('cap. 10')],
  }),
  sch({
    id: 'left_bundle_branch',
    topicId: 'cv.conduction.bundle_branches',
    layer: 'conduction',
    schematic: true,
    names: { it: 'Branca sinistra', en: 'Left bundle branch', la: 'Crus sinistrum fasciculi atrioventricularis' },
    description: 'Scende sul lato sinistro del setto e si apre a ventaglio in fascicoli anteriore e posteriore.',
    relations: [
      'Attiva per primo il setto da sinistra a destra',
      'Continua nelle fibre di Purkinje del ventricolo sinistro',
    ],
    clinical: 'Il blocco di branca sinistra allarga il QRS (≥ 120 ms) e rende difficile la diagnosi ECG di infarto.',
    sources: [GRAY, TA, G('cap. 10')],
  }),
  sch({
    id: 'right_bundle_branch',
    topicId: 'cv.conduction.bundle_branches',
    layer: 'conduction',
    schematic: true,
    names: { it: 'Branca destra', en: 'Right bundle branch', la: 'Crus dextrum fasciculi atrioventricularis' },
    description:
      'Scende sul lato destro del setto e raggiunge il papillare anteriore attraverso la trabecola settomarginale.',
    relations: ['Continua nelle fibre di Purkinje del ventricolo destro'],
    clinical: 'Il blocco di branca destra può essere presente anche in soggetti sani.',
    sources: [GRAY, TA, G('cap. 10')],
  }),
  sch({
    id: 'purkinje_network',
    topicId: 'cv.conduction.purkinje',
    layer: 'conduction',
    schematic: true,
    names: { it: 'Fibre di Purkinje', en: 'Purkinje fibres', la: 'Rami subendocardiales' },
    description: 'Rete subendocardica a conduzione molto rapida che attiva i ventricoli dall’apice verso la base.',
    relations: [
      'Distribuita sotto l’endocardio di entrambi i ventricoli',
      'Raggiunge i muscoli papillari prima della parete',
    ],
    sources: [GRAY, TA, G('cap. 10')],
  }),
];

export const STRUCTURE_BY_ID = new Map(ANATOMY_STRUCTURES.map((s) => [s.id, s]));

export const LAYER_LABELS: Record<AnatomyStructure['layer'], { it: string; en: string }> = {
  chambers: { it: 'Camere', en: 'Chambers' },
  valves: { it: 'Valvole', en: 'Valves' },
  subvalvular: { it: 'Apparato sottovalvolare', en: 'Subvalvular apparatus' },
  vessels: { it: 'Grandi vasi', en: 'Great vessels' },
  coronary: { it: 'Circolazione coronarica', en: 'Coronary circulation' },
  conduction: { it: 'Sistema di conduzione', en: 'Conduction system' },
};
