/**
 * Parameters of the cardiovascular teaching model.
 *
 * Units: pressure mmHg, volume mL, flow mL/s, time s,
 * resistance mmHg·s/mL, compliance mL/mmHg, inertance mmHg·s²/mL,
 * elastance mmHg/mL.
 *
 * Default values describe a resting healthy adult (about 72 bpm). They were
 * tuned so that the model reproduces textbook reference ranges (see
 * `REFERENCE_RANGES` and the tests). They are teaching values, not patient
 * data, and must be confirmed by the medical reviewer.
 */

export interface ChamberParams {
  /** End-systolic (maximal) elastance, mmHg/mL. Index of contractility. */
  emax: number;
  /** End-diastolic (minimal) elastance, mmHg/mL. Index of stiffness. */
  emin: number;
  /** Unstressed volume, mL (volume at zero transmural pressure). */
  v0: number;
}

export interface ValveParams {
  /** Forward resistance when open, mmHg·s/mL. Stenosis raises it. */
  r: number;
  /**
   * Backward resistance when the valve should be closed, mmHg·s/mL.
   * `Infinity` means a competent valve; a finite value models regurgitation.
   */
  rBack: number;
}

export interface AorticValveParams extends ValveParams {
  /** Inertance of the blood in the valve and outflow tract, mmHg·s²/mL. */
  l: number;
  /** Reverse volume that closes the leaflets, mL. */
  closingVolume: number;
}

export interface CardioParams {
  /** Heart rate, beats per minute. */
  hr: number;
  /** PR interval at 72 bpm, s (atrial activation precedes ventricular). */
  pr: number;
  lv: ChamberParams;
  rv: ChamberParams;
  la: ChamberParams;
  ra: ChamberParams;
  valves: {
    mitral: ValveParams;
    aortic: AorticValveParams;
    tricuspid: ValveParams;
    pulmonary: ValveParams;
  };
  systemic: {
    /** Aortic root compliance. */
    cAo: number;
    /**
     * Characteristic impedance between aortic root and distal arteries. In
     * mammals it is about 5–7 % of the peripheral resistance (Westerhof,
     * Lankhaar & Westerhof, 2009).
     */
    rAo: number;
    /**
     * Inertance of the blood column between root and distal arteries. Keep it
     * at rAo² · cAo: with a larger value the two compliances ring against
     * each other and the curves show a second systolic peak that no healthy
     * heart has.
     */
    lAo: number;
    /** Distal systemic arterial compliance. */
    cArt: number;
    /** Systemic vascular resistance (afterload). */
    rSys: number;
    /** Systemic venous compliance (veins hold most of the blood). */
    cVen: number;
    /** Venous return resistance (veins to right atrium). */
    rVen: number;
  };
  pulmonary: {
    /** Pulmonary arterial compliance. */
    cArt: number;
    /** Pulmonary vascular resistance. */
    rPul: number;
    /** Pulmonary venous compliance. */
    cVen: number;
    /** Pulmonary venous resistance (veins to left atrium). */
    rVen: number;
  };
  /**
   * Stressed blood volume, mL: the part of total blood volume that creates
   * pressure. Fluid loading or haemorrhage changes it (preload experiments).
   */
  stressedVolume: number;
}

export const DEFAULT_PARAMS: CardioParams = {
  hr: 72,
  pr: 0.16,
  lv: { emax: 2.45, emin: 0.07, v0: 10 },
  rv: { emax: 0.6, emin: 0.035, v0: 15 },
  la: { emax: 0.3, emin: 0.15, v0: 5 },
  ra: { emax: 0.3, emin: 0.12, v0: 5 },
  valves: {
    mitral: { r: 0.004, rBack: Infinity },
    aortic: { r: 0.011, rBack: Infinity, l: 0.0003, closingVolume: 0.7 },
    tricuspid: { r: 0.003, rBack: Infinity },
    pulmonary: { r: 0.003, rBack: Infinity },
  },
  systemic: {
    cAo: 0.12,
    rAo: 0.06,
    lAo: 0.00043,
    cArt: 1.84,
    rSys: 1.0,
    cVen: 60,
    rVen: 0.035,
  },
  pulmonary: {
    cArt: 4.0,
    rPul: 0.09,
    cVen: 12,
    rVen: 0.01,
  },
  stressedVolume: 970,
};

/** Deep partial for parameter patches (experiments, pathologies). */
export type CardioParamsPatch = {
  [K in keyof CardioParams]?: CardioParams[K] extends object
    ? {
        [P in keyof CardioParams[K]]?: CardioParams[K][P] extends object
          ? Partial<CardioParams[K][P]>
          : CardioParams[K][P];
      }
    : CardioParams[K];
};

export function mergeParams(base: CardioParams, patch: CardioParamsPatch = {}): CardioParams {
  const out = structuredClone(base);
  for (const key of Object.keys(patch) as (keyof CardioParams)[]) {
    const value = patch[key];
    if (value === undefined) continue;
    if (typeof value === 'object' && value !== null) {
      const target = out[key] as unknown as Record<string, unknown>;
      for (const [k2, v2] of Object.entries(value)) {
        if (v2 === undefined) continue;
        if (typeof v2 === 'object' && v2 !== null) {
          target[k2] = { ...(target[k2] as object), ...(v2 as object) };
        } else {
          target[k2] = v2;
        }
      }
    } else {
      (out as unknown as Record<string, unknown>)[key] = value;
    }
  }
  return out;
}

/**
 * Textbook reference ranges for a resting healthy adult, used by the tests
 * and shown in the "About this model" panel. Sources to be confirmed by the
 * reviewer: Guyton & Hall, Textbook of Medical Physiology (14th ed.),
 * chapters 9 and 14; Boron & Boulpaep, Medical Physiology (3rd ed.), ch. 21.
 * The ranges are deliberately broad: they describe normal adults, not one
 * patient.
 */
export const REFERENCE_RANGES = {
  edv: [100, 150],
  esv: [35, 65],
  sv: [60, 90],
  ef: [0.5, 0.7],
  co: [4.0, 7.0],
  aorticSystolic: [105, 135],
  aorticDiastolic: [65, 90],
  map: [80, 105],
  lvedp: [3, 12],
  laMean: [4, 12],
  raMean: [1, 8],
  paSystolic: [15, 30],
  paDiastolic: [5, 15],
  rvSystolic: [15, 30],
} as const satisfies Record<string, readonly [number, number]>;

export type ReferenceKey = keyof typeof REFERENCE_RANGES;
