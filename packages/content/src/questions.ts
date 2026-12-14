import type { Question, SourceRef } from './schema';

const G = (locator: string): SourceRef => ({ sourceId: 'src.guyton14', locator });
const GRAY = (locator: string): SourceRef => ({ sourceId: 'src.grays_students4', locator });
const JUNQ = (locator: string): SourceRef => ({ sourceId: 'src.junqueira16', locator });
const ROB = (locator: string): SourceRef => ({ sourceId: 'src.robbins10', locator });
const KATZ = (locator: string): SourceRef => ({ sourceId: 'src.katzung15', locator });
const BATES: SourceRef = { sourceId: 'src.bates13', locator: 'Sistema cardiovascolare' };
const ESC_ACS: SourceRef = { sourceId: 'src.esc_acs_2023' };
const UDMI: SourceRef = { sourceId: 'src.udmi4' };
const HF21 = (locator: string): SourceRef => ({ sourceId: 'src.esc_hf_2021', locator });
const HF26: SourceRef = { sourceId: 'src.esc_hf_2026' };
const ESC_VALVE: SourceRef = { sourceId: 'src.esc_valve_2021' };
const ESC_PE: SourceRef = { sourceId: 'src.esc_pe_2019' };
const ESC_PERI: SourceRef = { sourceId: 'src.esc_pericardial_2015' };
const IVCD: SourceRef = { sourceId: 'src.aha_ecg_2009_ivcd' };
const BRADY18: SourceRef = { sourceId: 'src.acc_aha_brady_2018' };
const AF24: SourceRef = { sourceId: 'src.esc_af_2024' };
const EUROPACE_AF: SourceRef = { sourceId: 'src.europace_af_2024_spotlight' };
const SVT15: SourceRef = { sourceId: 'src.acc_aha_svt_2015' };
const SVT19: SourceRef = { sourceId: 'src.esc_svt_2019' };
const VA17: SourceRef = { sourceId: 'src.aha_va_2017' };
const ASE_TTE = (locator: string): SourceRef => ({ sourceId: 'src.ase_tte_2019', locator });

type Opt = [id: string, text: string, rationale: string];
interface Base {
  id: string;
  topicId: string;
  difficulty: 1 | 2 | 3;
  stem: string;
  explanation: string;
  reasoning: string;
  sources: SourceRef[];
}
const options = (list: Opt[]) => list.map(([id, text, rationale]) => ({ id, text, rationale }));

const mcq = (b: Base & { options: Opt[]; correct: string }): Question => ({
  ...b,
  type: 'mcq',
  options: options(b.options),
  status: 'draft',
});
const clinical = (b: Base & { vignette: string; options: Opt[]; correct: string }): Question => ({
  ...b,
  type: 'clinical',
  options: options(b.options),
  status: 'draft',
});
const tf = (b: Base & { correct: boolean }): Question => ({ ...b, type: 'true_false', status: 'draft' });
const completion = (b: Base & { answers: string[] }): Question => ({ ...b, type: 'completion', status: 'draft' });
const open = (b: Base & { modelAnswer: string; keyPoints: { text: string; keywords: string[][] }[] }): Question => ({
  ...b,
  type: 'open',
  status: 'draft',
});

/**
 * Curated question bank (cardiovascular V1). Every question carries the
 * explanation of the right answer, the reasoning path, and a rationale for
 * every option, so a wrong answer always teaches something. Status "draft"
 * until the physician reviewer signs off.
 */
const AF_CLINICAL_QUESTIONS: Question[] = [
  clinical({
    id: 'q.clin.af_cha2ds2va',
    topicId: 'cv.clin.stroke_prevention_af',
    difficulty: 2,
    vignette:
      'Donna di 78 anni, ipertesa, con un TIA tre anni fa, in terapia con amlodipina e aspirina 100 mg. In pronto soccorso per cardiopalmo: l’ECG mostra fibrillazione atriale a 148 al minuto. Pressione 112/74 mmHg, nessun segno di congestione.',
    stem: 'Quale provvedimento di prevenzione del tromboembolismo è raccomandato?',
    options: [
      [
        'a',
        'Iniziare un anticoagulante orale diretto e sospendere l’aspirina',
        'Corretto: età ≥ 75 anni (2 punti) e pregresso TIA (2 punti) portano il CHA₂DS₂-VA ben oltre la soglia di 2, e con rischio elevato l’anticoagulazione orale è raccomandata (classe I A), preferendo un DOAC (classe I A); sommare l’antiaggregante non è raccomandato (classe III B).',
      ],
      [
        'b',
        'Aumentare l’aspirina a 200 mg al giorno',
        'L’antiaggregante da solo non è indicato per la prevenzione dell’ictus nella fibrillazione atriale, a nessuna dose.',
      ],
      [
        'c',
        'Aggiungere clopidogrel all’aspirina',
        'La doppia antiaggregazione non sostituisce l’anticoagulante nella prevenzione dell’ictus cardioembolico e aumenta il rischio emorragico.',
      ],
      [
        'd',
        'Nessuna anticoagulazione: l’età avanzata e il rischio di caduta la rendono troppo pericolosa',
        'I punteggi di rischio emorragico servono a correggere i fattori modificabili, non a negare l’anticoagulazione (classe III).',
      ],
    ],
    correct: 'a',
    explanation:
      'Nel CHA₂DS₂-VA l’età ≥ 75 anni vale 2 punti e il pregresso ictus, TIA o tromboembolismo arterioso ne vale altri 2: un punteggio di 2 o più è indicatore di rischio tromboembolico elevato (ESC 2024, classe I C) e in quel caso l’anticoagulazione orale è raccomandata (classe I A), con un anticoagulante orale diretto in preferenza agli antagonisti della vitamina K (classe I A).',
    reasoning:
      'Conta i punti prima di decidere: due soli elementi da 2 punti bastano per superare la soglia, e l’antiaggregante che il paziente già prende non è una protezione equivalente.',
    sources: [AF24, EUROPACE_AF],
  }),
  clinical({
    id: 'q.clin.af_cardioversion_timing',
    topicId: 'cv.clin.cardioversion',
    difficulty: 2,
    vignette:
      'Uomo di 64 anni, stabile, con fibrillazione atriale iniziata «ieri sera verso le otto», circa 30 ore prima. Non assume anticoagulanti. Pressione 128/80 mmHg, frequenza 132 al minuto.',
    stem: 'Qual è il comportamento corretto riguardo al ripristino del ritmo sinusale?',
    options: [
      [
        'a',
        'Cardiovertire subito, perché il paziente è sintomatico',
        'Oltre le 24 ore di durata la cardioversione precoce senza anticoagulazione adeguata o ecocardiogramma transesofageo non è raccomandata (classe III C).',
      ],
      [
        'b',
        'Non cardiovertire precocemente senza anticoagulazione adeguata o ecocardiogramma transesofageo',
        'Corretto: la durata supera le 24 ore, quindi la cardioversione precoce in assenza di una di queste due condizioni non è raccomandata (ESC 2024, classe III C).',
      ],
      [
        'c',
        'Cardiovertire subito perché siamo entro le 48 ore dall’esordio',
        'Nelle linee guida ESC 2024 la soglia per la cardioversione precoce è 24 ore, non 48.',
      ],
      [
        'd',
        'Rinunciare per sempre al ripristino del ritmo sinusale',
        'Il ripristino resta possibile: cambia solo la preparazione, con anticoagulazione adeguata o esclusione del trombo con ecocardiogramma transesofageo.',
      ],
    ],
    correct: 'b',
    explanation:
      'Le linee guida ESC 2024 non raccomandano la cardioversione precoce senza anticoagulazione adeguata o ecocardiogramma transesofageo quando la fibrillazione atriale dura da più di 24 ore o c’è spazio per attendere una conversione spontanea (classe III, livello C). La soglia di durata è stata ridotta da 48 a 24 ore rispetto all’edizione precedente.',
    reasoning:
      'Trasforma sempre «da ieri sera» in un numero di ore: è quel numero, non l’intensità dei sintomi, a dire se si può cardiovertire subito.',
    sources: [AF24, EUROPACE_AF],
  }),
  mcq({
    id: 'q.clin.af_rate_target',
    topicId: 'cv.ep.atrial_fibrillation',
    difficulty: 1,
    stem: 'Nella fibrillazione atriale in acuto, qual è l’obiettivo iniziale indicato per il controllo della frequenza?',
    options: [
      [
        'a',
        'Frequenza a riposo sotto 110 al minuto',
        'Corretto: è il controllo permissivo indicato dalle linee guida ESC 2024 (classe IIa), con un controllo più stretto se i sintomi persistono.',
      ],
      [
        'b',
        'Frequenza a riposo sotto 60 al minuto',
        'Un obiettivo così basso non è indicato come target iniziale e aumenta il rischio di bradicardia.',
      ],
      [
        'c',
        'Ripristinare il ritmo sinusale in tutti i pazienti',
        'Il ripristino del ritmo è una decisione a parte: nel contesto acuto la terapia iniziale raccomandata è il controllo della frequenza (classe I B).',
      ],
      [
        'd',
        'Nessun obiettivo numerico: basta che il paziente stia bene',
        'Le linee guida indicano un obiettivo numerico iniziale, da stringere in base ai sintomi.',
      ],
    ],
    correct: 'a',
    explanation:
      'Il controllo della frequenza è raccomandato come terapia iniziale nel contesto acuto (ESC 2024, classe I, livello B) e l’obiettivo indicato è una frequenza a riposo sotto 110 al minuto (controllo permissivo, classe IIa), più stretto se i sintomi continuano.',
    reasoning:
      'Permissivo non significa indifferente: 110 è il punto di partenza, e i sintomi del paziente dicono se serve scendere.',
    sources: [AF24],
  }),
  mcq({
    id: 'q.clin.af_rate_drugs',
    topicId: 'cv.pharm.beta_blockers',
    difficulty: 2,
    stem: 'In un paziente con fibrillazione atriale e frazione di eiezione superiore al 40%, quali farmaci sono indicati come prima scelta per il controllo della frequenza?',
    options: [
      [
        'a',
        'Beta-bloccanti, diltiazem, verapamil o digossina',
        'Corretto: sono i quattro farmaci di prima scelta indicati dalle linee guida ESC 2024 con frazione di eiezione superiore al 40% (classe I, livello B).',
      ],
      [
        'b',
        'Solo digossina, perché non riduce la pressione',
        'La digossina è una delle opzioni di prima scelta, non l’unica, e agisce più lentamente.',
      ],
      [
        'c',
        'Adenosina e.v.',
        'L’adenosina serve a interrompere tachicardie da rientro a QRS stretto, non a controllare la frequenza nella fibrillazione atriale.',
      ],
      [
        'd',
        'Nessun farmaco: solo cardioversione elettrica',
        'Nel contesto acuto il controllo della frequenza è la terapia iniziale raccomandata (classe I, livello B).',
      ],
    ],
    correct: 'a',
    explanation:
      'Con frazione di eiezione superiore al 40% le linee guida ESC 2024 raccomandano beta-bloccanti, diltiazem, verapamil o digossina come farmaci di prima scelta per il controllo della frequenza (classe I, livello B). Con frazione di eiezione ≤ 40% i percorsi delle linee guida indicano beta-bloccante o digossina: per questo conoscere la funzione sistolica cambia la scelta.',
    reasoning:
      'La domanda da farsi prima di scegliere il farmaco è una sola: com’è la frazione di eiezione? Da lì si decide se diltiazem e verapamil sono fra le opzioni.',
    sources: [AF24],
  }),
  mcq({
    id: 'q.clin.af_pulse_deficit',
    topicId: 'cv.clin.palpitations',
    difficulty: 1,
    stem: 'Perché nella fibrillazione atriale la frequenza contata al polso radiale può essere più bassa di quella auscultata al cuore?',
    options: [
      [
        'a',
        'I battiti che seguono una diastole molto breve riempiono poco il ventricolo e generano un’onda sfigmica troppo piccola da palpare',
        'Corretto: è il deficit di polso, conseguenza della variabilità degli intervalli R–R.',
      ],
      [
        'b',
        'Il nodo atrioventricolare blocca una parte degli impulsi atriali',
        'È vero che li blocca, ma quello spiega la frequenza ventricolare irregolare, non la differenza fra cuore e polso.',
      ],
      [
        'c',
        'Le arterie periferiche si contraggono in modo irregolare',
        'La parete arteriosa non genera il ritmo: l’onda sfigmica dipende dalla gittata del singolo battito.',
      ],
      [
        'd',
        'Il QRS è più largo e il polso arriva in ritardo',
        'Nella fibrillazione atriale il QRS è di solito stretto, e un ritardo non ridurrebbe il numero dei battiti contati.',
      ],
    ],
    correct: 'a',
    explanation:
      'La gittata di ogni battito dipende dal riempimento diastolico, e nella fibrillazione atriale la durata della diastole cambia da battito a battito: i battiti preceduti da un intervallo R–R molto corto espellono troppo poco perché l’onda si palpi in periferia. Per questo la frequenza va contata auscultando il cuore o leggendola sul monitor.',
    reasoning:
      'Pensa a cosa serve per sentire un polso: un volume espulso sufficiente. Se la diastole è stata brevissima, quel volume non c’è.',
    sources: [AF24, BATES, G('cap. 9')],
  }),
];

