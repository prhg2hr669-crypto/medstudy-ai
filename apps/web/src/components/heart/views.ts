import type { AnatomyStructure } from '@medstudy/content';

/** Scene vocabulary shared by the 3D heart and the pages that drive it (no three.js here, so pages stay light). */
export type AnatomyLayer = AnatomyStructure['layer'];
export type ViewName = 'hero' | 'anterior' | 'posterior' | 'left' | 'right' | 'superior' | 'inferior';

export interface SceneView {
  name?: ViewName;
  /** Structure to centre and zoom on. */
  focus?: string;
  nonce: number;
}

export interface SceneFlash {
  id: string;
  tone: 'ok' | 'critical';
  nonce: number;
}

export const VIEW_LABELS: Record<Exclude<ViewName, 'hero'>, { label: string; short: string }> = {
  anterior: { label: 'Vista anteriore', short: 'Ant' },
  posterior: { label: 'Vista posteriore', short: 'Post' },
  left: { label: 'Vista laterale sinistra', short: 'Sx' },
  right: { label: 'Vista laterale destra', short: 'Dx' },
  superior: { label: 'Vista superiore (dalla base)', short: 'Sup' },
  inferior: { label: 'Vista inferiore (diaframmatica)', short: 'Inf' },
};
