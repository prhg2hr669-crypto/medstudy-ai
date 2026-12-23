import type { AnatomyStructure } from '@medstudy/content';

/** Scene vocabulary shared by the 3D heart and the pages that drive it (no three.js here, so pages stay light). */
export type AnatomyLayer = AnatomyStructure['layer'];
/** Layers that solid walls hide. */
export const INNER_LAYERS: ReadonlySet<AnatomyLayer> = new Set<AnatomyLayer>(['valves', 'subvalvular', 'conduction']);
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

type V3 = [number, number, number];

/** A plane through the heart for the echo views: the 3D scene cuts along it and shows the transducer. */
export interface SceneSection {
  /** Transducer in the model frame (cm): face centre, beam (into the patient), index-marker side. */
  probe: { position: V3; beam: V3; lateral: V3 };
  depth: number;
  /** Half the opening of the fan, radians. */
  halfAngle: number;
  /** Remove the half of the heart between the plane and the viewer of the image. */
  clip: boolean;
  /** Turn the heart so the plane faces the camera with the transducer on top, as on the echo screen. */
  align: boolean;
}
