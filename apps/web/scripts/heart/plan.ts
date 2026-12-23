import { unit, type Vec } from './voxels';
import type { Cut } from './tissue';

/**
 * Where things are in the atlas, and the choices made on it. Model frame:
 * centimetres, +x = patient's left, +y = superior, +z = anterior.
 *
 * Source: HuBMAP Human Reference Atlas v1.3, VH_M_Heart and
 * VH_M_Blood_Vasculature (CC BY 4.0): the heart of the Visible Human male and
 * the vessels segmented on the same body.
 */

/** From the frame of the atlas, in centimetres, to that of the model, whose origin is the middle of the atlas heart. */
export const OFFSET: Vec = [-1.87275, -47.6106, -3.75817];
/** The space the solids are computed in. */
export const SPACE: { lo: Vec; hi: Vec } = { lo: [-7.7, -8.4, -8.6], hi: [7.4, 12.9, 6.6] };

export type Side = 'left' | 'right';

/* ------------------------------------------------- names in the atlas */

export const HEART = {
  lv: ['heart_left_ventricle'],
  rv: ['heart_right_ventricle'],
  sep: ['interventricular_septum'],
  la: ['left_cardiac_atrium'],
  ra: ['right_cardiac_atrium'],
  root: ['aortic_valve'],
} as const;

/**
 * The papillary muscles. Those of the left ventricle hang free in the atlas:
 * `wall` points, across the axis of the ventricle, to the free wall each grows
 * from. Neither grows from the septum.
 */
export const PAPILLARY: Record<string, { mesh: string; side: Side; wall?: Vec }> = {
  papillary_lv_anterolateral: { mesh: 'papillary_muscle_of_heart_anterolateral', side: 'left', wall: [0.836, 0.399, -0.375] },
  papillary_lv_posteromedial: { mesh: 'papillary_muscle_of_heart_posteromedial', side: 'left', wall: [-0.417, -0.792, -0.446] },
  papillary_rv_anterior: { mesh: 'papillary_muscle_of_heart_anterior', side: 'right' },
  papillary_rv_posterior: { mesh: 'papillary_muscle_of_heart_posterior', side: 'right' },
  papillary_rv_septal: { mesh: 'papillary_muscle_of_heart_medial', side: 'right' },
};

export const VALVES: Record<string, string> = {
  mitral_valve: 'mitral_valve',
  tricuspid_valve: 'tricuspid_valve',
  aortic_valve: 'aortic_valve',
  pulmonary_valve: 'pulmonary_valve',
};

export const VESSELS = {
  ao: [
    'ascending_aorta',
    'aortic_arch',
    'descending_aorta_a',
    'descending_aorta_b',
    'brachiocephalic_artery_a',
    'brachiocephalic_artery_b',
    'left_common_carotid_artery_a',
    'left_common_carotid_artery_b',
    'left_subclavian_artery_a',
    'left_subclavian_artery_b',
  ],
  pt: ['pulmonary_trunk', 'pulmonary_artery_L', 'pulmonary_artery_R'],
  svc: ['superior_vena_cava', 'brachiocephalic_vein_L', 'brachiocephalic_vein_R'],
  ivc: ['inferior_vena_cava_a'],
  pv: ['pulmonary_vein_L_inf', 'pulmonary_vein_L_sup', 'pulmonary_vein_R_inf', 'pulmonary_vein_R_sup'],
} as const;

/* ------------------------------------------------ thickness of the walls */

/** Where the atlas gives a wall as a single sheet, or thinner than the grid can hold, cm. */
export const THICKNESS = { ra: 0.16, ao: 0.16, root: 0.15, pv: 0.12, svc: 0.13, ivc: 0.13, pt: 0.14 };
/** No wall is thinner than this. */
export const THINNEST = 0.13;
/** Small branches of the great vessels are closed with a ball of this radius. */
export const CLOSED_BRANCHES = { svc: 0.55, ivc: 0.75, pt: 0.5 };

/* ------------------------------------------------------- the aortic root */

/** Middle of the sinotubular junction, and the way the blood goes there. */
export const SINOTUBULAR: Vec = [-1.63, 2.99, -0.94];
export const ROOT_AXIS: Vec = unit([-0.58, 0.8, -0.08]);

/* --------------------------------------------------- cuts of the vessels */

/**
 * `room`: how far the atlas goes on beyond the cut, when little.
 * `longer`: straight stretch added beyond the cut, where the atlas ends at a
 * fork. `radius` is that of the stump, with some room around it. `mouth`:
 * the lumen is at least this wide, as a radius, from the cut to the chamber.
 * After death the veins collapse, and the atlas closes the left upper
 * pulmonary vein and narrows the branches of the arch where they begin.
 */
