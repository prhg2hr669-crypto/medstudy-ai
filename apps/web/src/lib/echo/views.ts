import type { SourceRef } from '@medstudy/content';
import { add, lerp, normalize, scale, sub, wrapDeg } from './geometry';
import {
  echoLandmarks,
  frameFor,
  rotationTo,
  tiltTo,
  windowFrames,
  type EchoLandmarks,
  type EchoWindowId,
  type ProbeFrame,
  type ProbePose,
} from './probe';
import type { EchoScene } from './scene';

/**
 * The standard transthoracic views of HeartLab's echo section planes.
 *
 * How to obtain each view and what it shows come from the ASE 2019
 * guideline (Mitchell et al., src.ase_tte_2019; table and section in
 * `locator`). Where the plane falls is built on the 3D heart from its own
 * landmarks (valve centres, apex), with the transducer moves the guideline
 * describes: rotate about the beam, rock (tilt) about the transducer's
 * long side. `structures` lists what the guideline names for the view and
 * the model's section really shows: the unit tests check every one.
 */

export type EchoViewId =
  | 'plax'
  | 'psax_great_vessels'
  | 'psax_av'
  | 'psax_mv'
  | 'psax_pm'
  | 'psax_apex'
  | 'a4c'
  | 'a5c'
  | 'a2c'
  | 'a3c'
  | 'subcostal_4c';

export interface EchoWindowDef {
  id: EchoWindowId;
  title: string;
  /** Where the transducer sits. */
  place: string;
  /** What a positive and a negative tilt do, in words. */
  tiltPlus: string;
  tiltMinus: string;
}

export interface EchoViewDef {
  id: EchoViewId;
  window: EchoWindowId;
  abbr: string;
  title: string;
  /** How to get there with the transducer. */
  howTo: string;
  /** What the image shows and how it is laid out. */
  shows: string;
  /** Anatomy structure ids the guideline lists for the view and the model shows. */
  structures: string[];
  /** Default depth of the image, cm. */
  depth: number;
  source: SourceRef;
  /** Where the model differs from the guideline's description. */
  modelNote?: string;
}

const ase = (locator: string): SourceRef => ({ sourceId: 'src.ase_tte_2019', locator });

/** The knowledge-graph topic the echo planes teach. */
export const ECHO_TOPIC = 'cv.clin.echocardiography';

export const ECHO_WINDOWS: EchoWindowDef[] = [
  {
    id: 'parasternal',
    title: 'Parasternale',
    place: 'Al 3° o 4° spazio intercostale, a sinistra dello sterno.',
    tiltPlus: 'verso la base',
    tiltMinus: 'verso la punta',
  },
  {
    id: 'apical',
    title: 'Apicale',
    place: 'Sull’itto della punta, al lato sinistro del torace.',
    tiltPlus: 'in avanti',
    tiltMinus: 'indietro',
  },
  {
    id: 'subcostal',
    title: 'Sottocostale',
    place: 'Sotto l’apofisi xifoide, paziente supino.',
    tiltPlus: 'in avanti',
    tiltMinus: 'indietro',
  },
];

export const ECHO_WINDOW_BY_ID = new Map(ECHO_WINDOWS.map((w) => [w.id, w]));

