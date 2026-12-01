import type { OralRubric, SourceRef } from './schema';

const G = (locator: string): SourceRef => ({ sourceId: 'src.guyton14', locator });
const GRAY = (locator: string): SourceRef => ({ sourceId: 'src.grays_students4', locator });
const ESC_ACS: SourceRef = { sourceId: 'src.esc_acs_2023' };
const UDMI: SourceRef = { sourceId: 'src.udmi4' };

/**
 * Oral-exam rubrics. Coverage is measured on the normalised transcript
 * (lower case, no accents): a key point is covered when every keyword group
 * matches at least one of its stems. Misconception patterns are regular
 * expressions over the same normalised text. Scores are formative feedback,
 * never a prediction of a real exam grade.
 */
export const ORAL_RUBRICS: OralRubric[] = [
  {
    id: 'oral.cardiac_cycle',
    topicId: 'cv.physio.cardiac_cycle',
    title: 'Il ciclo cardiaco',
    intro:
      'Simulazione di interrogazione di fisiologia sul ciclo cardiaco. Rispondi come faresti all’esame: struttura, termini corretti, nessi causa-effetto.',
    questions: [
      {
        id: 'oral.cardiac_cycle.phases',
        prompt: 'Mi descriva le fasi del ciclo cardiaco del ventricolo sinistro.',
        topicId: 'cv.physio.cardiac_cycle',
        keyPoints: [
          {
            id: 'ivc',
            text: 'Contrazione isovolumetrica con tutte le valvole chiuse',
            keywords: [['isovolum'], ['contrazion']],
            weight: 1.5,
            followUp: 'Cosa succede alla pressione e al volume durante la contrazione isovolumetrica?',
          },
          {
            id: 'ejection',
            text: 'Eiezione dopo l’apertura della valvola aortica',
            keywords: [['eiezion'], ['aortic']],
            weight: 1,
            followUp: 'Quando si apre la valvola aortica?',
          },
          {
            id: 'ivr',
            text: 'Rilasciamento isovolumetrico dopo la chiusura aortica',
            keywords: [['rilasciament', 'rilassament'], ['isovolum']],
            weight: 1.5,
            followUp: 'Che cosa delimita il rilasciamento isovolumetrico?',
          },
          {
            id: 'filling',
            text: 'Riempimento rapido, diastasi e sistole atriale',
            keywords: [['riempiment'], ['diastasi', 'sistole atriale', 'contrazione atriale']],
            weight: 1,
            followUp: 'Quanto contribuisce la sistole atriale al riempimento?',
          },
          {
            id: 'valves',
            text: 'Le fasi sono definite dallo stato delle valvole e dai gradienti di pressione',
            keywords: [['valvol'], ['pression']],
            weight: 1,
            followUp: 'Da cosa dipende l’apertura di una valvola?',
          },
        ],
        misconceptions: [
          {
            patterns: ['s1.{0,60}(semilunar|aortic)', 'primo tono.{0,60}(semilunar|aortic)'],
            correction:
              'S1 è dovuto alla chiusura delle valvole atrioventricolari (mitrale e tricuspide), non delle semilunari.',
          },
          {
            patterns: ['isovolumetric\\w*.{0,60}valvol\\w* (aperte|aperta)'],
            correction:
              'Nelle fasi isovolumetriche tutte le valvole sono chiuse: è per questo che il volume non cambia.',
          },
        ],
      },
      {
        id: 'oral.cardiac_cycle.sounds',
        prompt: 'Dove collocherebbe i toni cardiaci nel ciclo, e perché?',
        topicId: 'cv.physio.heart_sounds',
        keyPoints: [
          {
            id: 's1',
            text: 'S1: chiusura di mitrale e tricuspide, inizio della contrazione isovolumetrica',
            keywords: [
              ['s1', 'primo tono'],
              ['mitral', 'atrioventricolar', 'tricuspid'],
            ],
            weight: 1.5,
            followUp: 'Dove si ausculta meglio il primo tono?',
          },
          {
            id: 's2',
            text: 'S2: chiusura delle semilunari, inizio del rilasciamento isovolumetrico',
            keywords: [
              ['s2', 'secondo tono'],
              ['semilunar', 'aortic', 'polmonar'],
            ],
            weight: 1.5,
            followUp: 'Perché il secondo tono si sdoppia in inspirazione?',
          },
          {
            id: 'closures',
            text: 'I toni nascono dalle chiusure valvolari, le aperture normali sono silenziose',
            keywords: [['chiusur']],
            weight: 1,
            followUp: 'Esistono toni legati all’apertura delle valvole?',
          },
        ],
        misconceptions: [
          {
            patterns: ['apertura.{0,40}(s1|primo tono)', '(s1|primo tono).{0,40}apertura'],
            correction: 'I toni normali sono dovuti alle chiusure valvolari; le aperture normali sono silenziose.',
          },
          {
            patterns: [
              's1.{0,60}semilunar',
              'primo tono.{0,60}semilunar',
              's2.{0,60}(mitral|tricuspid|atrioventricolar)',
            ],
            correction: 'S1 nasce dalla chiusura delle valvole atrioventricolari, S2 da quella delle semilunari.',
          },
        ],
      },
      {
        id: 'oral.cardiac_cycle.hr',
        prompt: 'Se la frequenza cardiaca raddoppia, quali fasi si accorciano di più?',
        topicId: 'cv.physio.cardiac_cycle',
        keyPoints: [
          {
            id: 'diastole',
            text: 'Si accorcia soprattutto la diastole',
            keywords: [['diastol']],
            weight: 1.5,
            followUp: 'Perché la sistole si accorcia meno?',
          },
          {
            id: 'diastasis',
            text: 'La diastasi è la prima a ridursi',
            keywords: [['diastasi']],
            weight: 1,
            followUp: 'Che cosa succede al contributo atriale a frequenze alte?',
          },
          {
            id: 'coronary',
            text: 'Meno tempo per il riempimento e per il flusso coronarico sinistro',
            keywords: [['coronar', 'riempiment']],
            weight: 1,
            followUp: 'Perché la tachicardia può causare ischemia?',
          },
        ],
        misconceptions: [
          {
            patterns: ['(tutte le fasi|ogni fase).{0,40}(stesso modo|proporzion)'],
            correction: 'Le fasi non si accorciano in proporzione: la diastole si riduce molto più della sistole.',
          },
        ],
      },
      {
        id: 'oral.cardiac_cycle.pv',
        prompt: 'Mi disegni a parole il loop pressione-volume e mi dica cosa rappresenta la sua area.',
        topicId: 'cv.physio.pv_loop',
        keyPoints: [
          {
            id: 'corners',
            text: 'Quattro angoli: chiusura mitrale, apertura aortica, chiusura aortica, apertura mitrale',
            keywords: [['mitral'], ['aortic']],
            weight: 1,
            followUp: 'In quale angolo si trova il volume telesistolico?',
          },
          {
            id: 'work',
            text: 'L’area è il lavoro sistolico',
            keywords: [['area'], ['lavoro']],
            weight: 1.5,
            followUp: 'Come cambia l’area aumentando il postcarico?',
          },
          {
            id: 'espvr',
            text: 'La relazione telesistolica rappresenta la contrattilità',
            keywords: [['telesistolic', 'emax', 'espvr'], ['contrattilit']],
            weight: 1,
            followUp: 'Che cosa sposta la relazione telesistolica?',
          },
        ],
        misconceptions: [],
      },
    ],
    sources: [G('cap. 9'), G('cap. 23')],
    status: 'draft',
  },
  {
    id: 'oral.heart_anatomy',
    topicId: 'cv.heart',
    title: 'Anatomia del cuore',
    intro:
      'Interrogazione di anatomia: camere, valvole, apparato sottovalvolare, scheletro fibroso. Usa la nomenclatura anatomica e collega la forma alla funzione.',
    questions: [
      {
        id: 'oral.heart_anatomy.surfaces',
        prompt: 'Mi descriva la posizione del cuore e quali camere formano le sue facce.',
        topicId: 'cv.heart',
        keyPoints: [
          {
            id: 'mediastinum',
            text: 'Nel mediastino medio, nel pericardio',
            keywords: [['mediastin']],
            weight: 1,
            followUp: 'Quali strutture si trovano dietro al cuore?',
          },
          {
            id: 'base',
            text: 'Base posteriore formata dall’atrio sinistro',
            keywords: [['base', 'posterior'], ['atrio sinistro']],
            weight: 1,
            followUp: 'Con quale organo è in rapporto l’atrio sinistro?',
          },
          {
            id: 'anterior',
            text: 'Faccia anteriore formata soprattutto dal ventricolo destro',
            keywords: [['anterior', 'sternocostal'], ['ventricolo destro']],
            weight: 1,
            followUp: 'Perché il ventricolo destro è esposto nei traumi?',
          },
          {
            id: 'apex',
            text: 'Apice formato dal ventricolo sinistro',
            keywords: [['apice'], ['ventricolo sinistro']],
            weight: 1,
            followUp: 'Dove si palpa l’itto della punta?',
          },
        ],
        misconceptions: [
          {
            patterns: ['apice.{0,40}ventricolo destro'],
            correction: 'L’apice è formato dal ventricolo sinistro; il destro forma gran parte della faccia anteriore.',
          },
        ],
      },
      {
        id: 'oral.heart_anatomy.valves',
        prompt: 'Mi parli delle valvole atrioventricolari e del loro apparato sottovalvolare.',
        topicId: 'cv.heart.mitral_valve',
        keyPoints: [
          {
            id: 'leaflets',
            text: 'Mitrale a due lembi, tricuspide a tre',
            keywords: [['mitral'], ['due', '2'], ['tricuspid']],
            weight: 1.5,
            followUp: 'Come si chiamano i lembi della mitrale?',
          },
          {
            id: 'chordae',
            text: 'Corde tendinee collegano i lembi ai muscoli papillari',
            keywords: [['corde tendinee', 'corde'], ['papillar']],
            weight: 1.5,
            followUp: 'Quando si contraggono i muscoli papillari?',
          },
          {
            id: 'prolapse',
            text: 'L’apparato impedisce il prolasso dei lembi in sistole',
            keywords: [['prolass', 'eversion', 'reflusso', 'rigurgit']],
            weight: 1,
            followUp: 'Cosa succede se si rompe un muscolo papillare?',
          },
          {
            id: 'papillary_lv',
            text: 'Nel ventricolo sinistro: papillari anterolaterale e posteromediale',
            keywords: [['anterolateral'], ['posteromedial']],
            weight: 1,
            followUp: 'Quale dei due è più vulnerabile all’ischemia e perché?',
          },
        ],
        misconceptions: [
          {
            patterns: ['mitrale.{0,30}(tre|3) lembi', 'mitrale.{0,30}tricuspid'],
            correction: 'La mitrale ha due lembi (anteriore e posteriore); la valvola a tre lembi è la tricuspide.',
          },
          {
            patterns: ['papillar\\w*.{0,60}apr\\w+ la valvol'],
            correction:
              'I muscoli papillari non aprono la valvola: contraendosi in sistole tendono le corde e impediscono il prolasso.',
          },
        ],
      },
      {
        id: 'oral.heart_anatomy.skeleton',
        prompt: 'Che cos’è lo scheletro fibroso del cuore e perché è importante?',
        topicId: 'cv.heart.fibrous_skeleton',
        keyPoints: [
          {
            id: 'rings',
            text: 'Anelli fibrosi attorno agli orifizi valvolari',
            keywords: [['anell', 'anul'], ['fibros']],
            weight: 1,
            followUp: 'Quanti anelli fibrosi ci sono?',
          },
          {
            id: 'support',
            text: 'Sostegno meccanico alle valvole e inserzione del miocardio',
            keywords: [['sostegn', 'support', 'inserzion', 'ancorag']],
            weight: 1,
            followUp: 'Che cosa succede se un anello si dilata?',
          },
          {
            id: 'insulation',
            text: 'Isolamento elettrico tra atri e ventricoli, salvo il fascio di His',
            keywords: [['isol'], ['his']],
            weight: 1.5,
            followUp: 'Che cosa succede in presenza di una via accessoria?',
          },
        ],
        misconceptions: [],
      },
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), { sourceId: 'src.ta2' }],
    status: 'draft',
  },
  {
    id: 'oral.coronary_stemi',
    topicId: 'cv.path.stemi',
    title: 'Coronarie e STEMI',
    intro:
      'Interrogazione integrata anatomia-clinica: dalle arterie coronarie all’infarto con sopraslivellamento ST. Caso didattico, non un protocollo clinico.',
    questions: [
      {
        id: 'oral.coronary_stemi.anatomy',
        prompt: 'Mi descriva l’anatomia delle arterie coronarie e il concetto di dominanza.',
        topicId: 'cv.coronary',
        keyPoints: [
          {
            id: 'origin',
            text: 'Origine dai seni aortici destro e sinistro',
            keywords: [['sen'], ['aortic']],
            weight: 1,
            followUp: 'Perché il flusso coronarico sinistro è soprattutto diastolico?',
          },
          {
            id: 'left',
            text: 'Il tronco comune si divide in discendente anteriore e circonflessa',
            keywords: [['discendente anteriore', 'iva', 'lad'], ['circonfless']],
            weight: 1.5,
            followUp: 'Quali territori irrora la discendente anteriore?',
          },
          {
            id: 'right',
            text: 'La coronaria destra decorre nel solco atrioventricolare destro',
            keywords: [['coronaria destra', 'cdx', 'rca']],
            weight: 1,
            followUp: 'Quali strutture del sistema di conduzione irrora spesso?',
          },
          {
            id: 'dominance',
            text: 'Dominanza definita dall’origine della discendente posteriore',
            keywords: [['dominan'], ['discendente posteriore', 'interventricolare posterior']],
            weight: 1.5,
            followUp: 'Qual è la dominanza più frequente?',
          },
        ],
        misconceptions: [
          {
            patterns: ['dominan\\w*.{0,60}(calibro|piu grande|piu grosso)'],
            correction:
              'La dominanza non dipende dal calibro ma dall’arteria che dà origine alla discendente posteriore.',
          },
        ],
      },
      {
        id: 'oral.coronary_stemi.ecg',
        prompt: 'Come collega le derivazioni ECG con sopraslivellamento ST all’arteria responsabile?',
        topicId: 'cv.ep.ecg_leads',
        keyPoints: [
          {
            id: 'inferior',
            text: 'DII, DIII, aVF: parete inferiore, di solito coronaria destra',
            keywords: [
              ['dii', 'd2', 'diii', 'd3', 'avf', 'inferior'],
              ['destra', 'rca', 'cdx'],
            ],
            weight: 1.5,
            followUp: 'Quali derivazioni aggiungerebbe per cercare un coinvolgimento del ventricolo destro?',
          },
          {
            id: 'anterior',
            text: 'V1–V4: parete anteriore e setto, discendente anteriore',
            keywords: [
              ['v1', 'v2', 'v3', 'v4', 'precordial', 'anterior'],
              ['discendente anteriore', 'iva', 'lad'],
            ],
            weight: 1.5,
            followUp: 'Che cosa suggerisce un sopraslivellamento da V1 a V6 con DI e aVL?',
          },
          {
            id: 'lateral',
            text: 'DI, aVL, V5–V6: parete laterale, circonflessa o diagonali',
            keywords: [
              ['laterale', 'avl', 'v5', 'v6'],
              ['circonfless', 'diagonal'],
            ],
            weight: 1,
            followUp: 'Perché un infarto della circonflessa può sfuggire all’ECG standard?',
          },
          {
            id: 'contiguous',
            text: 'Sopraslivellamento in almeno due derivazioni contigue',
            keywords: [['contigu', 'due derivazioni', '2 derivazioni']],
            weight: 1,
            followUp: 'Cosa sono le alterazioni speculari?',
          },
        ],
        misconceptions: [],
      },
      {
        id: 'oral.coronary_stemi.management',
        prompt: 'Nel caso didattico di un paziente con STEMI, quali sono i primi passi e quali i tempi?',
        topicId: 'cv.clin.reperfusion',
        keyPoints: [
          {
            id: 'ecg10',
            text: 'ECG entro 10 minuti dal primo contatto medico',
            keywords: [
              ['ecg', 'elettrocardiogramm'],
              ['10', 'dieci'],
            ],
            weight: 1.5,
            followUp: 'Perché non si attende la troponina?',
          },
          {
            id: 'pci',
            text: 'PCI primaria se eseguibile entro 120 minuti dalla diagnosi',
            keywords: [
              ['pci', 'angioplastic'],
              ['120', 'due ore'],
            ],
            weight: 1.5,
            followUp: 'E se la PCI non è eseguibile in tempo?',
          },
          {
            id: 'lysis',
            text: 'Altrimenti fibrinolisi entro 10 minuti dalla diagnosi, se non controindicata',
            keywords: [['fibrinolis', 'trombolis']],
            weight: 1,
            followUp: 'Mi citi alcune controindicazioni alla fibrinolisi.',
          },
          {
            id: 'monitor',
            text: 'Monitoraggio del ritmo e defibrillatore disponibile',
            keywords: [['monitor', 'defibrillat']],
            weight: 1,
            followUp: 'Quali aritmie sono più temibili nelle prime ore?',
          },
        ],
        misconceptions: [
          {
            patterns: ['(aspett|attend)\\w*.{0,40}troponin'],
            correction:
              'Nello STEMI la decisione di riperfusione si basa su clinica ed ECG: non si attende la troponina.',
          },
          {
            patterns: ['ossigeno a tutti', 'sempre ossigeno', 'ossigeno sempre'],
            correction: 'L’ossigeno è indicato solo in caso di ipossiemia (saturazione inferiore al 90%).',
          },
        ],
      },
      {
        id: 'oral.coronary_stemi.complications',
        prompt: 'Quali complicanze meccaniche dell’infarto conosce e come si presentano?',
        topicId: 'cv.path.myocardial_infarction',
        keyPoints: [
          {
            id: 'papillary',
            text: 'Rottura di muscolo papillare con insufficienza mitralica acuta',
            keywords: [['papillar'], ['mitral', 'rigurgit', 'insufficienz']],
            weight: 1.5,
            followUp: 'Perché è più frequente negli infarti inferiori?',
          },
          {
            id: 'vsd',
            text: 'Rottura del setto interventricolare',
            keywords: [['sett'], ['rottur', 'difetto', 'perforaz']],
            weight: 1,
            followUp: 'Quale soffio si ascolta?',
          },
          {
            id: 'free_wall',
            text: 'Rottura di parete libera con tamponamento',
            keywords: [['parete libera', 'tamponament']],
            weight: 1,
            followUp: 'Quali sono i segni del tamponamento?',
          },
          {
            id: 'timing',
            text: 'Compaiono tipicamente nei primi giorni',
            keywords: [['giorn', 'prima settimana']],
            weight: 0.5,
            followUp: 'Perché proprio in quei giorni?',
          },
        ],
        misconceptions: [],
      },
    ],
    sources: [GRAY('cap. 3, Torace: cuore'), ESC_ACS, UDMI],
    status: 'draft',
  },
  {
    id: 'oral.electrophysiology',
    topicId: 'cv.ep',
    title: 'Elettrofisiologia ed ECG',
    intro: 'Interrogazione di fisiologia: potenziali d’azione cardiaci, sistema di conduzione e onde dell’ECG.',
    questions: [
      {
        id: 'oral.electrophysiology.ventricular_ap',
        prompt: 'Mi descriva il potenziale d’azione di un cardiomiocita ventricolare.',
        topicId: 'cv.ep.ventricular_ap',
        keyPoints: [
          {
            id: 'phase0',
            text: 'Fase 0: corrente rapida del sodio',
            keywords: [
              ['fase 0', 'depolarizzazione rapida'],
              ['sodio', 'na'],
            ],
            weight: 1.5,
            followUp: 'Che cosa determina la velocità di conduzione?',
          },
          {
            id: 'plateau',
            text: 'Fase 2: plateau da calcio di tipo L bilanciato dal potassio',
            keywords: [
              ['plateau', 'fase 2'],
              ['calcio', 'ca'],
            ],
            weight: 1.5,
            followUp: 'Perché il plateau impedisce il tetano?',
          },
          {
            id: 'repol',
            text: 'Fase 3: ripolarizzazione da correnti di potassio',
            keywords: [['fase 3', 'ripolarizzazion'], ['potassio']],
            weight: 1,
            followUp: 'Quale tratto dell’ECG corrisponde alla fase 3?',
          },
          {
            id: 'rest',
            text: 'Fase 4: potenziale di riposo stabile intorno a −90 mV',
            keywords: [
              ['fase 4', 'riposo'],
              ['90', 'stabil'],
            ],
            weight: 0.5,
            followUp: 'Perché il cardiomiocita di lavoro non ha automatismo?',
          },
        ],
        misconceptions: [
          {
            patterns: ['plateau.{0,40}sodio', 'fase 2.{0,40}sodio'],
            correction:
              'Il plateau è dovuto soprattutto alla corrente di calcio di tipo L, bilanciata da correnti di potassio; i canali rapidi del sodio sono inattivati.',
          },
        ],
      },
      {
        id: 'oral.electrophysiology.pacemaker',
        prompt: 'In che cosa differisce il potenziale delle cellule del nodo senoatriale?',
        topicId: 'cv.ep.pacemaker_ap',
        keyPoints: [
          {
            id: 'phase4',
            text: 'Depolarizzazione diastolica spontanea in fase 4 (If e calcio)',
            keywords: [
              ['diastolic', 'fase 4', 'spontane'],
              ['funny', 'if', 'calcio'],
            ],
            weight: 1.5,
            followUp: 'Quale farmaco agisce selettivamente sulla corrente If?',
          },
          {
            id: 'phase0ca',
            text: 'Fase 0 lenta dovuta al calcio',
            keywords: [['fase 0', 'salita'], ['calcio']],
            weight: 1.5,
            followUp: 'Perché nel nodo SA i canali rapidi del sodio non partecipano?',
          },
          {
            id: 'autonomic',
            text: 'Il simpatico aumenta la pendenza, il vago la riduce e iperpolarizza',
            keywords: [
              ['simpatic', 'adrenalin', 'noradrenalin'],
              ['vag', 'acetilcolin', 'parasimpatic'],
            ],
            weight: 1,
            followUp: 'Quali recettori sono coinvolti?',
          },
        ],
        misconceptions: [],
      },
      {
        id: 'oral.electrophysiology.ecg',
        prompt: 'Mi descriva le onde e gli intervalli dell’ECG normale.',
        topicId: 'cv.ep.ecg_basics',
        keyPoints: [
          {
            id: 'p',
            text: 'Onda P: depolarizzazione atriale',
            keywords: [['onda p'], ['atrial']],
            weight: 1,
            followUp: 'Dove si vede meglio l’onda P?',
          },
          {
            id: 'qrs',
            text: 'QRS: depolarizzazione ventricolare',
            keywords: [['qrs'], ['ventricol']],
            weight: 1,
            followUp: 'Quanto dura un QRS normale?',
          },
          {
            id: 't',
            text: 'Onda T: ripolarizzazione ventricolare',
            keywords: [['onda t'], ['ripolarizz']],
            weight: 1,
            followUp: 'Dov’è la ripolarizzazione atriale?',
          },
          {
            id: 'pr',
            text: 'PR 120–200 ms, ritardo nel nodo AV',
            keywords: [['pr'], ['nodo av', 'atrioventricolar', '120', '200']],
            weight: 1,
            followUp: 'Che cosa indica un PR lungo?',
          },
          {
            id: 'qt',
            text: 'QT corretto per la frequenza',
            keywords: [['qt'], ['corrett', 'qtc', 'bazett', 'frequenz']],
            weight: 1,
            followUp: 'Perché un QT lungo è pericoloso?',
          },
        ],
        misconceptions: [
          {
            patterns: ['onda t.{0,40}atrial'],
            correction: 'L’onda T è la ripolarizzazione ventricolare; quella atriale è nascosta nel QRS.',
          },
        ],
      },
    ],
    sources: [G('cap. 10'), G('cap. 11')],
    status: 'draft',
  },
  {
    id: 'oral.hemodynamics',
    topicId: 'cv.physio.cardiac_output',
    title: 'Gittata cardiaca e pressione arteriosa',
    intro:
      'Interrogazione di fisiologia sui determinanti della gittata e della pressione arteriosa, con l’aiuto del simulatore se vuoi verificare le tue previsioni.',
    questions: [
      {
        id: 'oral.hemodynamics.determinants',
        prompt: 'Quali sono i determinanti della gittata sistolica?',
        topicId: 'cv.physio.stroke_volume',
        keyPoints: [
          {
            id: 'preload',
            text: 'Precarico (Frank–Starling)',
            keywords: [['precaric', 'telediastolic', 'frank']],
            weight: 1,
            followUp: 'Come si stima il precarico in clinica?',
          },
          {
            id: 'afterload',
            text: 'Postcarico',
            keywords: [['postcaric', 'resistenz', 'pressione aortica']],
            weight: 1,
            followUp: 'Che effetto ha la stenosi aortica sul postcarico?',
          },
          {
            id: 'contractility',
            text: 'Contrattilità (inotropismo)',
            keywords: [['contrattilit', 'inotrop']],
            weight: 1,
            followUp: 'Come la riconosce nel loop pressione-volume?',
          },
          {
            id: 'co',
            text: 'Gittata cardiaca = gittata sistolica × frequenza',
            keywords: [['gittata cardiaca', 'portata'], ['frequenz']],
            weight: 1,
            followUp: 'Perché a frequenze molto alte la gittata cardiaca può calare?',
          },
        ],
        misconceptions: [
          {
            patterns: ['postcarico.{0,40}(volume telediastolico|riempimento)'],
            correction:
              'Il volume telediastolico descrive il precarico; il postcarico è il carico contro cui il ventricolo espelle il sangue.',
          },
        ],
      },
      {
        id: 'oral.hemodynamics.pressure',
        prompt: 'Da che cosa dipende la pressione arteriosa media? E la differenziale?',
        topicId: 'cv.physio.blood_pressure',
        keyPoints: [
          {
            id: 'map',
            text: 'Pressione media ≈ gittata cardiaca × resistenze periferiche',
            keywords: [['gittata', 'portata'], ['resistenz']],
            weight: 1.5,
            followUp: 'Quali vasi determinano soprattutto le resistenze?',
          },
          {
            id: 'pulse',
            text: 'Differenziale dipende da gittata sistolica e compliance arteriosa',
            keywords: [['differenzial'], ['complian', 'elastic', 'rigid']],
            weight: 1.5,
            followUp: 'Perché nell’anziano la differenziale aumenta?',
          },
        ],
        misconceptions: [],
      },
      {
        id: 'oral.hemodynamics.baroreflex',
        prompt: 'Come risponde l’organismo a un calo acuto della pressione?',
        topicId: 'cv.physio.baroreflex',
        keyPoints: [
          {
            id: 'receptors',
            text: 'Barocettori del seno carotideo e dell’arco aortico',
            keywords: [['barocett'], ['carotid', 'aortic']],
            weight: 1,
            followUp: 'Quali nervi portano i segnali?',
          },
          {
            id: 'response',
            text: 'Aumento del simpatico e riduzione del vago: tachicardia e vasocostrizione',
            keywords: [['simpatic'], ['tachicard', 'vasocostriz', 'frequenz']],
            weight: 1.5,
            followUp: 'In quanto tempo agisce il baroriflesso?',
          },
          {
            id: 'raas',
            text: 'A medio termine: sistema renina-angiotensina-aldosterone',
            keywords: [['renin', 'angiotensin', 'aldosteron']],
            weight: 1,
            followUp: 'Qual è lo stimolo alla liberazione di renina?',
          },
        ],
        misconceptions: [],
      },
    ],
    sources: [G('cap. 15'), G('cap. 18'), G('cap. 20')],
    status: 'draft',
  },
];

export const ORAL_RUBRIC_BY_ID = new Map(ORAL_RUBRICS.map((r) => [r.id, r]));