export interface End extends Cut {
  room?: number;
  longer?: number;
  mouth?: number;
}

export const ENDS: Record<Side, End[]> = {
  left: [
    { of: 'ao', at: [-0.55, -6.6, -6.3], out: [0, -1, 0.15], radius: 0.95 },
    { of: 'ao', at: [-3.2, 10.8, -1.38], out: [-0.52, 1, 0.08], radius: 0.7, mouth: 0.5 },
    { of: 'ao', at: [-0.66, 10.8, -1.86], out: [0.31, 1, 0.16], radius: 0.45, mouth: 0.3 },
    { of: 'ao', at: [-0.15, 10.8, -3.27], out: [0.2, 1, 0.14], radius: 0.55, mouth: 0.4 },
    { of: 'pv', at: [1.98, 4.8, -2.96], out: [0.9, 0.42, 0.1], radius: 0.95, room: 0.3, longer: 0.8, mouth: 0.52 },
    { of: 'pv', at: [1.2, 1.85, -5.3], out: [0.62, -0.02, -0.78], radius: 1.05, room: 0.3, longer: 0.8, mouth: 0.52 },
    { of: 'pv', at: [-4.3, 1.3, -5.1], out: [-0.6, -0.02, -0.8], radius: 1.15, room: 0.25, longer: 0.8, mouth: 0.52 },
    { of: 'pv', at: [-5.0, 2.05, -3.22], out: [-0.97, 0.05, 0.12], radius: 0.95, room: 0.3, longer: 0.8, mouth: 0.52 },
  ],
  right: [
    // Past the side of the superior vena cava, that the cut would shave.
    { of: 'pt', at: [-5.54, 4.64, -3.9], out: [-0.96, -0.05, -0.26], radius: 1.15 },
    { of: 'pt', at: [1.45, 5.62, -3.75], out: [0.76, -0.02, -0.65], radius: 1.15, room: 0.3 },
    { of: 'svc', at: [-5.35, 10.4, -1.35], out: [-0.3, 1, 0], radius: 1.2 },
    // Before the vein leans on the left common carotid artery.
    { of: 'svc', at: [-1.55, 9.19, -0.83], out: [0.87, 0.48, -0.12], radius: 1.1 },
    { of: 'svc', at: [-4.77, 7.04, -3.8], out: [-0.04, 0.12, -1], radius: 0.6 },
    { of: 'ivc', at: [-4.15, -5.02, -3.91], out: [0, -0.82, -0.57], radius: 1.6 },
  ],
};

/**
 * Tubes added to the vessels of the atlas. The branches of the arch are empty
 * and thin there: the axis is that of the atlas, the calibre that of a living
 * adult. The right pulmonary artery stops at its first fork, behind the aorta:
 * it goes on to the hilum, behind the superior vena cava. Of the azygos vein
 * the atlas has only the mouth.
 */
export interface Tube {
  of: string;
  from: Vec;
  to: Vec;
  radius: [number, number];
  /** The atlas is cut here before the tube is added. */
  trim?: Cut;
}
export const TUBES: Tube[] = [
  { of: 'ao', from: [-2.33, 9.0, -1.55], to: [-3.72, 11.8, -1.34], radius: [0.62, 0.6] },
  { of: 'ao', from: [-1.02, 9.2, -2.1], to: [-0.36, 11.8, -1.7], radius: [0.4, 0.38] },
  { of: 'ao', from: [-0.42, 9.2, -3.36], to: [0.06, 11.8, -3.07], radius: [0.5, 0.46] },
  {
    of: 'pt', from: [-2.2, 4.8, -3.0], to: [-6.5, 4.6, -4.16], radius: [0.93, 0.86],
    trim: { of: 'pt', at: [-2.4, 4.8, -3.05], out: [-0.96, -0.05, -0.26], radius: 1.15 },
  },
  { of: 'svc', from: [-4.72, 6.9, -2.6], to: [-4.8, 7.15, -4.8], radius: [0.44, 0.42] },
];

