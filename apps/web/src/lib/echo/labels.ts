import { STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import type { SectionAnalysis, ShownStructure } from './image';

/** Short labels on the image, as in Italian echo reports. */
export const ECHO_ABBR: Record<string, string> = {
  left_ventricle: 'VS',
  right_ventricle: 'VD',
  left_atrium: 'AS',
  right_atrium: 'AD',
  interventricular_septum: 'SIV',
  mitral_valve: 'VM',
  tricuspid_valve: 'VT',
  aortic_valve: 'VAo',
  pulmonary_valve: 'VP',
  papillary_lv_anterolateral: 'MP al',
  papillary_lv_posteromedial: 'MP pm',
  papillary_rv_anterior: 'MP',
  papillary_rv_posterior: 'MP',
  papillary_rv_septal: 'MP',
  aorta: 'Ao',
  pulmonary_trunk: 'AP',
  superior_vena_cava: 'VCS',
  inferior_vena_cava: 'VCI',
  pulmonary_veins: 'VVP',
  coronary_sinus: 'SC',
};

/**
 * Below these areas (cm²) a structure is a sliver: in the plane, but not
 * named on the image. Papillary muscles are small in any cut, so they have
 * their own threshold.
 */
const MIN_LABEL_AREA = { myocardium: 0.4, papillary: 0.2, valve: 0.12, vessel: 0.25, fat: 1.5 } as const;

const minArea = (s: ShownStructure) =>
  s.id.startsWith('papillary') ? MIN_LABEL_AREA.papillary : MIN_LABEL_AREA[s.kind];

export const echoName = (id: string) => STRUCTURE_BY_ID.get(id)?.names.it ?? id;

/**
 * The structures worth naming on an image, largest first: more than a
 * sliver, and with a place for the label. The right ventricle's papillary
 * muscles only when asked for (`keep`), as they crowd the image.
 */
export function visibleStructures(a: SectionAnalysis | null, keep: string | null = null): ShownStructure[] {
  if (!a) return [];
  return a.structures
    .filter((s) => s.anchor && ECHO_ABBR[s.id] && s.area >= minArea(s))
    .filter((s) => !s.id.startsWith('papillary_rv') || s.id === keep)
    .sort((x, y) => y.area - x.area);
}
