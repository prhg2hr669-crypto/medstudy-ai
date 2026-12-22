import * as THREE from 'three';
import type { Sample } from '@medstudy/physio';
import type { AnatomyLayer } from '../views';

/** Colours of the 3D heart. Didactic convention: left heart red, right heart blue. */

const OXY = '#d9483b';
const DEOXY = '#3b6fd9';
export const COLORS: Record<string, string> = {
  left_ventricle: '#b8443b',
  left_atrium: '#c9564b',
  right_ventricle: '#4565bb',
  right_atrium: '#5574c9',
  interventricular_septum: '#a2475a',
  papillary_lv_anterolateral: '#d2715f',
  papillary_lv_posteromedial: '#d2715f',
  papillary_rv_anterior: '#7089d4',
  papillary_rv_posterior: '#7089d4',
  papillary_rv_septal: '#7089d4',
  mitral_valve: '#efe6d8',
  tricuspid_valve: '#efe6d8',
  aortic_valve: '#efe6d8',
  pulmonary_valve: '#efe6d8',
  aorta: OXY,
  pulmonary_trunk: DEOXY,
  superior_vena_cava: '#3557b8',
  inferior_vena_cava: '#3557b8',
  pulmonary_veins: '#d65c4b',
  left_main_coronary: '#ff835f',
  lad: '#ff835f',
  lcx: '#ff835f',
  rca: '#ff835f',
  pda: '#ff835f',
  coronary_sinus: '#6c87e8',
};
export const GOLD = new THREE.Color('#f5c451');
export const ICE = new THREE.Color('#58d5e8');
export const OK = new THREE.Color('#3fcf8e');
export const CRITICAL = new THREE.Color('#f0645a');
export const REGURGITANT = new THREE.Color('#ffb547');
export const BLACK = new THREE.Color(0, 0, 0);

/** Layers that become see-through shells, so valves and conduction system show. */
export const GHOST_LAYERS = new Set<AnatomyLayer>(['chambers', 'subvalvular']);
export type ValveKey = keyof Sample['valves'];
export const VALVE_OF: Record<string, ValveKey> = {
  mitral_valve: 'mitral',
  tricuspid_valve: 'tricuspid',
  aortic_valve: 'aortic',
  pulmonary_valve: 'pulmonary',
};