/** Near its ends the lumen of a vessel follows its outer surface: axis, room around it, thickness of the wall. */
export const LUMENS: Record<Side, { path: Vec[]; radius: number; wall: number }[]> = {
  left: [
    { path: [[-2.33, 9.0, -1.55], [-3.72, 11.8, -1.34]], radius: 0.8, wall: 0.13 },
    { path: [[-1.02, 9.1, -2.1], [-0.36, 11.8, -1.7]], radius: 0.6, wall: 0.12 },
    { path: [[-0.42, 9.1, -3.36], [0.06, 11.8, -3.07]], radius: 0.7, wall: 0.12 },
    { path: [[-0.55, -4, -6.6], [-0.55, -8, -6.2]], radius: 1.4, wall: 0.16 },
    { path: [[1.1, 4.4, -3.05], [3.4, 5.5, -2.8]], radius: 0.8, wall: 0.12 },
    { path: [[0.55, 1.9, -4.5], [2.3, 1.8, -6.6]], radius: 0.95, wall: 0.12 },
    { path: [[-3.9, 1.35, -4.6], [-5.3, 1.3, -6.4]], radius: 1.1, wall: 0.12 },
    { path: [[-4.2, 2.0, -3.3], [-6.6, 2.1, -3.0]], radius: 0.85, wall: 0.12 },
  ],
  right: [
    // No wider than the artery: the superior vena cava leans on it.
    { path: [[-1.6, 4.9, -2.9], [-2.4, 4.8, -3.05], [-6.5, 4.6, -4.16]], radius: 0.8, wall: 0.14 },
    { path: [[0.9, 5.6, -3.3], [2.3, 5.6, -4.5]], radius: 1.1, wall: 0.14 },
    { path: [[-4.5, 7.2, -1.7], [-5.15, 9.6, -1.4], [-5.8, 11.6, -1.35]], radius: 1.1, wall: 0.13 },
    { path: [[-4.0, 7.4, -1.4], [-2.6, 8.4, -0.65], [-0.6, 9.9, -1.0], [0.8, 10.7, -1.25]], radius: 1.0, wall: 0.13 },
    { path: [[-4.7, 6.85, -2.2], [-4.8, 7.15, -4.8]], radius: 0.5, wall: 0.11 },
    { path: [[-4.1, -3.6, -3.0], [-4.15, -5.6, -4.3]], radius: 1.7, wall: 0.13 },
  ],
};

/* ------------------------------------------------------- shape of the heart */

/** Inside each cavity: from here the space of the blood is found. */
export const INSIDE: Record<Side, Vec[]> = {
  left: [[3, -1.5, 0.5], [-1, 2, -3.5], [-2.1, 4.5, -1], [-0.55, 0, -6.9]],
  right: [[0.5, -2, 2.5], [-4, 0, 0], [-4.6, 5.5, -1.7], [-5.2, 9.8, -1.4], [-2.2, 8.7, -0.72], [-0.2, 5, -1.5]],
};

/** Where a vessel continues a chamber: there one wall passes smoothly into the other. Centre and radius. */
export const JOINTS: Record<Side, [Vec, number][]> = {
  left: [
    [[1.5, 4.6, -3], 1.1],
    [[0.9, 2, -5], 1.2],
    [[-3.9, 1.3, -4.8], 1.2],
    [[-4.6, 2, -3.3], 1.1],
    [[-0.9, 1.9, -0.9], 1.5],
  ],
  right: [
    [[-4.4, 3.6, -1.6], 1.7],
    [[-3.6, 5.6, -0.9], 0.9],
    [[-4, -2.9, -2.8], 1.6],
    [[-0.2, 3.8, 0.5], 1.5],
  ],
};

/** Mouths of veins left open on the outside when they are closed on the inside: filled level with the wall. */
export const DIMPLES: [Vec, number][] = [
  [[-2.2, 10.1, -0.5], 0.7],
  [[-5.2, 8.9, -0.6], 0.6],
];

/** Fat fills the space around the roots of the great arteries. Centre and radius. */
export const FAT_PADS: [Vec, number][] = [
  [[-0.9, 3.7, 0.3], 1.3],
  [[-2.9, 4.2, -0.6], 1.0],
  [[0.9, 3.4, -1.6], 1.2],
  [[-2.7, 5.4, -1.5], 0.8],
];

/** Left free of fat: the auricle of the left atrium, that shows beside the pulmonary trunk. */
export const FREE_OF_FAT: [Vec, number][] = [
  [[1.1, 4.75, -0.75], 0.6],
  [[1.5, 4.3, -1.35], 0.7],
];

/** From the base of the heart to its apex. */
export const APEX_WARDS: Vec = unit([4.4, -4.9, 4.6]);
export const APEX: Vec = [4.75, -4.35, 3.9];
/**
 * Wall of the left ventricle at the apex, cm, in the heart of the atlas, that
 * is contracted: at the very end, and `reach` cm above it, where it is that of
 * the atlas. There the atlas has three centimetres of muscle, twice the limit
 * for apical hypertrophic cardiomyopathy (15 mm in diastole). In healthy
 * hearts the apical segments are the thinnest, 5.9 ± 1.6 mm in diastole
 * (2383 people, doi 10.1148/ryct.2019190034), and thicken by 3.2 mm in systole
 * (doi 10.1186/1532-429X-11-S1-P61); at the very end there are 1 or 2 mm.
 */
export const APEX_WALL = { end: 0.35, above: 1.35, reach: 4 };