export const ECHO_VIEWS: EchoViewDef[] = [
  {
    id: 'plax',
    window: 'parasternal',
    abbr: 'PLAX',
    title: 'Parasternale asse lungo',
    howTo:
      'Sonda al 3° o 4° spazio intercostale a sinistra dello sterno, con il repere verso la spalla destra del paziente (circa a ore 9–10).',
    shows:
      'Il ventricolo sinistro per il lungo: davanti il ventricolo destro, dietro la mitrale e l’atrio sinistro, a destra dello schermo il tratto di efflusso, la valvola aortica e la radice aortica. Nella maggior parte dei pazienti la punta resta fuori dall’immagine.',
    structures: [
      'left_ventricle',
      'right_ventricle',
      'left_atrium',
      'interventricular_septum',
      'mitral_valve',
      'aortic_valve',
    ],
    depth: 14,
    source: ase('§ IV.A; tabelle 2.1–2.6'),
  },
  {
    id: 'psax_great_vessels',
    window: 'parasternal',
    abbr: 'PSAX vasi',
    title: 'Parasternale asse corto, grandi vasi',
    howTo:
      'Dalla parasternale asse lungo ruota la sonda di 90° in senso orario (repere verso la spalla sinistra) e inclinala verso la base, oltre la valvola aortica.',
    shows:
      'L’aorta tagliata di traverso al centro, l’atrio destro a sinistra, davanti il tratto di efflusso del ventricolo destro con la valvola polmonare e il tronco polmonare.',
    structures: ['right_ventricle', 'right_atrium', 'pulmonary_valve', 'aorta', 'pulmonary_trunk'],
    depth: 12,
    source: ase('§ IV.B; tabella 2.7'),
    modelNote: 'Aorta e tronco polmonare sono vasi schematici: il modello HRA non li contiene.',
  },
  {
    id: 'psax_av',
    window: 'parasternal',
    abbr: 'PSAX VAo',
    title: 'Parasternale asse corto, valvola aortica',
    howTo:
      'Dalla parasternale asse lungo ruota la sonda di 90° in senso orario e inclinala verso la base fino ad avere la valvola aortica al centro.',
    shows:
      'La valvola aortica tagliata di traverso al centro, con l’atrio sinistro dietro, l’atrio destro a sinistra, l’efflusso del ventricolo destro davanti e la valvola polmonare a destra.',
    structures: ['aortic_valve', 'left_atrium', 'right_atrium', 'right_ventricle', 'pulmonary_valve'],
    depth: 12,
    source: ase('§ IV.B; tabelle 2.8–2.9'),
    modelNote:
      'La linea guida elenca anche la tricuspide; nel modello compare un poco più verso la punta, al livello della mitrale.',
  },
  {
    id: 'psax_mv',
    window: 'parasternal',
    abbr: 'PSAX VM',
    title: 'Parasternale asse corto, valvola mitrale',
    howTo: 'Dal livello aortico inclina la sonda verso la punta fino ai lembi della mitrale.',
    shows:
      'Il ventricolo sinistro tagliato di traverso con i lembi mitralici; il ventricolo destro davanti e a sinistra, oltre il setto.',
    structures: ['left_ventricle', 'right_ventricle', 'interventricular_septum', 'mitral_valve'],
    depth: 12,
    source: ase('§ IV.B; tabella 2.11'),
  },
  {
    id: 'psax_pm',
    window: 'parasternal',
    abbr: 'PSAX MP',
    title: 'Parasternale asse corto, muscoli papillari',
    howTo: 'Inclina ancora verso la punta, fino ai due muscoli papillari del ventricolo sinistro.',
    shows:
      'L’anello del ventricolo sinistro con i muscoli papillari anterolaterale e posteromediale; il ventricolo destro resta davanti e a sinistra, oltre il setto.',
    structures: [
      'left_ventricle',
      'right_ventricle',
      'interventricular_septum',
      'papillary_lv_anterolateral',
      'papillary_lv_posteromedial',
    ],
    depth: 12,
    source: ase('§ IV.B; tabella 2.12'),
  },
  {
    id: 'psax_apex',
    window: 'parasternal',
    abbr: 'PSAX apice',
    title: 'Parasternale asse corto, apice',
    howTo: 'Inclina ancora verso la punta, oltre i muscoli papillari.',
    shows: 'La punta del ventricolo sinistro: un anello piccolo, senza muscoli papillari.',
    structures: ['left_ventricle', 'interventricular_septum'],
    depth: 12,
    source: ase('§ IV.B; tabella 2.13'),
  },
  {
    id: 'a4c',
    window: 'apical',
    abbr: 'A4C',
    title: 'Apicale 4 camere',
    howTo: 'Sonda sull’itto della punta, con il repere verso il letto: verso il lato sinistro del paziente.',
    shows:
      'Le quattro camere con mitrale e tricuspide. La punta del ventricolo sinistro è in alto al centro; le sezioni sinistre sono a destra dello schermo, le destre a sinistra.',
    structures: [
      'left_ventricle',
      'right_ventricle',
      'left_atrium',
      'right_atrium',
      'interventricular_septum',
      'mitral_valve',
      'tricuspid_valve',
    ],
    depth: 17,
    source: ase('§ IV.C.1; tabella 2.14'),
  },
  {
    id: 'a5c',
    window: 'apical',
    abbr: 'A5C',
    title: 'Apicale 5 camere',
    howTo:
      'Dalla 4 camere angola il fascio in avanti: compaiono il tratto di efflusso del ventricolo sinistro e la valvola aortica, la “quinta camera”.',
    shows:
      'Le quattro camere con, in mezzo, il tratto di efflusso del ventricolo sinistro e la valvola aortica: la vista in cui il fascio è allineato con l’efflusso.',
    structures: [
      'left_ventricle',
      'right_ventricle',
      'left_atrium',
      'right_atrium',
      'interventricular_septum',
      'aortic_valve',
    ],
    depth: 17,
    source: ase('tabella 2.17'),
  },
  {
    id: 'a2c',
    window: 'apical',
    abbr: 'A2C',
    title: 'Apicale 2 camere',
    howTo: 'Dalla 4 camere ruota la sonda di circa 60° in senso antiorario.',
    shows: 'Solo le sezioni sinistre: il ventricolo sinistro, la mitrale e l’atrio sinistro.',
    structures: ['left_ventricle', 'left_atrium', 'mitral_valve'],
    depth: 17,
    source: ase('tabella 2.19'),
  },
  {
    id: 'a3c',
    window: 'apical',
    abbr: 'A3C',
    title: 'Apicale 3 camere (asse lungo apicale)',
    howTo: 'Dalla 2 camere ruota la sonda di altri 60° circa in senso antiorario.',
    shows:
      'Atrio sinistro, mitrale, ventricolo sinistro, tratto di efflusso e valvola aortica: il piano della parasternale asse lungo, visto dalla punta.',
    structures: ['left_ventricle', 'left_atrium', 'mitral_valve', 'aortic_valve', 'interventricular_septum'],
    depth: 17,
    source: ase('tabella 2.21'),
  },
  {
    id: 'subcostal_4c',
    window: 'subcostal',
    abbr: 'SC 4C',
    title: 'Sottocostale 4 camere',
    howTo:
      'Paziente supino, sonda sotto l’apofisi xifoide con il repere verso il lato sinistro del paziente (a ore 3), in inspirazione trattenuta.',
    shows:
      'Le quattro camere viste dal basso, con il setto interatriale e il setto interventricolare. Il campo vicino, che nel paziente è occupato dal fegato, nel modello è vuoto.',
    structures: [
      'left_ventricle',
      'right_ventricle',
      'left_atrium',
      'right_atrium',
      'interventricular_septum',
      'mitral_valve',
      'tricuspid_valve',
    ],
    depth: 18,
    source: ase('§ II.A; tabella 2.24'),
    modelNote: 'Fegato e parete addominale non sono modellati.',
  },
];