/** The cell laboratory: refractoriness and the classes of antiarrhythmic drug. */
const CELL_QUESTIONS: Question[] = [
  mcq({
    id: 'q.ep.refractory_mechanism',
    topicId: 'cv.ep.refractoriness',
    difficulty: 2,
    stem: 'Durante il plateau del potenziale d’azione ventricolare uno stimolo elettrico, per quanto intenso, non produce un nuovo potenziale d’azione. Perché?',
    options: [
      [
        'a',
        'I canali rapidi del sodio sono nello stato inattivato e tornano disponibili solo con la ripolarizzazione',
        'Corretto: l’inattivazione dei canali del sodio, e il fatto che si recuperino solo quando la membrana si ripolarizza, è il meccanismo del periodo refrattario.',
      ],
      [
        'b',
        'La membrana è iperpolarizzata e lo stimolo non raggiunge la soglia',
        'Durante il plateau la membrana è depolarizzata, non iperpolarizzata.',
      ],
      [
        'c',
        'Il calcio intracellulare alto impedisce l’apertura dei canali del sodio',
        'Il calcio durante il plateau attiva la contrazione; non è ciò che rende la cellula refrattaria.',
      ],
      [
        'd',
        'Le pompe sodio-potassio sono sature e non mantengono il gradiente',
        'Il gradiente del sodio resta ampio per molti battiti anche senza pompa: non è questo a impedire la risposta.',
      ],
    ],
    correct: 'a',
    explanation:
      'I canali del sodio passano da chiuso disponibile ad aperto e poi a inattivato, e dallo stato inattivato tornano disponibili solo quando la membrana si ripolarizza. Finché sono inattivati nessuno stimolo può generare una fase 0.',
    reasoning:
      'Collega sempre la refrattarietà allo stato dei canali, non all’intensità dello stimolo: è una proprietà delle proteine di membrana, non del generatore.',
    sources: [G('cap. 10'), { sourceId: 'src.boron3' }],
  }),
  mcq({
    id: 'q.pharm.class_ic_qrs',
    topicId: 'cv.pharm.antiarrhythmics',
    difficulty: 2,
    stem: 'Un farmaco antiaritmico riduce molto la velocità massima di salita del potenziale d’azione ventricolare senza modificarne quasi la durata. A quale classe appartiene, e che cosa ci si aspetta sull’ECG?',
    options: [
      [
        'a',
        'Classe Ic: allargamento del QRS',
        'Corretto: i farmaci di classe Ic rallentano la fase 0 e quindi la conduzione, che sull’ECG si vede come QRS più largo.',
      ],
      [
        'b',
        'Classe III: allungamento del QT',
        'I farmaci di classe III bloccano le correnti di potassio e allungano la ripolarizzazione, quindi il QT: qui la durata non cambia.',
      ],
      [
        'c',
        'Classe IV: allungamento del PR',
        'I calcio-antagonisti rallentano il nodo atrioventricolare, dove la salita la fa il calcio; non riducono la fase 0 del miocardio ventricolare.',
      ],
      [
        'd',
        'Classe II: bradicardia sinusale',
        'I beta-bloccanti agiscono sul tono simpatico dei nodi, non sulla corrente del sodio del ventricolo.',
      ],
    ],
    correct: 'a',
    explanation:
      'La velocità di salita dipende dalla corrente del sodio, e la velocità di conduzione dalla velocità di salita: un bloccante del sodio di classe Ic allarga il QRS lasciando la ripolarizzazione quasi intatta.',
    reasoning:
      'Associa ogni classe all’intervallo che modifica: classe I al QRS attraverso la fase 0, classe III al QT attraverso la ripolarizzazione, classe II e IV al PR attraverso i nodi.',
    sources: [{ sourceId: 'src.katzung15' }],
  }),
  mcq({
    id: 'q.pharm.ikr_block',
    topicId: 'cv.pharm.antiarrhythmics',
    difficulty: 2,
    stem: 'Il blocco della corrente I_Kr allunga il potenziale d’azione ventricolare. Qual è la conseguenza clinica che va sorvegliata?',
    options: [
      [
        'a',
        'Allungamento del QT, con rischio di torsione di punta',
        'Corretto: allungare la ripolarizzazione allunga il QT, e una ripolarizzazione lunga e disomogenea è il substrato della torsione di punta.',
      ],
      [
        'b',
        'Allargamento del QRS',
        'Il QRS dipende dalla depolarizzazione, cioè dalla corrente del sodio, non da I_Kr.',
      ],
      [
        'c',
        'Riduzione della contrattilità',
        'La contrattilità dipende dal calcio: bloccare una corrente di potassio semmai la aumenta, prolungando il plateau.',
      ],
      [
        'd',
        'Blocco atrioventricolare di terzo grado',
        'Il blocco atrioventricolare riguarda la conduzione nel nodo, non la durata del potenziale ventricolare.',
      ],
    ],
    correct: 'a',
    explanation:
      'I_Kr è la corrente che chiude la ripolarizzazione: bloccarla allunga il potenziale d’azione e il QT. È l’effetto voluto dei farmaci di classe III e, allo stesso tempo, il loro rischio principale.',
    reasoning:
      'Davanti a un QT lungo acquisito, pensa sempre ai farmaci che bloccano I_Kr e agli squilibri elettrolitici, soprattutto potassio e magnesio bassi.',
    sources: [{ sourceId: 'src.katzung15' }],
  }),
  mcq({
    id: 'q.pharm.ivabradine_target',
    topicId: 'cv.pharm.antiarrhythmics',
    difficulty: 1,
    stem: 'L’ivabradina riduce la frequenza cardiaca senza ridurre la contrattilità. Su che cosa agisce?',
    options: [
      [
        'a',
        'Sulla corrente I_f del nodo del seno',
        'Corretto: blocca i canali HCN che portano la corrente «funny», rallentando la depolarizzazione diastolica.',
      ],
      [
        'b',
        'Sui recettori beta-1 del miocardio',
        'Questo è il meccanismo dei beta-bloccanti, che riducono anche la contrattilità.',
      ],
      [
        'c',
        'Sui canali del calcio di tipo L',
        'I calcio-antagonisti rallentano i nodi ma riducono anche la contrattilità.',
      ],
      ['d', 'Sulla pompa sodio-potassio', 'È il bersaglio della digossina, che agisce in modo del tutto diverso.'],
    ],
    correct: 'a',
    explanation:
      'La corrente I_f sostiene la depolarizzazione diastolica del nodo del seno: bloccarla rende la fase 4 meno ripida e abbassa la frequenza, senza toccare la forza di contrazione né la conduzione.',
    reasoning:
      'Quando serve rallentare la frequenza in un cuore che già contrae poco, un farmaco che agisce solo sul nodo del seno ha un senso che un beta-bloccante ad alte dosi non ha.',
    sources: [{ sourceId: 'src.katzung15' }],
  }),
  mcq({
    id: 'q.ep.hyperkalaemia_upstroke',
    topicId: 'cv.ep.refractoriness',
    difficulty: 3,
    stem: 'Nell’iperkaliemia grave il QRS si allarga. Qual è il meccanismo cellulare?',
    options: [
      [
        'a',
        'Il riposo si depolarizza, quindi meno canali del sodio sono disponibili e la fase 0 rallenta',
        'Corretto: un potenziale di riposo più alto lascia una quota maggiore di canali del sodio nello stato inattivato, la salita rallenta e con essa la conduzione.',
      ],
      [
        'b',
        'Il potenziale d’azione si allunga e la ripolarizzazione tarda',
        'L’iperkaliemia accorcia il potenziale d’azione, non lo allunga: è l’ipokaliemia ad allungarlo.',
      ],
      [
        'c',
        'La corrente di calcio aumenta e prolunga il plateau',
        'Il potassio extracellulare non aumenta la corrente di calcio; il plateau semmai si accorcia.',
      ],
      [
        'd',
        'Il nodo del seno accelera e la conduzione non tiene il passo',
        'L’iperkaliemia deprime l’automatismo, non lo accelera.',
      ],
    ],
    correct: 'a',
    explanation:
      'Il potassio extracellulare alto porta il potenziale di equilibrio del potassio verso lo zero e con esso il potenziale di riposo. Da un riposo depolarizzato una quota maggiore di canali del sodio resta inattivata: la fase 0 è più lenta, la conduzione rallenta e il QRS si allarga, mentre la maggiore conduttanza al potassio accorcia il potenziale e appuntisce l’onda T.',
    reasoning:
      'Parti sempre dal potenziale di riposo: è il riposo a decidere quanti canali del sodio sono disponibili, e quindi quanto è rapida la salita e quanto veloce la conduzione.',
    sources: [G('cap. 10'), { sourceId: 'src.boron3' }],
  }),
];