export const ECHO_VIEW_BY_ID = new Map(ECHO_VIEWS.map((v) => [v.id, v]));
export const isEchoViewId = (s: string): s is EchoViewId => ECHO_VIEW_BY_ID.has(s as EchoViewId);

/** The transducer geometry of the model: windows, standard poses, and the transform between them. */
export interface EchoRig {
  landmarks: EchoLandmarks;
  windows: Record<EchoWindowId, ProbeFrame>;
  poses: Record<EchoViewId, ProbePose>;
}

/**
 * Builds the standard poses from the model's landmarks: each view is the
 * reference pose of its window, rotated and tilted until the plane holds the
 * landmark the guideline aims at.
 */
export function echoRig(scene: EchoScene): EchoRig {
  const L = echoLandmarks(scene);
  const W = windowFrames(scene, L);
  const psax = (target: [number, number, number]): ProbePose => ({
    window: 'parasternal',
    rotation: 90,
    tilt: tiltTo(W.parasternal, 90, target),
  });
  const a3c = rotationTo(W.apical, L.aortic, -1);
  const towardsApex = (cm: number) => sub(L.mitral, scale(L.axis, cm));
  const poses: Record<EchoViewId, ProbePose> = {
    plax: { window: 'parasternal', rotation: 0, tilt: 0 },
    // Along the pulmonary trunk, 2.2 cm past the valve (the trunk of the 3D scene).
    psax_great_vessels: psax(add(L.pulmonary, scale(normalize([1.0, 2.8, -1.6]), 2.2))),
    psax_av: psax(L.aortic),
    psax_mv: psax(towardsApex(0.6)),
    psax_pm: psax(L.lvPapillary),
    psax_apex: psax(towardsApex(0.82 * L.lvLength)),
    a4c: { window: 'apical', rotation: 0, tilt: 0 },
    a5c: { window: 'apical', rotation: 0, tilt: tiltTo(W.apical, 0, lerp(L.mitral, L.aortic, 0.6)) },
    a2c: { window: 'apical', rotation: a3c / 2, tilt: 0 },
    a3c: { window: 'apical', rotation: a3c, tilt: 0 },
    subcostal_4c: { window: 'subcostal', rotation: 0, tilt: 0 },
  };
  return { landmarks: L, windows: W, poses };
}

export const rigFrame = (rig: EchoRig, pose: ProbePose): ProbeFrame =>
  frameFor(rig.windows[pose.window], pose.rotation, pose.tilt);

/** Distance in degrees between two poses of the same window (rotation and tilt). */
export const poseDistance = (a: ProbePose, b: ProbePose): number =>
  a.window !== b.window ? Infinity : Math.hypot(wrapDeg(a.rotation - b.rotation), a.tilt - b.tilt);

/** Within this many degrees of a standard pose, the view counts as found. */
export const VIEW_TOLERANCE = 8;

/** The standard view closest to a pose (same window). */
export function nearestView(rig: EchoRig, pose: ProbePose): { id: EchoViewId; distance: number } {
  let best: { id: EchoViewId; distance: number } = { id: 'a4c', distance: Infinity };
  for (const v of ECHO_VIEWS) {
    const d = poseDistance(pose, rig.poses[v.id]);
    if (d < best.distance) best = { id: v.id, distance: d };
  }
  return best;
}