export const QUESTIONS: Question[] = [
  /* ───────────────────────── Anatomy ───────────────────────── */
  mcq({
    id: 'q.anat.apex',
    topicId: 'cv.heart.left_ventricle',
    difficulty: 1,
    stem: 'Quale camera cardiaca forma l’apice del cuore?',
    options: [
      [
        'a',
        'Ventricolo sinistro',
        'Corretto: l’apice, in basso, in avanti e a sinistra, è formato dal ventricolo sinistro.',
      ],
      [
        'b',
        'Ventricolo destro',
        'Il ventricolo destro forma gran parte della faccia anteriore, ma non raggiunge l’apice.',
      ],
      ['c', 'Atrio sinistro', 'L’atrio sinistro è la camera più posteriore e forma la base del cuore, non l’apice.'],
      ['d', 'Atrio destro', 'L’atrio destro forma il margine destro del cuore.'],
    ],
    correct: 'a',
    explanation:
      'L’asse del cuore è diretto in avanti, in basso e a sinistra: la punta del cono ventricolare sinistro costituisce l’apice, dove si palpa l’itto.',
    reasoning:
      'Ricorda le “facce” del cuore: base posteriore (atrio sinistro), faccia anteriore (ventricolo destro), apice (ventricolo sinistro).',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  mcq({
    id: 'q.anat.posterior_chamber',
    topicId: 'cv.heart.left_atrium',
    difficulty: 1,
    stem: 'Quale camera è la più posteriore e forma gran parte della base del cuore?',
    options: [
      ['a', 'Atrio destro', 'L’atrio destro forma il margine destro del cuore, non la base.'],
      ['b', 'Atrio sinistro', 'Corretto: l’atrio sinistro è posteriore e riceve le quattro vene polmonari.'],
      ['c', 'Ventricolo sinistro', 'Il ventricolo sinistro forma l’apice e parte delle facce sinistra e inferiore.'],
      ['d', 'Ventricolo destro', 'Il ventricolo destro è la camera più anteriore.'],
    ],
    correct: 'b',
    explanation:
      'La base del cuore guarda indietro ed è formata soprattutto dall’atrio sinistro, a stretto contatto con l’esofago.',
    reasoning:
      'Il rapporto con l’esofago spiega perché l’ecocardiogramma transesofageo visualizza così bene l’atrio sinistro e perché un atrio sinistro molto dilatato può causare disfagia.',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  mcq({
    id: 'q.anat.anterior_surface',
    topicId: 'cv.heart.right_ventricle',
    difficulty: 1,
    stem: 'Quale camera forma la maggior parte della faccia sternocostale (anteriore) del cuore?',
    options: [
      [
        'a',
        'Ventricolo sinistro',
        'Il ventricolo sinistro contribuisce solo con una stretta striscia a sinistra e con l’apice.',
      ],
      ['b', 'Atrio destro', 'L’atrio destro forma il margine destro, non la maggior parte della faccia anteriore.'],
      ['c', 'Ventricolo destro', 'Corretto: il ventricolo destro è la camera più anteriore, subito dietro lo sterno.'],
      ['d', 'Atrio sinistro', 'L’atrio sinistro è posteriore; anteriormente si vede solo la sua auricola.'],
    ],
    correct: 'c',
    explanation:
      'Il ventricolo destro occupa la maggior parte della faccia sternocostale; per questo è esposto nei traumi toracici penetranti anteriori.',
    reasoning:
      'Visualizza la proiezione frontale: da destra a sinistra si incontrano atrio destro, ventricolo destro (gran parte), ventricolo sinistro (margine sinistro e apice).',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  tf({
    id: 'q.anat.mitral_leaflets',
    topicId: 'cv.heart.mitral_valve',
    difficulty: 1,
    stem: 'La valvola mitrale ha tre lembi.',
    correct: false,
    explanation:
      'La mitrale (valvola atrioventricolare sinistra) ha due lembi, anteriore e posteriore; la tricuspide, a destra, ne ha tre.',
    reasoning: 'Il nome “mitrale” richiama la mitra vescovile, che ha due punte; “tricuspide” dice già tre.',
    sources: [GRAY('cap. 3, Torace: cuore'), { sourceId: 'src.ta2' }],
  }),
  clinical({
    id: 'q.anat.papillary_rupture',
    topicId: 'cv.heart.papillary_muscles',
    difficulty: 3,
    vignette:
      'Caso didattico. Un uomo di 66 anni, ricoverato per un infarto inferiore, al quarto giorno sviluppa improvvisamente dispnea grave con crepitii polmonari bilaterali e un nuovo soffio sistolico apicale irradiato all’ascella.',
    stem: 'Quale complicanza è più probabile?',
    options: [
      [
        'a',
        'Rottura del muscolo papillare posteromediale',
        'Corretto: insufficienza mitralica acuta con edema polmonare in un infarto inferiore.',
      ],
      [
        'b',
        'Rottura della parete libera del ventricolo sinistro',
        'Causa tamponamento e collasso emodinamico, non un nuovo soffio con edema polmonare.',
      ],
      [
        'c',
        'Pericardite post-infartuale',
        'Darebbe dolore pleuritico e sfregamento, non un soffio apicale con edema polmonare acuto.',
      ],
      [
        'd',
        'Dissezione aortica',
        'Non è una complicanza tipica dell’infarto e il soffio atteso sarebbe diastolico (insufficienza aortica).',
      ],
    ],
    correct: 'a',
    explanation:
      'Il papillare posteromediale riceve di solito un solo vaso (la discendente posteriore, spesso dalla coronaria destra), mentre l’anterolaterale ha in genere doppia irrorazione. Negli infarti inferiori è quindi il più esposto a rottura, con insufficienza mitralica acuta e edema polmonare.',
    reasoning:
      'Collega tre indizi: sede dell’infarto (inferiore → coronaria destra), tempistica (giorni 2–7, tipica delle complicanze meccaniche) e reperto (soffio apicale nuovo + congestione polmonare = insufficienza mitralica acuta).',
    sources: [GRAY('cap. 3, Torace: cuore'), ROB('cap. 12'), ESC_ACS],
  }),
  mcq({
    id: 'q.anat.coronary_sinus',
    topicId: 'cv.coronary.veins',
    difficulty: 1,
    stem: 'Dove sbocca il seno coronarico?',
    options: [
      ['a', 'Nell’atrio sinistro', 'Le vene che sboccano nell’atrio sinistro sono le vene polmonari.'],
      ['b', 'Nella vena cava superiore', 'Il seno coronarico non confluisce nelle vene cave.'],
      [
        'c',
        'Nell’atrio destro',
        'Corretto: sbocca nell’atrio destro, tra lo sbocco della vena cava inferiore e l’orifizio tricuspidale.',
      ],
      ['d', 'Nel ventricolo destro', 'Nessun grande vaso venoso sbocca direttamente nel ventricolo destro.'],
    ],
    correct: 'c',
    explanation:
      'Il seno coronarico decorre nel solco atrioventricolare posteriore, raccoglie le vene grande, media e piccola del cuore e sbocca nell’atrio destro.',
    reasoning:
      'Il sangue venoso del miocardio è sangue venoso sistemico: torna quindi al cuore destro, come quello delle vene cave.',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  mcq({
    id: 'q.anat.lad_territory',
    topicId: 'cv.coronary.lad',
    difficulty: 2,
    stem: 'Un’occlusione prossimale della discendente anteriore compromette più tipicamente:',
    options: [
      [
        'a',
        'La parete inferiore del ventricolo sinistro',
        'La parete inferiore dipende di solito dalla discendente posteriore (spesso dalla coronaria destra).',
      ],
      [
        'b',
        'La parete anteriore del ventricolo sinistro e i due terzi anteriori del setto',
        'Corretto: è il territorio della discendente anteriore e dei suoi rami settali e diagonali.',
      ],
      ['c', 'La parete laterale alta e l’atrio sinistro', 'È il territorio tipico della circonflessa.'],
      ['d', 'Il ventricolo destro', 'Il ventricolo destro è irrorato soprattutto dalla coronaria destra.'],
    ],
    correct: 'b',
    explanation:
      'La discendente anteriore decorre nel solco interventricolare anteriore e con i rami settali e diagonali irrora parete anteriore, apice e due terzi anteriori del setto.',
    reasoning:
      'Associa ogni arteria al solco in cui corre: il solco interventricolare anteriore “indica” setto e parete anteriore.',
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 21')],
  }),
  mcq({
    id: 'q.anat.sa_supply',
    topicId: 'cv.coronary.rca',
    difficulty: 2,
    stem: 'Nella maggior parte delle persone (circa il 60%) l’arteria del nodo senoatriale origina da:',
    options: [
      ['a', 'Coronaria destra', 'Corretto: nel restante 40% circa origina dalla circonflessa.'],
      [
        'b',
        'Discendente anteriore',
        'La discendente anteriore irrora setto anteriore e parete anteriore, non il nodo SA.',
      ],
      [
        'c',
        'Tronco comune',
        'Il tronco comune si divide in discendente anteriore e circonflessa senza dare l’arteria del nodo SA nella maggioranza dei casi.',
      ],
      ['d', 'Arteria toracica interna', 'Non è un ramo coronarico: è usata come graft nel bypass.'],
    ],
    correct: 'a',
    explanation:
      'L’arteria del nodo senoatriale nasce dalla coronaria destra in circa il 60% delle persone e dalla circonflessa nelle restanti.',
    reasoning:
      'Collega anatomia e clinica: negli infarti da occlusione della coronaria destra sono frequenti bradicardie e blocchi, perché questa arteria irrora spesso i nodi SA e AV.',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  mcq({
    id: 'q.anat.dominance',
    topicId: 'cv.coronary.pda',
    difficulty: 2,
    stem: 'La “dominanza” coronarica è definita da:',
    options: [
      [
        'a',
        'La coronaria con il calibro maggiore',
        'Il calibro non definisce la dominanza: la sinistra è spesso più grande anche nei soggetti a dominanza destra.',
      ],
      [
        'b',
        'L’arteria da cui origina la discendente posteriore',
        'Corretto: se la discendente posteriore nasce dalla coronaria destra la dominanza è destra.',
      ],
      [
        'c',
        'L’arteria che irrora l’apice',
        'L’apice è irrorato di solito dalla discendente anteriore indipendentemente dalla dominanza.',
      ],
      ['d', 'L’arteria che irrora il nodo SA', 'L’irrorazione del nodo SA varia indipendentemente dalla dominanza.'],
    ],
    correct: 'b',
    explanation:
      'La dominanza dipende dall’origine della discendente posteriore: nella maggior parte delle persone è destra, meno spesso sinistra (dalla circonflessa) o codominante.',
    reasoning:
      'Domanda di definizione: “dominante” è chi irrora la faccia diaframmatica tramite la discendente posteriore.',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  mcq({
    id: 'q.anat.fibrous_skeleton',
    topicId: 'cv.heart.fibrous_skeleton',
    difficulty: 2,
    stem: 'Perché, in condizioni normali, l’impulso passa dagli atri ai ventricoli solo attraverso nodo atrioventricolare e fascio di His?',
    options: [
      [
        'a',
        'Perché lo scheletro fibroso isola elettricamente atri e ventricoli',
        'Corretto: il tessuto connettivo degli anelli fibrosi non conduce; il fascio di His lo attraversa.',
      ],
      [
        'b',
        'Perché i cardiomiociti atriali non hanno giunzioni gap',
        'Le giunzioni gap sono presenti in tutto il miocardio di lavoro, atriale e ventricolare.',
      ],
      [
        'c',
        'Perché i ventricoli sono refrattari durante la sistole atriale',
        'Durante la sistole atriale i ventricoli sono in diastole e quindi eccitabili.',
      ],
      [
        'd',
        'Perché il setto interatriale blocca la conduzione',
        'Il setto interatriale separa gli atri tra loro, non gli atri dai ventricoli.',
      ],
    ],
    correct: 'a',
    explanation:
      'Gli anelli fibrosi attorno agli orifizi valvolari formano una barriera isolante; l’unico ponte di conduzione fisiologico è il fascio di His.',
    reasoning:
      'Quando esiste una via accessoria che attraversa lo scheletro fibroso (per esempio nella sindrome di Wolff–Parkinson–White) l’impulso bypassa il nodo AV: è la conferma clinica del ruolo isolante dello scheletro.',
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 10')],
  }),
  completion({
    id: 'q.anat.sa_location',
    topicId: 'cv.conduction.sa_node',
    difficulty: 1,
    stem: 'Il nodo senoatriale si trova nella parete dell’atrio ____, vicino allo sbocco della vena cava superiore.',
    answers: ['destro'],
    explanation:
      'Il nodo SA si trova nella parete laterale dell’atrio destro, all’estremità superiore della cresta terminale, vicino allo sbocco della vena cava superiore.',
    reasoning:
      'Il segnapassi deve attivare per primi gli atri: si trova all’ingresso del sangue venoso sistemico, nell’atrio destro.',
    sources: [GRAY('cap. 3, Torace: cuore'), G('cap. 10')],
  }),
  mcq({
    id: 'q.anat.coronary_origin',
    topicId: 'cv.heart.aortic_valve',
    difficulty: 2,
    stem: 'Da dove originano le arterie coronarie?',
    options: [
      ['a', 'Dall’arco aortico', 'Dall’arco originano i vasi del collo e degli arti superiori, non le coronarie.'],
      [
        'b',
        'Dai seni aortici destro e sinistro, subito sopra la valvola aortica',
        'Corretto: i seni (di Valsalva) sono dilatazioni della radice aortica dietro le cuspidi.',
      ],
      [
        'c',
        'Dal tronco polmonare',
        'Un’origine coronarica dal tronco polmonare è una rara anomalia congenita, non la norma.',
      ],
      ['d', 'Dall’aorta toracica discendente', 'Dall’aorta discendente originano arterie intercostali e bronchiali.'],
    ],
    correct: 'b',
    explanation:
      'La coronaria destra nasce dal seno aortico destro, la sinistra dal seno aortico sinistro; il seno posteriore non dà coronarie (“non coronarico”).',
    reasoning:
      'L’origine dalla radice aortica spiega perché il riempimento coronarico è soprattutto diastolico: a valvola chiusa la pressione aortica spinge sangue nei seni.',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  completion({
    id: 'q.anat.fossa_ovalis',
    topicId: 'cv.heart.interatrial_septum',
    difficulty: 1,
    stem: 'Il residuo del forame ovale fetale nel setto interatriale si chiama fossa ____.',
    answers: ['ovale'],
    explanation:
      'Dopo la nascita la caduta delle pressioni destre chiude il forame ovale; nel setto resta una depressione, la fossa ovale.',
    reasoning: 'Il nome del residuo ricalca quello della struttura fetale: forame ovale → fossa ovale.',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  tf({
    id: 'q.anat.pulmonary_veins',
    topicId: 'cv.vessels.pulmonary_veins',
    difficulty: 1,
    stem: 'Le vene polmonari trasportano sangue ossigenato.',
    correct: true,
    explanation:
      'Le vene polmonari portano all’atrio sinistro il sangue ossigenato nei polmoni: “vena” indica la direzione verso il cuore, non il contenuto di ossigeno.',
    reasoning:
      'Arterie e vene si definiscono rispetto al cuore (in uscita o in entrata), non per la saturazione del sangue.',
    sources: [GRAY('cap. 3, Torace: cuore')],
  }),
  mcq({
    id: 'q.anat.epicardium',
    topicId: 'cv.heart.pericardium',
    difficulty: 2,
    stem: 'L’epicardio corrisponde a:',
    options: [
      ['a', 'Il pericardio fibroso', 'Il pericardio fibroso è lo strato esterno, resistente e poco distensibile.'],
      [
        'b',
        'Il foglietto parietale del pericardio sieroso',
        'Il foglietto parietale riveste internamente il pericardio fibroso.',
      ],
      [
        'c',
        'Il foglietto viscerale del pericardio sieroso',
        'Corretto: aderisce al miocardio e ne costituisce lo strato più esterno.',
      ],
      ['d', 'L’endotelio che riveste le camere', 'Quello è l’endocardio.'],
    ],
    correct: 'c',
    explanation:
      'Il pericardio sieroso ha un foglietto parietale e uno viscerale (epicardio); tra i due c’è la cavità pericardica con pochi millilitri di liquido.',
    reasoning:
      'Procedi dall’esterno all’interno: pericardio fibroso → sieroso parietale → cavità → sieroso viscerale (epicardio) → miocardio → endocardio.',
    sources: [GRAY('cap. 3, Torace: pericardio')],
  }),

  /* ───────────────────────── Histology and cell ───────────────────────── */
  mcq({
    id: 'q.histo.gap_junctions',
    topicId: 'cv.histo.intercalated_discs',
    difficulty: 2,
    stem: 'Quale componente del disco intercalare permette la propagazione dell’impulso tra cardiomiociti?',
    options: [
      ['a', 'Desmosomi', 'I desmosomi garantiscono la tenuta meccanica, non il passaggio di ioni.'],
      ['b', 'Fasce aderenti', 'Ancorano i filamenti di actina: funzione meccanica.'],
      ['c', 'Giunzioni gap', 'Corretto: canali di connessine che accoppiano elettricamente le cellule.'],
      ['d', 'Giunzioni strette', 'Non sono la componente caratteristica dei dischi intercalari.'],
    ],
    correct: 'c',
    explanation:
      'Le giunzioni gap (connessina 43 nel ventricolo) permettono il passaggio di ioni tra cellule vicine: il miocardio si comporta come un sincizio funzionale.',
    reasoning:
      'Distingui sempre la funzione meccanica (desmosomi, fasce aderenti) da quella elettrica (giunzioni gap).',
    sources: [JUNQ('cap. Tessuto muscolare'), G('cap. 9')],
  }),
  mcq({
    id: 'q.cell.cicr',
    topicId: 'cv.cell.excitation_contraction',
    difficulty: 2,
    stem: 'Nel cardiomiocita il rilascio di calcio dal reticolo sarcoplasmatico è innescato principalmente da:',
    options: [
      [
        'a',
        'Accoppiamento meccanico diretto tra recettore delle diidropiridine e recettore rianodinico',
        'Questo è il meccanismo del muscolo scheletrico.',
      ],
      [
        'b',
        'Calcio entrato dai canali di tipo L, che apre i recettori rianodinici (RyR2)',
        'Corretto: è il rilascio di calcio indotto dal calcio (CICR).',
      ],
      ['c', 'Inositolo trifosfato prodotto dalla fosfolipasi C', 'L’IP3 ha un ruolo modulatorio minore nel cuore.'],
      [
        'd',
        'Ingresso di sodio durante la fase 0',
        'Il sodio depolarizza la membrana ma non apre direttamente i canali del reticolo.',
      ],
    ],
    correct: 'b',
    explanation:
      'Durante il plateau il calcio entra dai canali di tipo L nei tubuli T e attiva i recettori rianodinici del reticolo: il calcio rilasciato si lega alla troponina C e avvia la contrazione.',
    reasoning:
      'La forza dipende dal calcio extracellulare: per questo i calcio-antagonisti riducono la contrattilità cardiaca ma non quella scheletrica.',
    sources: [G('cap. 9'), { sourceId: 'src.boron3', locator: 'cap. 22' }],
  }),

  /* ───────────────────────── Electrophysiology and ECG ───────────────────────── */
  mcq({
    id: 'q.ep.phase0',
    topicId: 'cv.ep.ventricular_ap',
    difficulty: 1,
    stem: 'La rapida depolarizzazione (fase 0) del potenziale d’azione ventricolare è dovuta soprattutto a:',
    options: [
      [
        'a',
        'Corrente rapida entrante di sodio',
        'Corretto: i canali rapidi del sodio si aprono quando la membrana raggiunge la soglia.',
      ],
      [
        'b',
        'Corrente entrante di calcio di tipo L',
        'Il calcio di tipo L sostiene il plateau (fase 2), non la fase 0 del miocardio di lavoro.',
      ],
      ['c', 'Corrente uscente di potassio', 'Le correnti di potassio ripolarizzano (fasi 1 e 3).'],
      ['d', 'Corrente “funny” (If)', 'La If è tipica delle cellule pacemaker in fase 4.'],
    ],
    correct: 'a',
    explanation:
      'Nel miocardio di lavoro la fase 0 è una salita rapidissima dovuta all’apertura dei canali rapidi del sodio; la velocità di salita determina la velocità di conduzione.',
    reasoning:
      'Associa ogni fase a una corrente: 0 sodio, 1 potassio transitoria, 2 calcio contro potassio, 3 potassio, 4 riposo.',
    sources: [G('cap. 10')],
  }),
  mcq({
    id: 'q.ep.plateau',
    topicId: 'cv.ep.ventricular_ap',
    difficulty: 1,
    stem: 'La fase 2 (plateau) del potenziale d’azione ventricolare dipende soprattutto da:',
    options: [
      [
        'a',
        'Equilibrio tra corrente entrante di calcio (tipo L) e correnti uscenti di potassio',
        'Corretto: le due correnti si bilanciano e il potenziale resta quasi costante.',
      ],
      ['b', 'Riapertura dei canali rapidi del sodio', 'I canali rapidi del sodio sono inattivati durante il plateau.'],
      ['c', 'Pompa sodio-potassio', 'La pompa mantiene i gradienti ma non genera il plateau.'],
      ['d', 'Corrente del cloro', 'Non è la corrente principale del plateau.'],
    ],
    correct: 'a',
    explanation:
      'Il plateau prolunga il potenziale d’azione (circa 200–300 ms) e quindi il periodo refrattario: il muscolo cardiaco non può andare in tetano.',
    reasoning:
      'Collega elettricità e meccanica: il calcio entrato nel plateau è il segnale che innesca il rilascio dal reticolo.',
    sources: [G('cap. 10')],
  }),
  mcq({
    id: 'q.ep.pacemaker_phase0',
    topicId: 'cv.ep.pacemaker_ap',
    difficulty: 2,
    stem: 'Nelle cellule del nodo senoatriale la fase 0 del potenziale d’azione è dovuta principalmente a:',
    options: [
      [
        'a',
        'Canali rapidi del sodio',
        'Nel nodo SA questi canali sono in gran parte inattivati dal potenziale di riposo meno negativo.',
      ],
      [
        'b',
        'Corrente entrante di calcio di tipo L',
        'Corretto: per questo la salita è lenta e la conduzione nel nodo è lenta.',
      ],
      ['c', 'Corrente “funny” (If)', 'La If contribuisce alla depolarizzazione diastolica (fase 4), non alla fase 0.'],
      ['d', 'Corrente uscente di potassio', 'Le correnti di potassio ripolarizzano.'],
    ],
    correct: 'b',
    explanation:
      'Le cellule nodali hanno un potenziale diastolico massimo intorno a −60 mV: i canali rapidi del sodio sono inattivati e la fase 0 dipende dal calcio, con salita lenta.',
    reasoning:
      'Ragiona dal potenziale di partenza: meno negativo → canali del sodio inattivati → salita affidata al calcio.',
    sources: [G('cap. 10')],
  }),
  mcq({
    id: 'q.ep.vagal',
    topicId: 'cv.ep.pacemaker_ap',
    difficulty: 2,
    stem: 'La stimolazione vagale riduce la frequenza sinusale principalmente perché:',
    options: [
      [
        'a',
        'Aumenta la corrente rapida del sodio',
        'Il vago non agisce sulla corrente rapida del sodio, che nel nodo SA ha un ruolo trascurabile.',
      ],
      [
        'b',
        'Iperpolarizza le cellule e riduce la pendenza della depolarizzazione diastolica',
        'Corretto: l’acetilcolina apre canali del potassio (IK,ACh) e riduce If e corrente del calcio.',
      ],
      [
        'c',
        'Accorcia il periodo refrattario degli atri',
        'L’effetto sugli atri non spiega il rallentamento del segnapassi.',
      ],
      [
        'd',
        'Blocca completamente il nodo atrioventricolare',
        'Il vago rallenta la conduzione AV ma non è questo a ridurre la frequenza sinusale.',
      ],
    ],
    correct: 'b',
    explanation:
      'Partendo da un potenziale più negativo e salendo più lentamente, le cellule nodali impiegano più tempo a raggiungere la soglia: la frequenza scende.',
    reasoning:
      'La frequenza del segnapassi dipende da tre leve: potenziale di partenza, pendenza della fase 4 e soglia. Chiediti quale leva sposta il mediatore.',
    sources: [G('cap. 10')],
  }),
  mcq({
    id: 'q.ep.pr_interval',
    topicId: 'cv.ep.ecg_basics',
    difficulty: 1,
    stem: 'L’intervallo PR rappresenta principalmente:',
    options: [
      [
        'a',
        'La ripolarizzazione atriale',
        'La ripolarizzazione atriale avviene in gran parte durante il QRS e non è visibile.',
      ],
      [
        'b',
        'Il tempo dall’inizio della depolarizzazione atriale all’inizio di quella ventricolare, dominato dal ritardo nel nodo AV',
        'Corretto: normalmente dura 120–200 ms.',
      ],
      ['c', 'La durata della depolarizzazione ventricolare', 'Quella è la durata del QRS.'],
      [
        'd',
        'La sistole meccanica ventricolare',
        'Il PR è un intervallo elettrico che precede la sistole ventricolare.',
      ],
    ],
    correct: 'b',
    explanation:
      'Il PR va dall’inizio della P all’inizio del QRS; la maggior parte del tempo è spesa nel nodo atrioventricolare, che rallenta la conduzione e consente il riempimento ventricolare atriale.',
    reasoning:
      'Un PR lungo (> 200 ms) indica rallentamento AV (blocco di primo grado); uno corto suggerisce una via accessoria.',
    sources: [G('cap. 11')],
  }),
  mcq({
    id: 'q.ep.t_wave',
    topicId: 'cv.ep.ecg_basics',
    difficulty: 1,
    stem: 'L’onda T dell’ECG rappresenta:',
    options: [
      ['a', 'La depolarizzazione atriale', 'Quella è l’onda P.'],
      ['b', 'La ripolarizzazione ventricolare', 'Corretto: segue il QRS e chiude l’intervallo QT.'],
      ['c', 'La ripolarizzazione atriale', 'È nascosta nel complesso QRS.'],
      ['d', 'La conduzione nel fascio di His', 'L’attività del fascio di His non è visibile all’ECG di superficie.'],
    ],
    correct: 'b',
    explanation:
      'La T rappresenta la ripolarizzazione dei ventricoli; il QT misura la durata complessiva dell’attività elettrica ventricolare.',
    reasoning: 'P = depolarizzazione atriale, QRS = depolarizzazione ventricolare, T = ripolarizzazione ventricolare.',
    sources: [G('cap. 11')],
  }),
  tf({
    id: 'q.ep.wide_qrs',
    topicId: 'cv.ep.ecg_basics',
    difficulty: 2,
    stem: 'Un QRS di durata uguale o superiore a 120 ms è compatibile con un blocco di branca completo.',
    correct: true,
    explanation:
      'Se una branca è bloccata il ventricolo corrispondente si attiva lentamente da cellula a cellula, non attraverso le Purkinje: il QRS si allarga (≥ 120 ms nei blocchi completi).',
    reasoning:
      'QRS largo = depolarizzazione ventricolare lenta. Cause: blocco di branca, ritmo ventricolare, preeccitazione, farmaci o iperkaliemia.',
    sources: [G('cap. 12')],
  }),
  mcq({
    id: 'q.ep.inferior_leads',
    topicId: 'cv.ep.ecg_leads',
    difficulty: 2,
    stem: 'Quali derivazioni esplorano la parete inferiore del ventricolo sinistro?',
    options: [
      ['a', 'DI, aVL, V5, V6', 'Sono le derivazioni laterali.'],
      ['b', 'V1, V2', 'Esplorano il setto.'],
      ['c', 'DII, DIII, aVF', 'Corretto: i loro poli positivi “guardano” la faccia diaframmatica.'],
      ['d', 'V3, V4', 'Esplorano la parete anteriore.'],
    ],
    correct: 'c',
    explanation:
      'DII, DIII e aVF hanno l’asse diretto verso il basso e registrano la parete inferiore; un sopraslivellamento ST in queste derivazioni suggerisce un infarto inferiore.',
    reasoning: 'Immagina la posizione del polo positivo: aVF è sul piede, DII e DIII puntano verso il basso.',
    sources: [G('cap. 11'), ESC_ACS],
  }),
  completion({
    id: 'q.ep.rate_calc',
    topicId: 'cv.ep.normal_ecg',
    difficulty: 2,
    stem: 'Con carta a 25 mm/s, se tra due onde R consecutive ci sono 4 quadrati grandi, la frequenza è circa ____ battiti al minuto.',
    answers: ['75'],
    explanation:
      'Ogni quadrato grande dura 0,2 s: 4 quadrati = 0,8 s di intervallo RR; 60 / 0,8 = 75 battiti al minuto (regola rapida: 300 / numero di quadrati grandi).',
    reasoning: 'Usa la regola del 300: 300, 150, 100, 75, 60, 50 per 1, 2, 3, 4, 5, 6 quadrati grandi.',
    sources: [G('cap. 11')],
  }),
  mcq({
    id: 'q.ep.qtc',
    topicId: 'cv.ep.ecg_basics',
    difficulty: 3,
    stem: 'Perché l’intervallo QT si corregge per la frequenza cardiaca (QTc)?',
    options: [
      [
        'a',
        'Perché il QT si accorcia fisiologicamente quando la frequenza aumenta',
        'Corretto: senza correzione un QT normale a 120 bpm sembrerebbe “corto” e uno a 50 bpm “lungo”.',
      ],
      ['b', 'Perché la carta ECG scorre a velocità diverse', 'La velocità della carta è standard (25 mm/s).'],
      [
        'c',
        'Perché l’onda T scompare a frequenze elevate',
        'L’onda T resta visibile; si accorcia insieme al potenziale d’azione.',
      ],
      ['d', 'Perché il QRS si allarga con la frequenza', 'Il QRS resta sostanzialmente stabile in un cuore normale.'],
    ],
    correct: 'a',
    explanation:
      'La durata del potenziale d’azione ventricolare si adatta al ciclo: a frequenze elevate il QT si accorcia. La formula di Bazett (QTc = QT / √RR) normalizza il QT a 60 bpm.',
    reasoning:
      'Lo stesso principio è usato nel simulatore HeartLab: la sistole si accorcia molto meno della diastole quando la frequenza sale.',
    sources: [G('cap. 11'), { sourceId: 'src.mcsharry2003' }],
  }),

  mcq({
    id: 'q.ep.sinus_p_axis',
    topicId: 'cv.ep.sinus_rhythms',
    difficulty: 1,
    stem: 'In ritmo sinusale normale, in quale derivazione l’onda P è negativa?',
    options: [
      [
        'a',
        'aVR',
        'Corretto: l’attivazione atriale va dall’alto a destra verso il basso a sinistra, cioè si allontana da aVR.',
      ],
      ['b', 'II', 'In II l’onda P sinusale è positiva, di solito la più ampia delle derivazioni periferiche.'],
      ['c', 'I', 'In I l’onda P sinusale è positiva: l’attivazione procede verso sinistra.'],
      ['d', 'aVF', 'In aVF l’onda P sinusale è positiva: l’attivazione procede verso il basso.'],
    ],
    correct: 'a',
    explanation:
      'Il nodo seno-atriale si trova in alto nell’atrio destro: il vettore di attivazione atriale punta in basso e a sinistra, quindi la P è positiva in I, II e aVF e negativa in aVR.',
    reasoning:
      'Se in II la P è negativa, l’impulso non viene dal nodo del seno: pensa a un ritmo atriale ectopico basso o a un ritmo giunzionale.',
    sources: [G('cap. 11'), G('cap. 13')],
  }),
  mcq({
    id: 'q.ep.af_ecg',
    topicId: 'cv.ep.atrial_fibrillation',
    difficulty: 1,
    stem: 'Quale coppia di reperti caratterizza la fibrillazione atriale all’ECG?',
    options: [
      [
        'a',
        'Nessuna onda P distinta e regolare; intervalli R–R senza uno schema',
        'Corretto: attivazione atriale caotica e conduzione atrioventricolare irregolare.',
      ],
      [
        'b',
        'Onde F a dente di sega a 300 al minuto; R–R regolari',
        'Sono i segni del flutter atriale con conduzione fissa.',
      ],
      [
        'c',
        'Onde P regolari più numerose dei QRS; PR che si allunga',
        'È un blocco atrioventricolare di secondo grado tipo Mobitz I.',
      ],
      ['d', 'QRS larghi a 170 al minuto con onde P dissociate', 'È il quadro di una tachicardia ventricolare.'],
    ],
    correct: 'a',
    explanation:
      'Nella fibrillazione gli atri sono attivati in modo caotico: non ci sono onde P organizzate e il nodo atrioventricolare lascia passare gli impulsi in modo irregolare, senza uno schema che si ripeta (ESC 2024).',
    reasoning:
      'Prima di dire «fibrillazione» davanti a un ritmo irregolare cerca le onde P: se ci sono e hanno un rapporto con i QRS, il ritmo è un altro.',
    sources: [AF24],
  }),
  mcq({
    id: 'q.ep.flutter_150',
    topicId: 'cv.ep.atrial_flutter',
    difficulty: 2,
    stem: 'Tachicardia regolare a QRS stretto a 150 al minuto: quale ritmo va cercato attivamente, anche se le onde atriali non si vedono bene?',
    options: [
      [
        'a',
        'Flutter atriale con conduzione 2:1',
        'Corretto: con frequenza atriale intorno a 300 e conduzione 2:1 i ventricoli battono a circa 150; un’onda F si nasconde spesso nel QRS o nella T.',
      ],
      ['b', 'Fibrillazione atriale', 'La fibrillazione dà un ritmo irregolare, non una tachicardia regolare.'],
      [
        'c',
        'Blocco atrioventricolare 2:1',
        'Nel blocco 2:1 la frequenza ventricolare è la metà di quella sinusale: di solito lenta, non 150.',
      ],
      ['d', 'Bradicardia sinusale', 'A 150 al minuto non è una bradicardia.'],
    ],
    correct: 'a',
    explanation:
      'Le linee guida ESC 2019 sulle tachicardie sopraventricolari suggeriscono di considerare il flutter con conduzione 2:1 quando la frequenza ventricolare è intorno a 150 al minuto, perché l’attività atriale del flutter è di solito tra 250 e 330 al minuto.',
    reasoning:
      'Cerca le onde F nelle derivazioni inferiori e in V1, dove sono più evidenti: una delle due onde F di ogni ciclo può cadere dentro il QRS o la T.',
    sources: [SVT19, SVT15],
  }),
  mcq({
    id: 'q.ep.wenckebach',
    topicId: 'cv.ep.av_block',
    difficulty: 2,
    stem: 'Il PR si allunga a ogni battito finché un’onda P non è seguita da un QRS, poi il ciclo ricomincia. Di che blocco si tratta?',
    options: [
      [
        'a',
        'BAV di secondo grado tipo Mobitz I (Wenckebach)',
        'Corretto: PR progressivamente più lunghi fino alla P non condotta.',
      ],
      ['b', 'BAV di secondo grado tipo Mobitz II', 'Nel Mobitz II il PR resta costante prima della P non condotta.'],
      ['c', 'BAV di primo grado', 'Nel primo grado il PR è lungo ma costante e ogni P è condotta.'],
      ['d', 'BAV di terzo grado', 'Nel terzo grado nessuna P è condotta e il PR varia senza alcun rapporto.'],
    ],
    correct: 'a',
    explanation:
      'Nel Mobitz I i PR prima e dopo la P non condotta sono diversi: si allungano progressivamente e il primo PR dopo la pausa è il più corto (ACC/AHA/HRS 2018).',
    reasoning:
      'Confronta il PR prima della pausa con quello subito dopo: se è diverso è un Mobitz I, se è uguale un Mobitz II.',
    sources: [BRADY18, G('cap. 13')],
  }),
  clinical({
    id: 'q.ep.mobitz2',
    topicId: 'cv.ep.av_block',
    difficulty: 3,
    vignette:
      'Caso didattico. Un uomo di 74 anni riferisce episodi di capogiro. L’ECG mostra onde P regolari a 80 al minuto, PR costante di 180 ms e, ogni tre P, una P non seguita da QRS; il QRS dura 140 ms con aspetto di blocco di branca destra.',
    stem: 'Quale interpretazione è corretta?',
    options: [
      [
        'a',
        'BAV di secondo grado tipo Mobitz II, probabilmente sotto il nodo atrioventricolare',
        'Corretto: PR costante con P improvvisamente non condotte, insieme a un disturbo di conduzione nelle branche, suggerisce una sede sotto il nodo.',
      ],
      [
        'b',
        'BAV di secondo grado tipo Mobitz I, sede nodale',
        'Nel Mobitz I il PR si allunga prima della P non condotta.',
      ],
      [
        'c',
        'Extrasistoli atriali non condotte',
        'Le P non condotte qui cadono puntuali, alla stessa distanza delle altre: non sono premature.',
      ],
      ['d', 'BAV di primo grado', 'Nel primo grado ogni P è condotta.'],
    ],
    correct: 'a',
    explanation:
      'Il Mobitz II è definito da PR costanti prima e dopo la P non condotta (ACC/AHA/HRS 2018). Un QRS largo indica malattia del sistema di conduzione a valle del nodo, la sede tipica del Mobitz II.',
    reasoning:
      'Riconoscerlo cambia la gestione: nel Mobitz II acquisito, senza cause reversibili, le linee guida ACC/AHA/HRS 2018 raccomandano il pacemaker definitivo anche senza sintomi.',
    sources: [BRADY18, G('cap. 13')],
  }),
  mcq({
    id: 'q.ep.rbbb_criteria',
    topicId: 'cv.ep.bundle_branch_block',
    difficulty: 2,
    stem: 'Quale reperto è un criterio del blocco di branca destra completo nell’adulto?',
    options: [
      ['a', 'rSR′ in V1 o V2 con QRS di almeno 120 ms', 'Corretto: è la morfologia tipica, con il QRS allargato.'],
      ['b', 'R larga con incisura in V6, senza onde q', 'È un criterio del blocco di branca sinistra.'],
      [
        'c',
        'Onde q settali assenti in I e V6',
        'L’assenza delle q settali è tipica del blocco di sinistra, in cui il setto si attiva da destra.',
      ],
      ['d', 'PR oltre 200 ms', 'Il PR riguarda la conduzione atrioventricolare, non quella nelle branche.'],
    ],
    correct: 'a',
    explanation:
      'Criteri AHA/ACCF/HRS 2009: QRS di almeno 120 ms; rsr′, rsR′ o rSR′ in V1 o V2; S più lunga della R, o oltre 40 ms, in I e V6; picco della R oltre 50 ms in V1 con picco normale in V5 e V6.',
    reasoning:
      'Pensa a chi si attiva per ultimo: nel blocco di destra è il ventricolo destro, anteriore e a destra, che disegna la R′ in V1 e la S terminale in I e V6.',
    sources: [IVCD],
  }),
  mcq({
    id: 'q.ep.lbbb_septal_q',
    topicId: 'cv.ep.bundle_branch_block',
    difficulty: 2,
    stem: 'Perché nel blocco di branca sinistra mancano le piccole onde q in I, V5 e V6?',
    options: [
      ['a', 'Perché il setto si attiva da destra verso sinistra', 'Corretto: il vettore iniziale va verso sinistra.'],
      [
        'b',
        'Perché il ventricolo sinistro si attiva per primo',
        'Il ventricolo sinistro si attiva per ultimo, in ritardo.',
      ],
      [
        'c',
        'Perché l’asse è deviato a destra',
        'Nel blocco di sinistra l’asse è spesso normale o deviato a sinistra, e comunque non spiega le q.',
      ],
      ['d', 'Perché il QRS è più stretto', 'Il QRS è più largo, almeno 120 ms.'],
    ],
    correct: 'a',
    explanation:
      'Normalmente il setto si attiva da sinistra verso destra e produce piccole q nelle derivazioni laterali. Con la branca sinistra bloccata l’impulso arriva al setto da destra: il vettore iniziale si dirige verso sinistra e le q laterali scompaiono (criterio AHA/ACCF/HRS 2009).',
    reasoning:
      'Collega ogni deflessione a dove va il fronte d’onda: un vettore che si avvicina all’elettrodo dà una deflessione positiva.',
    sources: [IVCD, G('cap. 12')],
  }),
  mcq({
    id: 'q.ep.vt_criteria',
    topicId: 'cv.ep.ventricular_arrhythmias',
    difficulty: 3,
    stem: 'In una tachicardia regolare a QRS largo, quale reperto ECG sostiene l’origine ventricolare?',
    options: [
      [
        'a',
        'Dissociazione atrioventricolare: onde P indipendenti dai QRS',
        'Corretto: gli atri seguono il nodo del seno, i ventricoli il focus ventricolare.',
      ],
      [
        'b',
        'Frequenza di 150 al minuto',
        'La frequenza da sola non distingue l’origine; 150 fa pensare anche a un flutter 2:1 con conduzione aberrante.',
      ],
      ['c', 'Buona tolleranza emodinamica', 'Anche una tachicardia ventricolare può essere ben tollerata.'],
      ['d', 'Età giovane del paziente', 'L’età non è un criterio ECG.'],
    ],
    correct: 'a',
    explanation:
      'Le linee guida AHA/ACC/HRS 2017 elencano tra i criteri che sostengono la tachicardia ventricolare la dissociazione atrioventricolare, un QRS oltre 140 ms, la R monofasica in aVR, la concordanza dei QRS nelle precordiali e l’assenza di complessi RS in tutte le precordiali.',
    reasoning:
      'Nell’adulto con cardiopatia strutturale una tachicardia a QRS largo è nella maggior parte dei casi ventricolare (AHA/ACC/HRS 2017).',
    sources: [VA17],
  }),

  /* ───────────────────────── Physiology ───────────────────────── */
  mcq({
    id: 'q.phys.ivc',
    topicId: 'cv.physio.cardiac_cycle',
    difficulty: 1,
    stem: 'Durante la contrazione isovolumetrica del ventricolo sinistro:',
    options: [
      [
        'a',
        'La mitrale è aperta e l’aortica chiusa',
        'Con la mitrale aperta il ventricolo si riempirebbe: è la diastole.',
      ],
      [
        'b',
        'Tutte le valvole sono chiuse e la pressione ventricolare sale rapidamente',
        'Corretto: il volume resta costante finché la pressione non supera quella aortica.',
      ],
      ['c', 'L’aortica è aperta e il volume diminuisce', 'Questa è l’eiezione.'],
      ['d', 'Tutte le valvole sono aperte', 'Non succede mai in un cuore normale.'],
    ],
    correct: 'b',
    explanation:
      'La fase inizia con la chiusura della mitrale (S1) e termina con l’apertura dell’aortica, quando la pressione ventricolare supera quella aortica (circa 80 mmHg).',
    reasoning:
      'Il nome dice tutto: “isovolumetrica” significa volume costante, possibile solo con tutte le valvole chiuse.',
    sources: [G('cap. 9')],
  }),
  mcq({
    id: 'q.phys.s1',
    topicId: 'cv.physio.heart_sounds',
    difficulty: 1,
    stem: 'Il primo tono cardiaco (S1) è dovuto a:',
    options: [
      ['a', 'Chiusura delle valvole mitrale e tricuspide', 'Corretto: segna l’inizio della sistole ventricolare.'],
      ['b', 'Chiusura delle valvole aortica e polmonare', 'Questo è il secondo tono (S2).'],
      ['c', 'Apertura delle valvole semilunari', 'L’apertura delle valvole normali è silenziosa.'],
      [
        'd',
        'Contrazione atriale',
        'Un tono legato al riempimento atriale contro un ventricolo rigido è S4, patologico nell’adulto.',
      ],
    ],
    correct: 'a',
    explanation:
      'S1 è prodotto dalla chiusura delle valvole atrioventricolari all’inizio della contrazione isovolumetrica; si ausculta meglio all’apice.',
    reasoning:
      'Toni = chiusure: S1 chiude le atrioventricolari (inizio sistole), S2 chiude le semilunari (fine sistole).',
    sources: [G('cap. 23')],
  }),
  mcq({
    id: 'q.phys.s2',
    topicId: 'cv.physio.heart_sounds',
    difficulty: 1,
    stem: 'Il secondo tono cardiaco (S2) coincide con:',
    options: [
      ['a', 'L’inizio della contrazione isovolumetrica', 'Quello è S1.'],
      [
        'b',
        'La chiusura delle valvole semilunari, all’inizio del rilasciamento isovolumetrico',
        'Corretto: coincide con l’incisura dicrota della curva aortica.',
      ],
      ['c', 'Il picco dell’onda R', 'Il picco della R precede la sistole meccanica; S2 cade dopo la fine dell’onda T.'],
      ['d', 'La fine del riempimento rapido', 'Un tono in quella fase è S3.'],
    ],
    correct: 'b',
    explanation:
      'Quando la pressione ventricolare scende sotto quella arteriosa le semilunari si chiudono (S2) e la pressione aortica mostra l’incisura dicrota.',
    reasoning: 'Sul diagramma di Wiggers S2 corrisponde all’incisura dicrota della curva aortica.',
    sources: [G('cap. 9'), G('cap. 23')],
  }),
  mcq({
    id: 'q.phys.hr_diastole',
    topicId: 'cv.physio.cardiac_cycle',
    difficulty: 2,
    stem: 'Quando la frequenza cardiaca passa da 70 a 150 battiti al minuto, quale parte del ciclo si accorcia di più?',
    options: [
      ['a', 'La contrazione isovolumetrica', 'Si accorcia poco: dipende dalla velocità di salita della pressione.'],
      ['b', 'L’eiezione', 'La sistole si accorcia molto meno della diastole.'],
      [
        'c',
        'La diastole, a partire dalla diastasi',
        'Corretto: la diastasi è la prima fase a ridursi e può scomparire.',
      ],
      ['d', 'Tutte le fasi in proporzione', 'L’accorciamento non è proporzionale: la diastole paga quasi tutto.'],
    ],
    correct: 'c',
    explanation:
      'A frequenze elevate la diastole si accorcia molto più della sistole. Il riempimento dipende allora di più dalla contrazione atriale e il flusso coronarico sinistro, che è diastolico, ha meno tempo.',
    reasoning:
      'Puoi verificarlo nell’esperimento “Frequenza cardiaca” di HeartLab: confronta la durata delle fasi a 70 e a 150 bpm.',
    sources: [G('cap. 9')],
  }),
  mcq({
    id: 'q.phys.atrial_kick',
    topicId: 'cv.physio.cardiac_cycle',
    difficulty: 2,
    stem: 'In un adulto sano a riposo, quanto contribuisce circa la contrazione atriale al riempimento ventricolare?',
    options: [
      ['a', 'Circa il 20%', 'Corretto: la maggior parte del riempimento è passiva, nella fase di riempimento rapido.'],
      ['b', 'Circa il 70%', 'Questa quota corrisponde piuttosto al riempimento passivo.'],
      ['c', 'Nulla', 'Il contributo è piccolo ma reale, e cresce in tachicardia o con ventricolo rigido.'],
      ['d', 'Il 100%', 'Il ventricolo si riempie soprattutto passivamente all’apertura della mitrale.'],
    ],
    correct: 'a',
    explanation:
      'Gli atri agiscono da pompe di innesco che aumentano il riempimento di circa il 20%. Nella fibrillazione atriale questo contributo si perde, con effetti rilevanti se il ventricolo è rigido.',
    reasoning:
      'Ragiona sulle fasi: il riempimento rapido avviene appena si apre la mitrale; la sistole atriale “completa” il riempimento a fine diastole.',
    sources: [G('cap. 9')],
  }),
  completion({
    id: 'q.phys.ef_calc',
    topicId: 'cv.physio.stroke_volume',
    difficulty: 1,
    stem: 'Volume telediastolico 120 mL, volume telesistolico 50 mL: la frazione di eiezione è circa ____%.',
    answers: ['58', '58.3', '58,3', '58%'],
    explanation: 'Gittata sistolica = 120 − 50 = 70 mL; frazione di eiezione = 70 / 120 ≈ 0,58, cioè circa 58%.',
    reasoning: 'Prima la gittata (differenza dei volumi), poi il rapporto con il volume telediastolico.',
    sources: [G('cap. 9')],
  }),
  completion({
    id: 'q.phys.co_calc',
    topicId: 'cv.physio.cardiac_output',
    difficulty: 1,
    stem: 'Gittata sistolica 70 mL e frequenza 70 battiti al minuto: la gittata cardiaca è circa ____ L/min.',
    answers: ['4.9', '4,9', '4.9 l/min', '4,9 l/min'],
    explanation: '70 mL × 70 battiti al minuto = 4900 mL/min, cioè 4,9 L/min.',
    reasoning: 'Gittata cardiaca = gittata sistolica × frequenza; converti i millilitri in litri.',
    sources: [G('cap. 20')],
  }),
  mcq({
    id: 'q.phys.frank_starling',
    topicId: 'cv.physio.frank_starling',
    difficulty: 2,
    stem: 'Secondo la legge di Frank–Starling, un aumento del ritorno venoso, a parità di altri fattori, provoca:',
    options: [
      [
        'a',
        'Una riduzione della gittata sistolica',
        'Succede solo in un cuore gravemente insufficiente sulla parte piatta della curva, non in condizioni fisiologiche.',
      ],
      [
        'b',
        'Un aumento della gittata sistolica per maggiore stiramento delle fibre',
        'Corretto: più riempimento, contrazione più forte.',
      ],
      ['c', 'Nessuna variazione della gittata', 'Il cuore adatta la gittata al ritorno venoso battito per battito.'],
      ['d', 'Solo un aumento della frequenza', 'La legge riguarda la forza di contrazione, non la frequenza.'],
    ],
    correct: 'b',
    explanation:
      'Lo stiramento ottimizza la sovrapposizione dei filamenti e aumenta la sensibilità al calcio: il ventricolo espelle il sangue in più che riceve. Così le gittate destra e sinistra restano uguali nel tempo.',
    reasoning:
      'Puoi osservarlo nell’esperimento “Frank–Starling” di HeartLab: aumenta il volume circolante e guarda il loop pressione-volume allargarsi.',
    sources: [G('cap. 9'), G('cap. 20')],
  }),
  mcq({
    id: 'q.phys.afterload_pv',
    topicId: 'cv.physio.afterload',
    difficulty: 3,
    stem: 'Aumento acuto del postcarico con contrattilità invariata: cosa succede al loop pressione-volume del ventricolo sinistro?',
    options: [
      [
        'a',
        'Il volume telesistolico aumenta e la gittata sistolica diminuisce',
        'Corretto: il ventricolo si svuota meno contro una pressione più alta.',
      ],
      [
        'b',
        'Il volume telesistolico diminuisce e la gittata aumenta',
        'È l’effetto di un aumento della contrattilità o di una riduzione del postcarico.',
      ],
      ['c', 'Il loop si sposta a destra senza cambiare forma', 'Questo descrive più un aumento del precarico.'],
      [
        'd',
        'La pendenza della relazione telesistolica aumenta',
        'La pendenza (Emax) cambia con la contrattilità, che qui è invariata.',
      ],
    ],
    correct: 'a',
    explanation:
      'Con la stessa relazione telesistolica, una pressione di eiezione più alta fa terminare la sistole a un volume maggiore: il loop diventa più alto e più stretto.',
    reasoning:
      'Il punto telesistolico deve stare sulla retta Emax: se la pressione telesistolica sale, sulla stessa retta corrisponde un volume più grande.',
    sources: [G('cap. 9'), { sourceId: 'src.boron3', locator: 'cap. 22' }],
  }),
  mcq({
    id: 'q.phys.inotrope_pv',
    topicId: 'cv.physio.contractility',
    difficulty: 3,
    stem: 'Un farmaco inotropo positivo, con precarico e postcarico invariati, modifica il loop pressione-volume così:',
    options: [
      [
        'a',
        'La relazione telesistolica diventa più ripida e il volume telesistolico diminuisce',
        'Corretto: la gittata e la frazione di eiezione aumentano.',
      ],
      [
        'b',
        'Il volume telediastolico aumenta',
        'Il volume telediastolico dipende dal riempimento, che qui non cambia.',
      ],
      [
        'c',
        'La relazione telediastolica diventa più ripida',
        'Una relazione telediastolica più ripida indica un ventricolo più rigido (disfunzione diastolica).',
      ],
      ['d', 'Il loop si restringe', 'Il loop si allarga perché il ventricolo si svuota di più.'],
    ],
    correct: 'a',
    explanation:
      'La contrattilità si rappresenta con la pendenza della relazione telesistolica (Emax): se aumenta, il ventricolo raggiunge volumi telesistolici più piccoli alla stessa pressione.',
    reasoning:
      'Separa le tre leve: precarico (punto di partenza a destra), postcarico (altezza dell’eiezione), contrattilità (pendenza Emax).',
    sources: [G('cap. 9')],
  }),
  tf({
    id: 'q.phys.pv_area',
    topicId: 'cv.physio.pv_loop',
    difficulty: 2,
    stem: 'L’area racchiusa dal loop pressione-volume rappresenta il lavoro sistolico esterno del ventricolo.',
    correct: true,
    explanation:
      'Il lavoro è l’integrale della pressione per la variazione di volume: per un ciclo completo coincide con l’area interna del loop.',
    reasoning:
      'Pressione × volume ha le dimensioni di un lavoro (energia); il ciclo chiuso ne racchiude il valore netto.',
    sources: [G('cap. 9')],
  }),
  mcq({
    id: 'q.phys.preload',
    topicId: 'cv.physio.preload',
    difficulty: 1,
    stem: 'Quale grandezza approssima meglio il precarico del ventricolo sinistro?',
    options: [
      ['a', 'Il volume telediastolico', 'Corretto: riflette lo stiramento delle fibre a fine diastole.'],
      ['b', 'La pressione aortica diastolica', 'È una componente del postcarico.'],
      ['c', 'La frazione di eiezione', 'È un indice della funzione sistolica, non del carico.'],
      ['d', 'La frequenza cardiaca', 'Non misura lo stiramento delle fibre.'],
    ],
    correct: 'a',
    explanation:
      'Il precarico è lo stiramento delle fibre prima della contrazione. Si stima con il volume telediastolico o, indirettamente, con la pressione telediastolica.',
    reasoning: 'Pre = prima della contrazione: tutto ciò che descrive la fine della diastole.',
    sources: [G('cap. 9')],
  }),
  completion({
    id: 'q.phys.map_calc',
    topicId: 'cv.physio.blood_pressure',
    difficulty: 2,
    stem: 'Pressione arteriosa 120/80 mmHg: la pressione media stimata (diastolica + un terzo della differenziale) è circa ____ mmHg.',
    answers: ['93', '93.3', '93,3'],
    explanation:
      'Differenziale = 120 − 80 = 40 mmHg; media ≈ 80 + 40/3 ≈ 93 mmHg. La stima vale a frequenze normali, quando la diastole occupa circa due terzi del ciclo.',
    reasoning: 'La media è più vicina alla diastolica perché il ciclo trascorre più tempo in diastole.',
    sources: [G('cap. 15')],
  }),
  mcq({
    id: 'q.phys.stiff_aorta',
    topicId: 'cv.physio.windkessel',
    difficulty: 2,
    stem: 'Con l’invecchiamento l’aorta diventa più rigida. Quale effetto è atteso sulla pressione arteriosa?',
    options: [
      [
        'a',
        'Aumento della sistolica e della differenziale',
        'Corretto: è il meccanismo dell’ipertensione sistolica isolata dell’anziano.',
      ],
      ['b', 'Riduzione della sistolica', 'Con una compliance ridotta la stessa gittata produce un picco maggiore.'],
      [
        'c',
        'Aumento della diastolica e riduzione della differenziale',
        'Con meno effetto Windkessel la diastolica tende invece a scendere.',
      ],
      ['d', 'Nessun effetto', 'La compliance arteriosa è uno dei determinanti della pressione pulsatoria.'],
    ],
    correct: 'a',
    explanation:
      'Un’aorta rigida accoglie meno sangue in sistole (picco più alto) e ne restituisce meno in diastole (diastolica più bassa): la differenziale aumenta.',
    reasoning: 'Pensa all’aorta come a un serbatoio elastico: meno elastico = picchi più alti e cadute più rapide.',
    sources: [G('cap. 15')],
  }),
  mcq({
    id: 'q.phys.coronary_flow',
    topicId: 'cv.physio.coronary_flow',
    difficulty: 2,
    stem: 'Il flusso nella coronaria sinistra è massimo durante:',
    options: [
      [
        'a',
        'La contrazione isovolumetrica',
        'In questa fase la compressione intramiocardica riduce il flusso, che può persino invertirsi.',
      ],
      ['b', 'L’eiezione rapida', 'La pressione aortica è alta ma il miocardio contratto comprime i vasi intramurali.'],
      ['c', 'La diastole', 'Corretto: il miocardio rilasciato non comprime più i vasi.'],
      ['d', 'In modo uguale in tutte le fasi', 'Nel ventricolo sinistro il flusso è nettamente fasico.'],
    ],
    correct: 'c',
    explanation:
      'In sistole la contrazione del ventricolo sinistro comprime i vasi intramiocardici; il flusso avviene soprattutto in diastole. La tachicardia, accorciando la diastole, riduce il tempo di perfusione.',
    reasoning: 'Collega il flusso alla compressione meccanica: massimo quando il muscolo è rilasciato.',
    sources: [G('cap. 21')],
  }),
  clinical({
    id: 'q.phys.orthostasis',
    topicId: 'cv.physio.baroreflex',
    difficulty: 2,
    vignette:
      'Caso didattico. Una studentessa di 22 anni si alza bruscamente dal letto. Per qualche secondo il sangue si accumula nelle vene degli arti inferiori e la pressione arteriosa scende.',
    stem: 'Qual è la risposta del baroriflesso?',
    options: [
      [
        'a',
        'Aumento della scarica dei barocettori e bradicardia',
        'La pressione è scesa: i barocettori scaricano di meno, non di più.',
      ],
      [
        'b',
        'Riduzione della scarica dei barocettori, aumento del tono simpatico, tachicardia e vasocostrizione',
        'Corretto: la risposta avviene in pochi secondi e riporta la pressione verso il valore di partenza.',
      ],
      [
        'c',
        'Attivazione del sistema renina-angiotensina come prima risposta',
        'Il sistema renina-angiotensina agisce in minuti-ore; il baroriflesso in secondi.',
      ],
      [
        'd',
        'Nessuna risposta, perché la pressione si normalizza da sola',
        'Senza baroriflesso si avrebbe ipotensione ortostatica sintomatica.',
      ],
    ],
    correct: 'b',
    explanation:
      'Il calo pressorio riduce lo stiramento dei seni carotidei e dell’arco aortico: il centro vasomotore aumenta il simpatico e riduce il vago, con aumento di frequenza, contrattilità e resistenze.',
    reasoning:
      'Segui l’arco riflesso: stimolo (pressione), recettore (barocettori), centro (bulbo), effettori (cuore e vasi).',
    sources: [G('cap. 18')],
  }),
  mcq({
    id: 'q.phys.renin',
    topicId: 'cv.physio.raas',
    difficulty: 2,
    stem: 'Qual è uno stimolo principale alla liberazione di renina?',
    options: [
      [
        'a',
        'Aumento della pressione di perfusione renale',
        'Un aumento della pressione riduce la liberazione di renina.',
      ],
      [
        'b',
        'Riduzione della pressione di perfusione renale',
        'Corretto: insieme a simpatico (recettori β1) e minore NaCl alla macula densa.',
      ],
      [
        'c',
        'Aumento dell’aldosterone',
        'L’aldosterone è a valle della renina e la inibisce indirettamente espandendo il volume.',
      ],
      [
        'd',
        'Aumento del peptide natriuretico atriale',
        'Il peptide natriuretico atriale inibisce la liberazione di renina.',
      ],
    ],
    correct: 'b',
    explanation:
      'Le cellule iuxtaglomerulari liberano renina quando cala la pressione nell’arteriola afferente, quando aumenta il tono simpatico e quando arriva meno NaCl alla macula densa.',
    reasoning:
      'Il sistema renina-angiotensina-aldosterone è un sistema “anti-ipotensione”: si attiva quando il rene percepisce poco volume o poca pressione.',
    sources: [G('cap. 19')],
  }),

  /* ───────────────────────── Pathology and clinic ───────────────────────── */
  mcq({
    id: 'q.path.acs_mechanism',
    topicId: 'cv.path.acs',
    difficulty: 2,
    stem: 'Qual è il meccanismo più frequente di una sindrome coronarica acuta?',
    options: [
      ['a', 'Spasmo coronarico isolato', 'È possibile ma non è il meccanismo più frequente.'],
      [
        'b',
        'Rottura o erosione di una placca aterosclerotica con trombosi sovrapposta',
        'Corretto: è il meccanismo dell’infarto di tipo 1.',
      ],
      ['c', 'Embolia coronarica da endocardite', 'È una causa rara.'],
      [
        'd',
        'Progressione lenta di una stenosi stabile',
        'La progressione lenta causa angina stabile, non una sindrome acuta.',
      ],
    ],
    correct: 'b',
    explanation:
      'La rottura del cappuccio fibroso (o l’erosione dell’endotelio) espone materiale trombogenico: si forma un trombo che riduce o interrompe il flusso.',
    reasoning: 'Acuto = evento improvviso: cerca il meccanismo trombotico, non la stenosi cronica.',
    sources: [ROB('cap. 12'), ESC_ACS],
  }),
  tf({
    id: 'q.path.stemi_contiguous',
    topicId: 'cv.path.stemi',
    difficulty: 2,
    stem: 'Per la diagnosi elettrocardiografica di STEMI il sopraslivellamento del tratto ST deve essere presente in almeno due derivazioni contigue.',
    correct: true,
    explanation:
      'Secondo la Quarta Definizione Universale, il sopraslivellamento ST di nuova insorgenza al punto J deve essere presente in almeno due derivazioni contigue, con soglie che dipendono da derivazione, sesso ed età (per esempio ≥ 1 mm nella maggior parte delle derivazioni).',
    reasoning:
      'Le derivazioni contigue guardano la stessa parete: un sopraslivellamento in una sola derivazione è meno specifico.',
    sources: [UDMI, ESC_ACS],
  }),
  clinical({
    id: 'q.path.inferior_culprit',
    topicId: 'cv.path.stemi',
    difficulty: 3,
    vignette:
      'Caso didattico. Un uomo di 62 anni, fumatore, ha da 40 minuti un dolore toracico oppressivo con sudorazione. L’ECG mostra sopraslivellamento ST in DII, DIII e aVF, con sottoslivellamento speculare in DI e aVL.',
    stem: 'Quale arteria è più probabilmente occlusa?',
    options: [
      ['a', 'Discendente anteriore', 'Darebbe sopraslivellamento nelle precordiali (V1–V4).'],
      ['b', 'Coronaria destra', 'Corretto: nella dominanza destra, la più frequente, irrora la parete inferiore.'],
      ['c', 'Tronco comune', 'Darebbe di solito sottoslivellamento diffuso con sopraslivellamento in aVR.'],
      ['d', 'Arteria polmonare', 'Non è un’arteria coronarica.'],
    ],
    correct: 'b',
    explanation:
      'Il sopraslivellamento in DII, DIII e aVF indica un infarto inferiore, causato più spesso da occlusione della coronaria destra; la circonflessa è responsabile in una minoranza di casi (soprattutto nella dominanza sinistra).',
    reasoning:
      'Derivazioni → parete → arteria: inferiori → parete inferiore → discendente posteriore → di solito coronaria destra. Nel caso reale la conferma viene dalla coronarografia.',
    sources: [ESC_ACS, G('cap. 12')],
  }),
  clinical({
    id: 'q.path.rv_infarct',
    topicId: 'cv.path.stemi',
    difficulty: 3,
    vignette:
      'Caso didattico. Durante un infarto inferiore il paziente diventa ipoteso (PA 85/50 mmHg) con turgore giugulare e polmoni liberi all’auscultazione.',
    stem: 'Quale ipotesi e quale cautela sono più appropriate?',
    options: [
      [
        'a',
        'Edema polmonare acuto: diuretico ad alte dosi',
        'I polmoni sono liberi: il quadro non è di congestione sinistra.',
      ],
      [
        'b',
        'Infarto del ventricolo destro: registrare le derivazioni destre (V3R–V4R) ed evitare nitrati e vasodilatatori',
        'Corretto: il ventricolo destro infartuato dipende dal precarico.',
      ],
      [
        'c',
        'Dissezione aortica: fibrinolisi immediata',
        'La fibrinolisi è controindicata nella dissezione e il quadro non la suggerisce.',
      ],
      [
        'd',
        'Reazione vagale: nessun provvedimento',
        'Il turgore giugulare indica un problema destro, non una semplice reazione vagale.',
      ],
    ],
    correct: 'b',
    explanation:
      'La triade ipotensione, giugulari turgide e polmoni liberi in un infarto inferiore suggerisce il coinvolgimento del ventricolo destro. Il sopraslivellamento in V4R lo supporta; nitrati e diuretici, riducendo il precarico, possono peggiorare l’ipotensione.',
    reasoning:
      'Ragiona sul precarico: un ventricolo destro che pompa male ha bisogno di riempimento; qualunque farmaco che lo riduce abbassa la gittata sinistra.',
    sources: [ESC_ACS],
  }),
  mcq({
    id: 'q.path.mi_definition',
    topicId: 'cv.clin.troponin',
    difficulty: 2,
    stem: 'Secondo la Quarta Definizione Universale, l’infarto miocardico acuto richiede:',
    options: [
      [
        'a',
        'Solo una troponina sopra il 99° percentile',
        'Questo definisce un danno miocardico, che può avere cause non ischemiche.',
      ],
      [
        'b',
        'Danno miocardico acuto (troponina sopra il 99° percentile con aumento e/o calo) più evidenza clinica di ischemia',
        'Corretto: servono sia il danno acuto sia il contesto ischemico.',
      ],
      ['c', 'Solo il dolore toracico tipico', 'Il sintomo da solo non basta.'],
      [
        'd',
        'Onde Q patologiche all’ECG',
        'Le onde Q sono un possibile criterio di infarto pregresso, non il requisito dell’infarto acuto.',
      ],
    ],
    correct: 'b',
    explanation:
      'Il danno è acuto quando la troponina ha una dinamica; diventa infarto quando si associa a ischemia (sintomi, nuove alterazioni ECG, onde Q, imaging o trombo coronarico).',
    reasoning: 'Distingui “danno” (laboratorio) da “infarto” (danno + contesto ischemico).',
    sources: [UDMI],
  }),
  mcq({
    id: 'q.clin.ecg_10min',
    topicId: 'cv.clin.chest_pain',
    difficulty: 1,
    stem: 'Nel paziente con dolore toracico sospetto per sindrome coronarica acuta, l’ECG a 12 derivazioni va eseguito e interpretato:',
    options: [
      ['a', 'Entro 10 minuti dal primo contatto medico', 'Corretto: lo raccomandano le linee guida ESC.'],
      ['b', 'Entro 1 ora', 'Troppo tardi: lo STEMI richiede una decisione di riperfusione immediata.'],
      [
        'c',
        'Dopo il risultato della troponina',
        'L’ECG non deve attendere la troponina: lo STEMI si riconosce all’ECG.',
      ],
      ['d', 'Solo se il dolore persiste', 'L’ECG è indicato anche se il dolore si è risolto.'],
    ],
    correct: 'a',
    explanation:
      'L’ECG è il primo esame: identifica lo STEMI, che richiede riperfusione immediata, senza attendere i biomarcatori.',
    reasoning: 'Nel dolore toracico il tempo è miocardio: l’esame più rapido e decisivo viene per primo.',
    sources: [ESC_ACS],
  }),
  mcq({
    id: 'q.clin.reperfusion',
    topicId: 'cv.clin.reperfusion',
    difficulty: 2,
    stem: 'In uno STEMI con sintomi iniziati da meno di 12 ore, qual è la strategia di riperfusione preferita quando può essere eseguita tempestivamente?',
    options: [
      [
        'a',
        'Angioplastica coronarica primaria (PCI)',
        'Corretto: se il tempo stimato dalla diagnosi alla riperfusione con PCI è entro 120 minuti.',
      ],
      [
        'b',
        'Fibrinolisi in ogni caso',
        'La fibrinolisi è l’alternativa quando la PCI primaria non è eseguibile in tempo.',
      ],
      [
        'c',
        'Terapia medica e coronarografia programmata dopo una settimana',
        'Lo STEMI richiede riperfusione urgente.',
      ],
      [
        'd',
        'Bypass aortocoronarico urgente come prima scelta',
        'Il bypass urgente è riservato a situazioni particolari.',
      ],
    ],
    correct: 'a',
    explanation:
      'Le linee guida ESC 2023 indicano la PCI primaria quando il tempo previsto dalla diagnosi alla riperfusione è ≤ 120 minuti; altrimenti la fibrinolisi entro 10 minuti dalla diagnosi, se non controindicata.',
    reasoning: 'Ragiona per tempi: la strategia migliore è quella che riapre l’arteria prima.',
    sources: [ESC_ACS],
  }),
  clinical({
    id: 'q.path.dissection',
    topicId: 'cv.path.aortic_dissection',
    difficulty: 3,
    vignette:
      'Caso didattico. Un uomo di 58 anni iperteso riferisce un dolore toracico improvviso, lacerante, irradiato al dorso. La pressione è 170/95 mmHg al braccio destro e 135/80 mmHg al sinistro; si ausculta un soffio diastolico nuovo.',
    stem: 'Qual è l’ipotesi principale e quale esame la conferma?',
    options: [
      [
        'a',
        'STEMI: coronarografia immediata con eparina',
        'Il quadro clinico è tipico di dissezione: l’anticoagulazione può essere molto pericolosa.',
      ],
      [
        'b',
        'Dissezione aortica: angio-TC del torace',
        'Corretto: è l’esame di riferimento nel paziente emodinamicamente stabile.',
      ],
      [
        'c',
        'Pericardite: ecocardiogramma programmato',
        'Il dolore della pericardite è pleuritico e posizionale, senza asimmetria dei polsi.',
      ],
      [
        'd',
        'Embolia polmonare: D-dimero e dimissione se negativo',
        'Il quadro non è di embolia e la dissezione va esclusa con urgenza.',
      ],
    ],
    correct: 'b',
    explanation:
      'Dolore lacerante irradiato al dorso, differenza pressoria tra le braccia e soffio di insufficienza aortica suggeriscono una dissezione dell’aorta ascendente. L’angio-TC è l’esame di riferimento nel paziente stabile.',
    reasoning:
      'Nel dolore toracico cerca i segni che distinguono le cause letali; prima di antitrombotici o fibrinolisi chiediti sempre se può essere una dissezione.',
    sources: [ESC_ACS, ROB('cap. 11')],
  }),
  clinical({
    id: 'q.path.pericarditis',
    topicId: 'cv.path.pericarditis',
    difficulty: 2,
    vignette:
      'Caso didattico. Un ragazzo di 24 anni, dopo un episodio influenzale, ha dolore toracico trafittivo che peggiora in posizione supina e con l’inspirazione e migliora sporgendosi in avanti. L’ECG mostra sopraslivellamento ST concavo e diffuso con sottoslivellamento del PR.',
    stem: 'Qual è la diagnosi più probabile?',
    options: [
      ['a', 'Pericardite acuta', 'Corretto: dolore posizionale e pleuritico con alterazioni ECG diffuse.'],
      [
        'b',
        'STEMI anteriore',
        'Lo STEMI ha un sopraslivellamento in un territorio coronarico, spesso con alterazioni speculari.',
      ],
      [
        'c',
        'Embolia polmonare',
        'L’embolia non dà tipicamente sopraslivellamento ST diffuso con sottoslivellamento del PR.',
      ],
      ['d', 'Dissezione aortica', 'Il dolore della dissezione è lacerante e improvviso, non posizionale.'],
    ],
    correct: 'a',
    explanation:
      'La pericardite acuta si diagnostica con almeno due criteri tra dolore tipico, sfregamento, alterazioni ECG diffuse (ST e PR) e versamento pericardico.',
    reasoning: 'Differenzia l’ST diffuso e concavo (pericardite) dall’ST territoriale con speculari (STEMI).',
    sources: [ESC_PERI],
  }),
  mcq({
    id: 'q.path.as_symptoms',
    topicId: 'cv.path.aortic_stenosis',
    difficulty: 2,
    stem: 'Quale soffio è tipico della stenosi aortica?',
    options: [
      ['a', 'Soffio diastolico decrescente al margine sternale sinistro', 'È il soffio dell’insufficienza aortica.'],
      [
        'b',
        'Soffio sistolico eiettivo crescendo-decrescendo al II spazio intercostale destro, irradiato alle carotidi',
        'Corretto: il flusso accelera attraverso l’orifizio ristretto durante l’eiezione.',
      ],
      ['c', 'Rullio diastolico apicale', 'È tipico della stenosi mitralica.'],
      ['d', 'Soffio olosistolico apicale irradiato all’ascella', 'È tipico dell’insufficienza mitralica.'],
    ],
    correct: 'b',
    explanation:
      'Il sangue accelera attraverso l’orifizio ristretto durante l’eiezione: il soffio è sistolico, a forma di diamante, al focolaio aortico. I sintomi tipici sono angina, sincope e dispnea da sforzo.',
    reasoning:
      'Chiediti in quale fase passa sangue attraverso la valvola malata: una stenosi della valvola di eiezione dà un soffio sistolico.',
    sources: [G('cap. 23'), ESC_VALVE, BATES],
  }),
  mcq({
    id: 'q.path.ar_pulse',
    topicId: 'cv.path.aortic_regurgitation',
    difficulty: 2,
    stem: 'Quale reperto è tipico dell’insufficienza aortica cronica significativa?',
    options: [
      [
        'a',
        'Pressione differenziale aumentata con polso “scoccante”',
        'Corretto: grande gittata in sistole, reflusso e caduta rapida in diastole.',
      ],
      ['b', 'Pressione differenziale ridotta', 'È tipica della stenosi aortica o di una gittata bassa.'],
      ['c', 'Soffio sistolico eiettivo isolato', 'Il reperto caratteristico è un soffio diastolico.'],
      ['d', 'Polso piccolo e tardivo', 'È il polso della stenosi aortica.'],
    ],
    correct: 'a',
    explanation:
      'Il ventricolo espelle una gittata grande (quella anterograda più quella che reflue), la sistolica sale; in diastole il reflusso fa cadere la diastolica.',
    reasoning:
      'Puoi osservarlo nel simulatore: con la patologia “insufficienza aortica” la curva aortica si allarga e la diastolica scende.',
    sources: [G('cap. 23'), ESC_VALVE],
  }),
  mcq({
    id: 'q.path.mr_pv',
    topicId: 'cv.path.mitral_regurgitation',
    difficulty: 3,
    stem: 'Nell’insufficienza mitralica significativa, perché il loop pressione-volume perde la fase di contrazione isovolumetrica?',
    options: [
      [
        'a',
        'Perché il sangue reflue in atrio appena la pressione ventricolare supera quella atriale',
        'Corretto: il volume cala già prima dell’apertura aortica.',
      ],
      [
        'b',
        'Perché la valvola aortica si apre prima',
        'L’apertura aortica dipende dalla pressione aortica, non dalla mitrale.',
      ],
      [
        'c',
        'Perché la contrattilità aumenta',
        'Il fenomeno è dovuto alla via di fuga verso l’atrio, non alla contrattilità.',
      ],
      [
        'd',
        'Perché il ventricolo non si riempie',
        'Al contrario: il volume telediastolico aumenta per il sangue che ritorna dall’atrio.',
      ],
    ],
    correct: 'a',
    explanation:
      'Con una mitrale incontinente il ventricolo ha una via di uscita a bassa pressione: già nella fase che dovrebbe essere isovolumetrica il volume diminuisce. Il volume telediastolico aumenta e la gittata anterograda si riduce.',
    reasoning:
      'Una fase è “isovolumetrica” solo se tutte le valvole sono chiuse: chiediti se c’è una valvola che non chiude.',
    sources: [G('cap. 23'), ESC_VALVE],
  }),
  mcq({
    id: 'q.path.ms_atrium',
    topicId: 'cv.path.mitral_stenosis',
    difficulty: 2,
    stem: 'Nella stenosi mitralica quale camera si dilata per prima e con quale complicanza aritmica tipica?',
    options: [
      [
        'a',
        'Ventricolo sinistro; tachicardia ventricolare',
        'Il ventricolo sinistro è protetto e spesso piccolo nella stenosi mitralica pura.',
      ],
      ['b', 'Atrio sinistro; fibrillazione atriale', 'Corretto: con rischio di trombi atriali ed embolia.'],
      [
        'c',
        'Atrio destro; flutter atriale',
        'L’atrio destro si dilata solo tardivamente, con l’ipertensione polmonare.',
      ],
      ['d', 'Ventricolo destro; blocco atrioventricolare', 'Non è la sequenza tipica.'],
    ],
    correct: 'b',
    explanation:
      'L’ostacolo allo svuotamento atriale aumenta pressione e volume dell’atrio sinistro; la dilatazione favorisce la fibrillazione atriale, che toglie il contributo atriale e favorisce i trombi.',
    reasoning: 'A monte di una stenosi si accumulano pressione e volume: risali la circolazione dalla valvola malata.',
    sources: [G('cap. 23'), ESC_VALVE],
  }),
  mcq({
    id: 'q.path.hfref',
    topicId: 'cv.path.heart_failure',
    difficulty: 2,
    stem: 'Secondo le linee guida ESC 2026, lo scompenso cardiaco a frazione di eiezione ridotta (HFrEF) è definito da una frazione di eiezione:',
    options: [
      [
        'a',
        '< 50%',
        'Corretto: dal 2026 l’ESC distingue due soli fenotipi, ridotta sotto il 50% e conservata dal 50% in su.',
      ],
      ['b', '≤ 40%', 'Era la soglia delle linee guida ESC 2021, superata nel 2026.'],
      ['c', '41–49%', 'Era la fascia «lievemente ridotta» (HFmrEF), abolita dalle linee guida 2026.'],
      ['d', '≥ 50%', 'È lo scompenso a frazione di eiezione conservata (HFpEF).'],
    ],
    correct: 'a',
    explanation:
      'Le linee guida ESC 2026 classificano lo scompenso in due fenotipi: frazione di eiezione ridotta (HFrEF, < 50%) e conservata (HFpEF, ≥ 50%). La fascia intermedia 41–49% delle linee guida 2021 è stata eliminata perché quei pazienti somigliano a quelli con frazione ridotta per biologia e risposta alla terapia.',
    reasoning: 'Ricorda la soglia unica del 50%. Se un testo riporta 40% e 41–49%, sta usando la classificazione 2021.',
    sources: [HF26],
  }),
  mcq({
    id: 'q.path.apo_starling',
    topicId: 'cv.path.pulmonary_oedema',
    difficulty: 2,
    stem: 'Nell’edema polmonare cardiogeno, qual è il meccanismo principale del passaggio di liquido negli alveoli?',
    options: [
      [
        'a',
        'Aumento della pressione idrostatica nei capillari polmonari',
        'Corretto: la pressione atriale sinistra elevata si trasmette a vene e capillari polmonari.',
      ],
      [
        'b',
        'Riduzione della pressione oncotica del plasma',
        'È il meccanismo degli edemi da ipoalbuminemia, non di quello cardiogeno.',
      ],
      [
        'c',
        'Aumento della permeabilità della membrana alveolo-capillare',
        'È il meccanismo dell’edema non cardiogeno, come nell’ARDS.',
      ],
      [
        'd',
        'Ostruzione dei vasi linfatici',
        'Il drenaggio linfatico protegge dall’edema, ma non è il meccanismo della forma cardiogena.',
      ],
    ],
    correct: 'a',
    explanation:
      'Quando il cuore sinistro non riesce a svuotare l’atrio, la pressione atriale sinistra sale e si trasmette alle vene e ai capillari polmonari. Superata la pressione oncotica del plasma (circa 28 mmHg), il liquido filtra nell’interstizio e poi negli alveoli.',
    reasoning: 'Ripassa le forze di Starling e chiediti quale cambia per prima se l’atrio sinistro non si svuota.',
    sources: [G('cap. 39, edema polmonare')],
  }),
  clinical({
    id: 'q.path.apo_management',
    topicId: 'cv.path.pulmonary_oedema',
    difficulty: 3,
    vignette:
      'Donna di 76 anni, ipertesa, si sveglia di notte con dispnea grave. PA 208/114 mmHg, FC 122/min, FR 34/min, SpO₂ 84% in aria ambiente, rantoli crepitanti bilaterali fino ai campi medi, espettorato schiumoso. È vigile e collaborante.',
    stem: 'Quale combinazione è la più appropriata nei primi minuti?',
    options: [
      [
        'a',
        'Ossigeno e ventilazione non invasiva, nitroglicerina e.v., furosemide e.v.',
        'Corretto: tratta ipossiemia e distress, riduce i carichi del ventricolo e la congestione.',
      ],
      [
        'b',
        'Bolo di 500 mL di cristalloidi e morfina e.v.',
        'I liquidi peggiorano la congestione; gli oppioidi non sono raccomandati di routine.',
      ],
      [
        'c',
        'Beta-bloccante e.v. per la tachicardia e attesa del NT-proBNP',
        'La tachicardia è compensatoria e la terapia non deve aspettare gli esami.',
      ],
      [
        'd',
        'Intubazione orotracheale immediata',
        'In una paziente vigile e collaborante si tenta prima la ventilazione non invasiva.',
      ],
    ],
    correct: 'a',
    explanation:
      'È un edema polmonare acuto con pressione molto alta: ossigeno con SpO₂ < 90%, ventilazione non invasiva per il distress respiratorio, vasodilatatore e.v. con pressione sistolica > 110 mmHg, diuretico dell’ansa per la congestione (ESC 2021).',
    reasoning:
      'Prima l’ossigenazione e i carichi del ventricolo; gli esami confermano la diagnosi ma non devono ritardare la terapia.',
    sources: [HF21('scompenso acuto: terapia iniziale')],
  }),
  clinical({
    id: 'q.path.cardiogenic_shock',
    topicId: 'cv.path.shock',
    difficulty: 3,
    vignette:
      'Caso didattico. Dopo un esteso infarto anteriore, un paziente ha PA 80/50 mmHg, cute fredda e sudata, oliguria, giugulari turgide e crepitii a entrambe le basi.',
    stem: 'Quale tipo di shock è più probabile?',
    options: [
      ['a', 'Ipovolemico', 'Darebbe giugulari piatte e polmoni liberi.'],
      [
        'b',
        'Distributivo (settico)',
        'Nelle fasi iniziali la cute è spesso calda e le pressioni di riempimento non sono elevate.',
      ],
      ['c', 'Cardiogeno', 'Corretto: pompa insufficiente con pressioni di riempimento elevate e congestione.'],
      ['d', 'Anafilattico', 'Manca un fattore scatenante e il quadro non è di vasodilatazione.'],
    ],
    correct: 'c',
    explanation:
      'Lo shock cardiogeno è ipoperfusione con gittata bassa e pressioni di riempimento elevate (giugulari turgide, congestione polmonare): è la principale causa di morte intraospedaliera nello STEMI.',
    reasoning:
      'Classifica lo shock con due domande: la cute è fredda o calda? Le pressioni di riempimento sono alte o basse?',
    sources: [G('cap. 24'), ESC_ACS],
  }),
  clinical({
    id: 'q.path.pe',
    topicId: 'cv.path.pulmonary_embolism',
    difficulty: 2,
    vignette:
      'Caso didattico. Una donna di 45 anni, al quinto giorno dopo un intervento ortopedico, sviluppa dispnea improvvisa, dolore toracico pleuritico e tachicardia; saturazione 89% in aria ambiente. Polpaccio destro gonfio.',
    stem: 'Qual è l’ipotesi principale?',
    options: [
      [
        'a',
        'Embolia polmonare',
        'Corretto: fattori di rischio (chirurgia, immobilità) e segni di trombosi venosa profonda.',
      ],
      [
        'b',
        'Pneumotorace spontaneo',
        'Possibile causa di dispnea, ma il contesto post-operatorio e il polpaccio gonfio orientano altrove.',
      ],
      ['c', 'Attacco di panico', 'Una desaturazione non si spiega con l’ansia.'],
      ['d', 'Pericardite acuta', 'Non spiega l’ipossiemia e i segni di trombosi venosa.'],
    ],
    correct: 'a',
    explanation:
      'Dispnea improvvisa, tachicardia e ipossiemia in un paziente con trombosi venosa profonda e immobilità suggeriscono embolia polmonare. La strategia diagnostica parte dalla probabilità clinica e, nel paziente stabile ad alta probabilità, arriva all’angio-TC polmonare.',
    reasoning:
      'Integra il contesto (fattori di rischio di Virchow) con i segni: l’embolia è una diagnosi da sospettare attivamente.',
    sources: [ESC_PE],
  }),
  mcq({
    id: 'q.path.lvh',
    topicId: 'cv.path.hypertension',
    difficulty: 2,
    stem: 'Quale adattamento del ventricolo sinistro è tipico di un sovraccarico di pressione cronico, come nell’ipertensione?',
    options: [
      ['a', 'Ipertrofia concentrica', 'Corretto: aumenta lo spessore di parete con sarcomeri aggiunti in parallelo.'],
      ['b', 'Ipertrofia eccentrica', 'È tipica del sovraccarico di volume (per esempio insufficienze valvolari).'],
      [
        'c',
        'Assottigliamento della parete',
        'Si osserva in esiti di infarto o cardiomiopatia dilatativa, non come adattamento alla pressione.',
      ],
      ['d', 'Nessun adattamento', 'Il miocardio si adatta al carico cronico.'],
    ],
    correct: 'a',
    explanation:
      'Per la legge di Laplace, l’aumento dello spessore riduce lo stress di parete a parità di pressione; il prezzo è un ventricolo più rigido, con disfunzione diastolica.',
    reasoning: 'Pressione → parete più spessa (concentrica); volume → camera più grande (eccentrica).',
    sources: [ROB('cap. 12'), G('cap. 22')],
  }),

  /* ───────────────────────── Pharmacology ───────────────────────── */
  mcq({
    id: 'q.pharm.aspirin',
    topicId: 'cv.pharm.antiplatelets',
    difficulty: 1,
    stem: 'Qual è il meccanismo d’azione antiaggregante dell’aspirina?',
    options: [
      ['a', 'Inibizione reversibile del recettore P2Y12', 'È il meccanismo del ticagrelor.'],
      [
        'b',
        'Acetilazione irreversibile della COX-1 piastrinica, con riduzione del trombossano A2',
        'Corretto: l’effetto dura per tutta la vita della piastrina.',
      ],
      ['c', 'Potenziamento dell’antitrombina', 'È il meccanismo delle eparine.'],
      ['d', 'Blocco della glicoproteina IIb/IIIa', 'È il meccanismo di altri farmaci endovenosi.'],
    ],
    correct: 'b',
    explanation:
      'Le piastrine non hanno nucleo e non risintetizzano la COX-1: l’effetto dura circa 7–10 giorni, la vita della piastrina.',
    reasoning: 'Irreversibile + cellula senza nucleo = effetto che dura quanto la cellula.',
    sources: [KATZ('cap. 34')],
  }),
  mcq({
    id: 'q.pharm.p2y12',
    topicId: 'cv.pharm.antiplatelets',
    difficulty: 2,
    stem: 'Clopidogrel, prasugrel e ticagrelor hanno in comune:',
    options: [
      [
        'a',
        'L’inibizione del recettore piastrinico P2Y12 per l’ADP',
        'Corretto: associati all’aspirina formano la doppia antiaggregazione.',
      ],
      ['b', 'L’inibizione della COX-1', 'È l’aspirina.'],
      ['c', 'L’inibizione diretta della trombina', 'È il meccanismo di altri anticoagulanti.'],
      ['d', 'L’attivazione del plasminogeno', 'È il meccanismo dei fibrinolitici.'],
    ],
    correct: 'a',
    explanation:
      'Bloccando il recettore P2Y12 riducono l’amplificazione dell’attivazione piastrinica da ADP. Clopidogrel e prasugrel sono profarmaci a legame irreversibile; il ticagrelor agisce direttamente ed è reversibile.',
    reasoning: 'Raggruppa gli antiaggreganti per bersaglio: COX-1, P2Y12, glicoproteina IIb/IIIa.',
    sources: [KATZ('cap. 34'), ESC_ACS],
  }),
  clinical({
    id: 'q.pharm.nitrate_pde5',
    topicId: 'cv.pharm.nitrates',
    difficulty: 2,
    vignette:
      'Caso didattico. Un uomo di 57 anni con dolore toracico riferisce di aver assunto sildenafil la sera prima.',
    stem: 'Perché è importante prima di somministrare un nitrato?',
    options: [
      ['a', 'Perché il sildenafil potenzia l’effetto antiaggregante', 'Non è questo il rischio principale.'],
      [
        'b',
        'Perché l’associazione con gli inibitori della PDE-5 può causare un’ipotensione grave',
        'Corretto: entrambi aumentano il cGMP nella muscolatura liscia vascolare.',
      ],
      [
        'c',
        'Perché il sildenafil blocca l’assorbimento sublinguale',
        'Non c’è un’interazione di assorbimento rilevante.',
      ],
      ['d', 'Non è rilevante', 'L’interazione è una controindicazione importante.'],
    ],
    correct: 'b',
    explanation:
      'I nitrati liberano ossido nitrico e aumentano il cGMP; gli inibitori della PDE-5 ne impediscono la degradazione. L’effetto vasodilatatore si somma e può causare ipotensione profonda.',
    reasoning: 'Due farmaci che agiscono sulla stessa via (NO-cGMP) da due punti diversi si potenziano.',
    sources: [KATZ('cap. 12'), ESC_ACS],
  }),
  mcq({
    id: 'q.pharm.heparin',
    topicId: 'cv.pharm.anticoagulants',
    difficulty: 2,
    stem: 'L’eparina non frazionata agisce:',
    options: [
      [
        'a',
        'Potenziando l’antitrombina, che inattiva soprattutto trombina e fattore Xa',
        'Corretto; il suo effetto si monitora con l’aPTT e si antagonizza con la protamina.',
      ],
      ['b', 'Inibendo la sintesi epatica dei fattori vitamina K-dipendenti', 'È il meccanismo del warfarin.'],
      ['c', 'Bloccando il recettore P2Y12', 'È un meccanismo antiaggregante.'],
      ['d', 'Attivando il plasminogeno', 'È il meccanismo dei fibrinolitici.'],
    ],
    correct: 'a',
    explanation:
      'L’eparina si lega all’antitrombina e ne accelera di molto l’azione; le eparine a basso peso molecolare agiscono soprattutto sul fattore Xa.',
    reasoning: 'Eparina = “catalizzatore” dell’anticoagulante naturale antitrombina.',
    sources: [KATZ('cap. 34')],
  }),
  mcq({
    id: 'q.pharm.beta_blockers',
    topicId: 'cv.pharm.beta_blockers',
    difficulty: 2,
    stem: 'Perché i beta-bloccanti riducono l’ischemia nell’angina da sforzo?',
    options: [
      ['a', 'Perché dilatano direttamente le coronarie', 'Non è il loro meccanismo principale.'],
      [
        'b',
        'Perché riducono frequenza e contrattilità, quindi il consumo di ossigeno, e allungano la diastole',
        'Corretto: meno richiesta e più tempo di perfusione.',
      ],
      ['c', 'Perché aumentano il precarico', 'L’effetto antiischemico non dipende dal precarico.'],
      ['d', 'Perché sciolgono il trombo', 'Non hanno attività trombolitica.'],
    ],
    correct: 'b',
    explanation:
      'Bloccando i recettori β1 riducono frequenza e inotropismo; una frequenza più bassa allunga la diastole e migliora la perfusione coronarica sinistra.',
    reasoning:
      'L’ischemia è uno squilibrio tra domanda e offerta: chiediti su quale piatto della bilancia agisce il farmaco.',
    sources: [KATZ('cap. 12')],
  }),
  mcq({
    id: 'q.pharm.acei_cough',
    topicId: 'cv.pharm.raas_inhibitors',
    difficulty: 2,
    stem: 'La tosse secca da ACE-inibitori è dovuta a:',
    options: [
      ['a', 'Accumulo di bradichinina', 'Corretto: l’ACE degrada anche la bradichinina.'],
      ['b', 'Aumento dell’angiotensina II', 'Gli ACE-inibitori riducono l’angiotensina II.'],
      ['c', 'Iperkaliemia', 'È un altro effetto avverso, non causa tosse.'],
      ['d', 'Broncospasmo da blocco β2', 'È un rischio dei beta-bloccanti non selettivi.'],
    ],
    correct: 'a',
    explanation:
      'L’enzima di conversione è anche una chininasi: inibendolo la bradichinina si accumula. I sartani (antagonisti del recettore AT1) non causano tipicamente tosse e sono l’alternativa.',
    reasoning: 'Ricorda le due funzioni dell’ACE: forma l’angiotensina II e degrada la bradichinina.',
    sources: [KATZ('cap. 11')],
  }),
  mcq({
    id: 'q.pharm.statins',
    topicId: 'cv.pharm.statins',
    difficulty: 1,
    stem: 'Le statine riducono il colesterolo LDL principalmente perché:',
    options: [
      ['a', 'Inibiscono l’assorbimento intestinale del colesterolo', 'È il meccanismo dell’ezetimibe.'],
      [
        'b',
        'Inibiscono la HMG-CoA reduttasi e aumentano l’espressione epatica dei recettori LDL',
        'Corretto: il fegato capta più LDL dal sangue.',
      ],
      ['c', 'Sequestrano gli acidi biliari', 'È il meccanismo delle resine sequestranti.'],
      ['d', 'Attivano la lipoproteina lipasi', 'Non è il loro meccanismo principale.'],
    ],
    correct: 'b',
    explanation:
      'Con meno sintesi epatica di colesterolo, l’epatocita espone più recettori LDL e rimuove più LDL dal sangue.',
    reasoning:
      'L’effetto finale (LDL più basso) passa per una risposta della cellula epatica al calo del colesterolo interno.',
    sources: [KATZ('cap. 35')],
  }),
  mcq({
    id: 'q.pharm.loop_site',
    topicId: 'cv.pharm.diuretics',
    difficulty: 1,
    stem: 'Dove agisce la furosemide?',
    options: [
      [
        'a',
        'Tratto ascendente spesso dell’ansa di Henle (cotrasportatore Na⁺-K⁺-2Cl⁻)',
        'Corretto: è il bersaglio dei diuretici dell’ansa.',
      ],
      ['b', 'Tubulo contorto distale (cotrasportatore Na⁺-Cl⁻)', 'È il bersaglio dei diuretici tiazidici.'],
      [
        'c',
        'Dotto collettore (canali del sodio sensibili all’aldosterone)',
        'È il sito dei diuretici risparmiatori di potassio.',
      ],
      ['d', 'Tubulo prossimale (anidrasi carbonica)', 'È il bersaglio dell’acetazolamide.'],
    ],
    correct: 'a',
    explanation:
      'La furosemide blocca il cotrasportatore Na⁺-K⁺-2Cl⁻ del tratto ascendente spesso, che riassorbe circa un quarto del sodio filtrato: per questo i diuretici dell’ansa sono i più potenti.',
    reasoning:
      'Associa ogni classe di diuretici al suo trasportatore lungo il nefrone: prossimale, ansa, distale, collettore.',
    sources: [KATZ('cap. 15, diuretici')],
  }),
  tf({
    id: 'q.pharm.loop_potassium',
    topicId: 'cv.pharm.diuretics',
    difficulty: 2,
    stem: 'I diuretici dell’ansa tendono a causare iperkaliemia.',
    correct: false,
    explanation:
      'Causano ipokaliemia: più sodio arriva al dotto collettore, dove viene riassorbito in cambio di potassio, e l’aldosterone è spesso attivato. L’iperkaliemia è tipica dei risparmiatori di potassio e degli antagonisti dell’aldosterone.',
    reasoning: 'Segui il sodio a valle: più sodio al dotto collettore significa più potassio perso con le urine.',
    sources: [KATZ('cap. 15, diuretici')],
  }),
  mcq({
    id: 'q.pharm.nitrates_loads',
    topicId: 'cv.pharm.nitrates',
    difficulty: 2,
    stem: 'Perché la nitroglicerina e.v. ad alte dosi è efficace nell’edema polmonare con pressione arteriosa molto alta?',
    options: [
      [
        'a',
        'Riduce il precarico con la venodilatazione e, a dosi più alte, il postcarico con la dilatazione arteriosa',
        'Corretto: abbassa entrambi i carichi del ventricolo sinistro.',
      ],
      ['b', 'Aumenta la contrattilità del ventricolo', 'Non è un inotropo positivo.'],
      ['c', 'Aumenta l’eliminazione di sodio e acqua', 'È l’azione del diuretico, non del nitrato.'],
      ['d', 'Rallenta la frequenza cardiaca', 'Al contrario, può dare tachicardia riflessa.'],
    ],
    correct: 'a',
    explanation:
      'A basse dosi prevale la venodilatazione, che riduce il ritorno venoso e la pressione di riempimento; a dosi più alte dilata anche le arterie e riduce il postcarico. In un ventricolo rigido sotto un postcarico altissimo entrambe le azioni abbassano la pressione atriale sinistra, e con lei quella dei capillari polmonari.',
    reasoning: 'Pensa ai due carichi del ventricolo e a come il farmaco agisce su ciascuno.',
    sources: [KATZ('cap. 12, nitrati'), HF21('scompenso acuto: vasodilatatori')],
  }),

  /* ───────────────────────── Semeiotics ───────────────────────── */
  mcq({
    id: 'q.clin.aortic_focus',
    topicId: 'cv.clin.auscultation',
    difficulty: 1,
    stem: 'Il focolaio di auscultazione aortico si trova:',
    options: [
      [
        'a',
        'Al II spazio intercostale destro, sul margine sternale',
        'Corretto: è il punto in cui si trasmettono meglio i suoni della valvola aortica.',
      ],
      ['b', 'Al II spazio intercostale sinistro, sul margine sternale', 'È il focolaio polmonare.'],
      ['c', 'Al IV spazio intercostale sinistro, sul margine sternale', 'È il focolaio tricuspidale.'],
      ['d', 'Al V spazio intercostale sinistro, sulla linea emiclaveare', 'È il focolaio mitralico (apice).'],
    ],
    correct: 'a',
    explanation:
      'I focolai non coincidono con la proiezione anatomica delle valvole ma con i punti in cui i loro suoni si trasmettono meglio.',
    reasoning:
      'Procedi “a Z”: aortico in alto a destra, polmonare in alto a sinistra, tricuspidale in basso al margine sternale, mitralico all’apice.',
    sources: [BATES],
  }),
  completion({
    id: 'q.clin.apex_beat',
    topicId: 'cv.clin.physical_exam',
    difficulty: 1,
    stem: 'L’itto della punta si palpa normalmente al ____ spazio intercostale sinistro, sulla linea emiclaveare.',
    answers: ['V', 'quinto', '5', '5°'],
    explanation:
      'L’itto si palpa di solito al V spazio intercostale sinistro sulla linea emiclaveare; uno spostamento in basso e a sinistra suggerisce dilatazione ventricolare.',
    reasoning: 'L’apice è formato dal ventricolo sinistro: la sua proiezione cade sul V spazio.',
    sources: [BATES, GRAY('cap. 3, Torace: cuore')],
  }),
  mcq({
    id: 'q.clin.echo_a4c_layout',
    topicId: 'cv.clin.echocardiography',
    difficulty: 1,
    stem: 'Nella vista apicale 4 camere, con la convenzione dell’ecocardiografia dell’adulto, dove compare il ventricolo sinistro?',
    options: [
      [
        'a',
        'A destra dello schermo, con la punta in alto al centro',
        'Corretto: le sezioni sinistre sono a destra dello schermo e la punta del ventricolo sinistro è in alto al centro.',
      ],
      ['b', 'A sinistra dello schermo, con la punta in alto', 'A sinistra compaiono le sezioni destre.'],
      [
        'c',
        'In basso al centro, con gli atri in alto',
        'Dalla punta la sonda guarda verso la base: la punta è in alto, gli atri in basso.',
      ],
      [
        'd',
        'Al centro, tagliato di traverso come un anello',
        'È l’aspetto del ventricolo sinistro nell’asse corto parasternale.',
      ],
    ],
    correct: 'a',
    explanation:
      'Nella 4 camere apicale la sonda è sull’itto della punta con il repere verso il lato sinistro del paziente: la punta del ventricolo sinistro è in alto al centro, le sezioni sinistre a destra e le destre a sinistra.',
    reasoning:
      'Il lato del repere compare a destra dello schermo: verso quale lato del paziente guarda il repere in apicale?',
    sources: [ASE_TTE('§ IV.C.1; tabella 2.14')],
  }),
  mcq({
    id: 'q.clin.echo_psax_from_plax',
    topicId: 'cv.clin.echocardiography',
    difficulty: 2,
    stem: 'Partendo dalla parasternale asse lungo, come si ottiene l’asse corto parasternale?',
    options: [
      [
        'a',
        'Ruotando la sonda di 90° in senso orario, con il repere verso la spalla sinistra',
        'Corretto: è il gesto descritto dalla linea guida ASE.',
      ],
      [
        'b',
        'Ruotando la sonda di 90° in senso antiorario, con il repere verso la spalla destra',
        'Nell’asse lungo il repere guarda già la spalla destra; verso l’asse corto si ruota in senso orario.',
      ],
      ['c', 'Spostando la sonda sull’itto della punta', 'Così si cambia finestra e si passa alle viste apicali.'],
      [
        'd',
        'Inclinando il fascio verso la punta, senza ruotare',
        'L’inclinazione sposta il piano lungo il cuore ma non trasforma un asse lungo in un asse corto.',
      ],
    ],
    correct: 'a',
    explanation:
      'Dalla parasternale asse lungo (repere verso la spalla destra, ore 9–10) una rotazione di 90° in senso orario porta il repere verso la spalla sinistra: il piano diventa perpendicolare all’asse lungo del ventricolo sinistro.',
    reasoning: 'Asse lungo e asse corto sono piani perpendicolari che condividono la direzione del fascio.',
    sources: [ASE_TTE('§ II.A, § IV.B; tabella 2.7')],
  }),
  mcq({
    id: 'q.clin.echo_a2c',
    topicId: 'cv.clin.echocardiography',
    difficulty: 2,
    stem: 'Quale vista apicale mostra solo le sezioni sinistre: ventricolo sinistro, mitrale e atrio sinistro?',
    options: [
      [
        'a',
        'La 2 camere, circa 60° in senso antiorario dalla 4 camere',
        'Corretto: la rotazione lascia fuori dal piano le sezioni destre.',
      ],
      [
        'b',
        'La 5 camere',
        'Aggiunge alla 4 camere il tratto di efflusso e la valvola aortica, ma le sezioni destre restano nel piano.',
      ],
      ['c', 'La 4 camere', 'Mostra tutte e quattro le camere.'],
      ['d', 'La sottocostale 4 camere', 'È un’altra finestra, e anch’essa mostra le quattro camere.'],
    ],
    correct: 'a',
    explanation:
      'Dalla 4 camere una rotazione di circa 60° in senso antiorario porta alla 2 camere, con ventricolo sinistro, mitrale e atrio sinistro; altri 60° circa portano alla 3 camere, che aggiunge il tratto di efflusso e la valvola aortica.',
    reasoning:
      'Pensa a quale piano passa per l’asse lungo del ventricolo sinistro senza attraversare il ventricolo destro.',
    sources: [ASE_TTE('tabelle 2.19 e 2.21')],
  }),
  mcq({
    id: 'q.clin.echo_psax_levels',
    topicId: 'cv.clin.echocardiography',
    difficulty: 2,
    stem: 'Nell’asse corto parasternale vedi l’anello del ventricolo sinistro con i due muscoli papillari. Per arrivare al livello della valvola aortica devi:',
    options: [
      [
        'a',
        'Inclinare il fascio verso la base del cuore',
        'Corretto: inclinando verso la base si passa dalla mitrale alla valvola aortica e ai grandi vasi.',
      ],
      ['b', 'Inclinare il fascio verso la punta', 'Così si scende verso l’apice del ventricolo sinistro.'],
      ['c', 'Ruotare la sonda di 90°', 'Una rotazione di 90° trasforma l’asse corto in un piano longitudinale.'],
      [
        'd',
        'Passare alla finestra sottocostale',
        'Per scorrere i livelli dell’asse corto basta inclinare la sonda nella stessa finestra.',
      ],
    ],
    correct: 'a',
    explanation:
      'I livelli dell’asse corto parasternale (grandi vasi, valvola aortica, mitrale, muscoli papillari, apice) si ottengono inclinando la sonda dalla base verso la punta, senza cambiare finestra.',
    reasoning: 'L’inclinazione fa scorrere il piano lungo l’asse del cuore; la rotazione lo gira attorno al fascio.',
    sources: [ASE_TTE('§ IV.B; tabelle 2.7–2.13')],
  }),
  mcq({
    id: 'q.clin.jvp',
    topicId: 'cv.clin.physical_exam',
    difficulty: 2,
    stem: 'La pressione venosa giugulare, valutata alla giugulare interna destra, riflette:',
    options: [
      [
        'a',
        'La pressione atriale destra',
        'Corretto: la giugulare interna destra è in continuità diretta con l’atrio destro.',
      ],
      ['b', 'La pressione arteriosa sistolica', 'È una pressione venosa, non arteriosa.'],
      ['c', 'La pressione in arteria polmonare', 'La giugulare non riflette direttamente le pressioni polmonari.'],
      ['d', 'La pressione atriale sinistra', 'L’atrio sinistro non comunica con il sistema venoso sistemico.'],
    ],
    correct: 'a',
    explanation:
      'Senza valvole interposte, la colonna di sangue nella giugulare interna destra “misura” la pressione dell’atrio destro: è aumentata nello scompenso destro, nel tamponamento e nell’infarto del ventricolo destro.',
    reasoning: 'Segui la continuità anatomica: giugulare interna destra → vena cava superiore → atrio destro.',
    sources: [BATES],
  }),

  /* ───────────────────────── Open questions ───────────────────────── */
  open({
    id: 'q.open.cardiac_cycle',
    topicId: 'cv.physio.cardiac_cycle',
    difficulty: 2,
    stem: 'Descrivi le fasi del ciclo cardiaco del ventricolo sinistro e lo stato delle valvole in ciascuna.',
    modelAnswer:
      'Il ciclo inizia con la sistole atriale, che completa il riempimento a mitrale aperta. La sistole ventricolare comincia con la contrazione isovolumetrica: la mitrale si chiude (S1) e, con tutte le valvole chiuse, la pressione sale finché supera quella aortica e la valvola aortica si apre. Segue l’eiezione, rapida e poi ridotta. Quando la pressione ventricolare scende sotto quella aortica la valvola aortica si chiude (S2) e inizia il rilasciamento isovolumetrico, di nuovo a valvole chiuse. Quando la pressione ventricolare scende sotto quella atriale la mitrale si apre: riempimento rapido, poi diastasi, poi una nuova sistole atriale.',
    keyPoints: [
      { text: 'Contrazione isovolumetrica a valvole chiuse', keywords: [['isovolum'], ['chius']] },
      {
        text: 'Apertura aortica quando la pressione ventricolare supera quella aortica',
        keywords: [['aortic'], ['apre', 'apertura', 'aperta']],
      },
      { text: 'Eiezione rapida e ridotta', keywords: [['eiezion']] },
      {
        text: 'Chiusura aortica (S2) e rilasciamento isovolumetrico',
        keywords: [['rilasciamento', 'rilassamento'], ['isovolum']],
      },
      {
        text: 'Apertura mitralica e riempimento rapido, diastasi, sistole atriale',
        keywords: [['riempimento'], ['mitral']],
      },
      {
        text: 'Toni: S1 alla chiusura delle atrioventricolari, S2 alle semilunari',
        keywords: [
          ['s1', 'primo tono'],
          ['s2', 'secondo tono'],
        ],
      },
    ],
    explanation: 'Le fasi sono definite dallo stato delle valvole, che a sua volta dipende dai gradienti di pressione.',
    reasoning:
      'Costruisci la risposta seguendo le pressioni: ogni apertura e chiusura avviene quando due curve di pressione si incrociano.',
    sources: [G('cap. 9')],
  }),
  open({
    id: 'q.open.frank_starling',
    topicId: 'cv.physio.frank_starling',
    difficulty: 2,
    stem: 'Spiega la legge di Frank–Starling e il suo significato fisiologico.',
    modelAnswer:
      'Entro limiti fisiologici, quanto più il ventricolo si riempie in diastole tanto più forte è la contrazione successiva e maggiore la gittata sistolica. Il meccanismo è cellulare: lo stiramento ottimizza la sovrapposizione di actina e miosina e aumenta la sensibilità dei miofilamenti al calcio. Il significato è che il cuore pompa automaticamente il sangue che riceve: le gittate dei due ventricoli restano uguali nel tempo senza bisogno di controllo nervoso. In un cuore insufficiente la curva si appiattisce e aumenti del precarico producono soprattutto congestione.',
    keyPoints: [
      {
        text: 'Più riempimento (precarico) produce una gittata maggiore',
        keywords: [
          ['riempimento', 'precarico', 'telediastolico', 'ritorno venoso'],
          ['gittata', 'forza', 'contrazione'],
        ],
      },
      {
        text: 'Meccanismo: sovrapposizione dei filamenti e sensibilità al calcio',
        keywords: [['actina', 'miosina', 'sarcomer', 'filament', 'calcio']],
      },
      { text: 'Bilanciamento delle gittate destra e sinistra', keywords: [['destr'], ['sinistr']] },
      {
        text: 'Nel cuore insufficiente la curva si appiattisce',
        keywords: [
          ['insufficien', 'scompenso'],
          ['piatt', 'appiatt', 'congestion'],
        ],
      },
    ],
    explanation: 'È un meccanismo intrinseco di adattamento della gittata al ritorno venoso, battito per battito.',
    reasoning:
      'Struttura la risposta: definizione, meccanismo cellulare, significato fisiologico, implicazione clinica.',
    sources: [G('cap. 9'), G('cap. 20')],
  }),
  open({
    id: 'q.open.stemi_first_steps',
    topicId: 'cv.path.stemi',
    difficulty: 3,
    stem: 'In un caso didattico di sospetto STEMI, quali sono i passaggi iniziali della gestione e perché?',
    modelAnswer:
      'Si registra e interpreta un ECG a 12 derivazioni entro 10 minuti dal primo contatto medico. Se mostra un sopraslivellamento ST in almeno due derivazioni contigue si attiva subito la rete per la riperfusione: angioplastica primaria se eseguibile entro 120 minuti dalla diagnosi, altrimenti fibrinolisi se non controindicata. Si monitorano ritmo e parametri vitali con il defibrillatore disponibile, si somministra aspirina e si tratta il dolore; l’ossigeno solo se la saturazione è bassa. Si cercano le controindicazioni e le diagnosi alternative pericolose, come la dissezione aortica. Questa è una simulazione educativa, non un protocollo clinico.',
    keyPoints: [
      {
        text: 'ECG a 12 derivazioni entro 10 minuti',
        keywords: [
          ['ecg', 'elettrocardiogramma'],
          ['10', 'dieci'],
        ],
      },
      {
        text: 'Riperfusione urgente: PCI primaria entro i tempi o fibrinolisi',
        keywords: [['riperfusion', 'pci', 'angioplastica', 'fibrinolis']],
      },
      { text: 'Monitoraggio del ritmo e defibrillatore disponibile', keywords: [['monitor', 'defibrillat']] },
      { text: 'Aspirina', keywords: [['aspirina', 'acido acetilsalicilico', 'antiaggreg']] },
      { text: 'Ossigeno solo se ipossiemia', keywords: [['ossigeno'], ['saturazion', 'ipossi', 'solo se']] },
      { text: 'Escludere la dissezione aortica prima di terapie antitrombotiche', keywords: [['dissezion']] },
    ],
    explanation: 'Ogni passaggio riduce il tempo all’apertura dell’arteria o il rischio di aritmie e complicanze.',
    reasoning:
      'Ordina le azioni per impatto sul tempo all’apertura dell’arteria: diagnosi (ECG), decisione (riperfusione), sicurezza (monitoraggio).',
    sources: [ESC_ACS],
  }),
  mcq({
    id: 'q.clin.np_rule_out',
    topicId: 'cv.clin.natriuretic_peptides',
    difficulty: 2,
    stem: 'Nella dispnea acuta, quale valore rende improbabile lo scompenso cardiaco secondo le linee guida ESC 2021?',
    options: [
      ['a', 'NT-proBNP < 300 pg/mL', 'Corretto: è la soglia di esclusione in acuto (per il BNP è 100 pg/mL).'],
      ['b', 'NT-proBNP < 3000 pg/mL', 'Troppo alta: molti pazienti con scompenso hanno valori inferiori.'],
      ['c', 'BNP < 400 pg/mL', 'Troppo alta per escludere lo scompenso: la soglia del BNP è 100 pg/mL.'],
      [
        'd',
        'Troponina T hs < 14 ng/L',
        'È il limite di riferimento della troponina: non serve a escludere lo scompenso.',
      ],
    ],
    correct: 'a',
    explanation:
      'Soglie di esclusione in acuto (ESC 2021): BNP < 100 pg/mL, NT-proBNP < 300 pg/mL, MR-proANP < 120 pg/mL. Il valore predittivo negativo è alto; i valori elevati vanno interpretati perché età, insufficienza renale, fibrillazione atriale ed embolia polmonare li aumentano.',
    reasoning:
      'I peptidi natriuretici servono soprattutto a escludere: ricorda le soglie basse, 100 per il BNP e 300 per l’NT-proBNP.',
    sources: [HF21('peptidi natriuretici nella diagnosi dello scompenso acuto')],
  }),
  tf({
    id: 'q.clin.dyspnoea_wheeze',
    topicId: 'cv.clin.acute_dyspnoea',
    difficulty: 2,
    stem: 'La presenza di sibili espiratori esclude che una dispnea acuta sia di origine cardiaca.',
    correct: false,
    explanation:
      'Nell’edema polmonare l’edema delle pareti bronchiali può dare sibili («asma cardiaco»). Ortopnea, rantoli bilaterali, turgore giugulare, edemi, ecografia polmonare e peptidi natriuretici aiutano a riconoscerlo.',
    reasoning: 'Un segno isolato raramente decide: valuta il quadro intero prima di scegliere la causa.',
    sources: [{ sourceId: 'src.bates13', locator: 'cap. 8, torace e polmoni' }],
  }),
  ...AF_CLINICAL_QUESTIONS,
  ...CELL_QUESTIONS,
];

export const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

/**
 * Six-question diagnostic used during onboarding: one per area, recall and
 * understanding only, so the starting map of strengths is not built on
 * trick questions.
 */
export const DIAGNOSTIC_QUESTION_IDS = [
  'q.anat.apex',
  'q.phys.ivc',
  'q.ep.pr_interval',
  'q.phys.frank_starling',
  'q.clin.ecg_10min',
  'q.pharm.aspirin',
] as const;
