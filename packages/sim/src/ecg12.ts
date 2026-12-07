/**
 * Synthetic 12-lead ECG for teaching. Each complex is a sum of Gaussian waves
 * as in McSharry et al., IEEE Trans Biomed Eng 2003;50(3):289–294, plus a
 * smooth ST-segment shift. Leads I and II and the six precordial leads have
 * their own templates; III, aVR, aVL and aVF are derived with Einthoven's and
 * Goldberger's relations, so the limb leads are always mutually consistent (an
 * ST elevation in I and aVL comes with the reciprocal depression in III and
 * aVF).
 *
 * Atrial and ventricular activity are scheduled on two separate tracks, as in
 * a ladder diagram: the atria (sinus P waves, flutter waves or fibrillation)
 * on one, the ventricles on the other, linked only where an impulse is
 * conducted. That is what lets one generator draw AV blocks, AV dissociation,
 * extrasystoles with their compensatory pause, atrial fibrillation and
 * flutter, bundle branch blocks and ventricular tachycardia. Randomness (the
 * ventricular response in atrial fibrillation, its fibrillatory waves) comes
 * from a seeded generator, so the same request always draws the same trace.
 *
 * It is NOT a recorded ECG: amplitudes and timings are typical textbook values
 * chosen for readability and must be shown with the label "ECG sintetico
 * didattico".
 */

export const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as const;
export type Lead = (typeof LEADS)[number];

/** Leads with their own templates; the other four limb leads are derived from I and II. */
export const TEMPLATE_LEADS = ['I', 'II', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as const;
export type TemplateLead = (typeof TEMPLATE_LEADS)[number];

/** Wave amplitudes in mV; `st` is the ST-segment shift at the J point + 60 ms. */
export interface LeadTemplate {
  p: number;
  q: number;
  r: number;
  s: number;
  t: number;
  st: number;
}

const NORMAL: Record<TemplateLead, LeadTemplate> = {
  I: { p: 0.08, q: -0.04, r: 0.65, s: -0.08, t: 0.22, st: 0 },
  II: { p: 0.15, q: -0.06, r: 1.05, s: -0.12, t: 0.32, st: 0 },
  V1: { p: 0.06, q: 0, r: 0.25, s: -0.95, t: 0.05, st: 0 },
  V2: { p: 0.07, q: 0, r: 0.45, s: -1.35, t: 0.45, st: 0 },
  V3: { p: 0.07, q: -0.02, r: 0.85, s: -0.85, t: 0.5, st: 0 },
  V4: { p: 0.08, q: -0.05, r: 1.35, s: -0.45, t: 0.45, st: 0 },
  V5: { p: 0.08, q: -0.07, r: 1.25, s: -0.2, t: 0.35, st: 0 },
  V6: { p: 0.08, q: -0.06, r: 0.95, s: -0.08, t: 0.28, st: 0 },
};

export interface EcgProfile {
  id: string;
  label: string;
  description: string;
  /** Changes added to the normal templates. */
  delta: Partial<Record<TemplateLead, Partial<LeadTemplate>>>;
}

export const ECG_PROFILES: Record<string, EcgProfile> = {
  normal: {
    id: 'normal',
    label: 'ECG normale',
    description: 'Ritmo sinusale, asse normale, progressione dell’onda R regolare, nessuna alterazione del tratto ST.',
    delta: {},
  },
  stemi_anterior: {
    id: 'stemi_anterior',
    label: 'STEMI anteriore (fase iperacuta)',
    description:
      'Sopraslivellamento del tratto ST in V1–V4 (massimo in V2–V3, circa 3,5–4 mm) e in I e aVL; sottoslivellamento speculare in III e aVF; onde T iperacute in V2–V4. Quadro compatibile con occlusione prossimale della discendente anteriore.',
    delta: {
      I: { st: 0.1, t: 0.08 },
      V1: { st: 0.15, t: 0.15 },
      V2: { st: 0.35, t: 0.45, r: -0.08 },
      V3: { st: 0.4, t: 0.45, r: -0.15 },
      V4: { st: 0.3, t: 0.3 },
      V5: { st: 0.1, t: 0.08 },
    },
  },
  lvh_strain: {
    id: 'lvh_strain',
    label: 'Ipertrofia ventricolare sinistra con sovraccarico («strain»)',
    description:
      'Voltaggi aumentati: onde R alte in I, aVL, V5–V6 e onde S profonde in V1–V3 (indice di Sokolow-Lyon SV1 + RV5 circa 39 mm; Cornell RaVL + SV3 circa 21 mm). Sottoslivellamento del tratto ST con onde T negative asimmetriche in I, aVL, V5–V6; lieve sopraslivellamento discordante del tratto ST in V1–V2 (circa 1 mm), atteso con onde S profonde.',
    delta: {
      I: { r: 0.6, st: -0.07, t: -0.36 },
      II: { r: -0.15, st: -0.02, t: -0.1 },
      V1: { s: -0.85, st: 0.06, t: 0.1 },
      V2: { s: -0.8, st: 0.1, t: 0.15 },
      V3: { s: -0.5, st: 0.05 },
      V4: { r: 0.4, st: -0.04, t: -0.2 },
      V5: { r: 0.85, st: -0.12, t: -0.55 },
      V6: { r: 0.75, st: -0.1, t: -0.45 },
    },
  },
};

function template(profile: EcgProfile, lead: TemplateLead): LeadTemplate {
  const base = NORMAL[lead];
  const d = profile.delta[lead] ?? {};
  return {
    p: base.p + (d.p ?? 0),
    q: base.q + (d.q ?? 0),
    r: base.r + (d.r ?? 0),
    s: base.s + (d.s ?? 0),
    t: base.t + (d.t ?? 0),
    st: base.st + (d.st ?? 0),
  };
}

const profileOf = (id: string | undefined) => ECG_PROFILES[id ?? 'normal'] ?? ECG_PROFILES.normal!;

export interface BeatTiming {
  /** R–R interval, s. */
  rr: number;
  pr: number;
  qt: number;
}

/** PR 160 ms; QT from Bazett with QTc 400 ms. */
export function beatTiming(hr: number): BeatTiming {
  const rr = 60 / hr;
  return { rr, pr: 0.16, qt: 0.4 * Math.sqrt(rr) };
}

const g = (x: number, c: number, w: number) => Math.exp(-((x - c) * (x - c)) / (2 * w * w));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/* ───────────── Ventricular complexes ───────────── */

/** One Gaussian wave: amplitude (mV), centre and standard deviation (s after QRS onset). */
export interface Wave {
  a: number;
  c: number;
  w: number;
}

/** The ventricular complex of one template lead: QRS waves, ST shift and T-wave amplitude (mV). */
export interface Complex {
  qrs: Wave[];
  st: number;
  t: number;
}

/**
 * How the ventricles are activated: through the normal conduction system,
 * with a right or left bundle branch block, or from a ventricular focus (an
 * extrasystole or a ventricular escape beat, and ventricular tachycardia).
 */
export type Morphology = 'normal' | 'rbbb' | 'lbbb' | 'pvc' | 'vt';

/**
 * QRS duration of each morphology, s, as a reader measures it on paper: from the first to the last deflection
 * of at least 0.05 mV (half a small square) in any lead.
 */
export const QRS_DURATION: Record<Morphology, number> = { normal: 0.09, rbbb: 0.13, lbbb: 0.16, pvc: 0.16, vt: 0.18 };

const w = (a: number, c: number, sd: number): Wave => ({ a, c, w: sd });

/** Normal activation: septal q, R, S at fixed times, amplitudes from the (profile-adjusted) template. */
function normalComplex(tp: LeadTemplate): Complex {
  return { qrs: [w(tp.q, 0.008, 0.008), w(tp.r, 0.03, 0.011), w(tp.s, 0.056, 0.011)], st: tp.st, t: tp.t };
}

/**
 * Complete right bundle branch block: normal early activation, then the right
 * ventricle late and slowly, from the left. rSR′ in V1–V2 with the R′ peaking
 * after 50 ms, a wide terminal S in I and V5–V6, QRS 130 ms; ST–T opposite to
 * the terminal deflection in V1–V2 (AHA/ACCF/HRS 2009, part III).
 */
const RBBB: Record<TemplateLead, Complex> = {
  I: { qrs: [w(-0.04, 0.008, 0.008), w(0.7, 0.03, 0.011), w(-0.2, 0.085, 0.018)], st: 0, t: 0.2 },
  II: { qrs: [w(-0.05, 0.008, 0.008), w(0.95, 0.03, 0.011), w(-0.15, 0.085, 0.018)], st: 0, t: 0.3 },
  V1: { qrs: [w(0.2, 0.016, 0.008), w(-0.45, 0.045, 0.011), w(0.75, 0.095, 0.016)], st: -0.04, t: -0.18 },
  V2: { qrs: [w(0.3, 0.018, 0.009), w(-0.8, 0.048, 0.012), w(0.5, 0.098, 0.015)], st: -0.02, t: -0.05 },
  V3: { qrs: [w(0.55, 0.028, 0.011), w(-0.7, 0.058, 0.012), w(0.2, 0.1, 0.014)], st: 0, t: 0.25 },
  V4: { qrs: [w(-0.05, 0.008, 0.008), w(1.1, 0.032, 0.011), w(-0.45, 0.08, 0.018)], st: 0, t: 0.4 },
  V5: { qrs: [w(-0.07, 0.008, 0.008), w(1.2, 0.032, 0.011), w(-0.32, 0.085, 0.018)], st: 0, t: 0.33 },
  V6: { qrs: [w(-0.06, 0.008, 0.008), w(0.9, 0.03, 0.011), w(-0.25, 0.085, 0.018)], st: 0, t: 0.26 },
};

/**
 * Complete left bundle branch block: the septum is activated from the right,
 * so the septal q disappears from I, V5 and V6; the left ventricle is
 * activated late through the myocardium. Broad notched R in I, aVL, V5–V6
 * peaking after 60 ms, deep broad S in V1–V3, QRS 160 ms, ST and T opposite to
 * the QRS (AHA/ACCF/HRS 2009, part III).
 */
const LBBB: Record<TemplateLead, Complex> = {
  I: { qrs: [w(0.45, 0.04, 0.016), w(0.6, 0.095, 0.022)], st: -0.06, t: -0.22 },
  II: { qrs: [w(0.3, 0.045, 0.016), w(0.35, 0.1, 0.022)], st: -0.02, t: -0.06 },
  V1: { qrs: [w(0.06, 0.02, 0.008), w(-1.3, 0.08, 0.03)], st: 0.15, t: 0.35 },
  V2: { qrs: [w(0.1, 0.022, 0.009), w(-1.8, 0.08, 0.03)], st: 0.2, t: 0.45 },
  V3: { qrs: [w(0.15, 0.025, 0.01), w(-1.4, 0.085, 0.03)], st: 0.15, t: 0.35 },
  V4: { qrs: [w(0.5, 0.055, 0.02), w(-0.7, 0.11, 0.02)], st: 0.02, t: 0.05 },
  V5: { qrs: [w(0.85, 0.045, 0.016), w(1.05, 0.1, 0.022)], st: -0.12, t: -0.32 },
  V6: { qrs: [w(0.75, 0.045, 0.016), w(0.9, 0.1, 0.022)], st: -0.1, t: -0.28 },
};

/**
 * A ventricular extrasystole (also used for ventricular escape beats): no P
 * wave of its own, a wide QRS of 160 ms with an inferior axis and a left
 * bundle branch block-like pattern in V1, T wave opposite to the QRS.
 */
const PVC: Record<TemplateLead, Complex> = {
  I: { qrs: [w(0.25, 0.07, 0.03)], st: 0, t: -0.08 },
  II: { qrs: [w(1.3, 0.07, 0.03)], st: 0, t: -0.4 },
  V1: { qrs: [w(0.1, 0.02, 0.009), w(-1.1, 0.08, 0.03)], st: 0, t: 0.35 },
  V2: { qrs: [w(0.15, 0.022, 0.01), w(-1.3, 0.08, 0.03)], st: 0, t: 0.4 },
  V3: { qrs: [w(0.6, 0.06, 0.02), w(-0.7, 0.11, 0.02)], st: 0, t: 0.1 },
  V4: { qrs: [w(1.1, 0.07, 0.028), w(-0.15, 0.13, 0.012)], st: 0, t: -0.3 },
  V5: { qrs: [w(1.2, 0.07, 0.03)], st: 0, t: -0.38 },
  V6: { qrs: [w(1.0, 0.07, 0.03)], st: 0, t: -0.32 },
};

/**
 * Monomorphic ventricular tachycardia from the inferior left ventricle: QRS
 * 180 ms, superior ("north-west") axis with a monophasic R in aVR, a broad R
 * in V1–V2 and a QS in V6; T waves opposite to the QRS.
 */
const VT: Record<TemplateLead, Complex> = {
  I: { qrs: [w(0.15, 0.03, 0.012), w(-0.75, 0.095, 0.032)], st: 0, t: 0.25 },
  II: { qrs: [w(-1.05, 0.085, 0.034)], st: 0, t: 0.35 },
  V1: { qrs: [w(1.1, 0.085, 0.035)], st: 0, t: -0.35 },
  V2: { qrs: [w(1.2, 0.085, 0.035)], st: 0, t: -0.38 },
  V3: { qrs: [w(0.85, 0.08, 0.03), w(-0.35, 0.14, 0.012)], st: 0, t: -0.2 },
  V4: { qrs: [w(0.45, 0.05, 0.02), w(-0.75, 0.11, 0.028)], st: 0, t: 0.15 },
  V5: { qrs: [w(0.25, 0.04, 0.016), w(-0.95, 0.105, 0.03)], st: 0, t: 0.3 },
  V6: { qrs: [w(-1.0, 0.09, 0.034)], st: 0, t: 0.32 },
};

/** Complexes of every morphology for a profile (the profile changes normally conducted beats only). */
export function complexesFor(profileId?: string): Record<Morphology, Record<TemplateLead, Complex>> {
  const profile = profileOf(profileId);
  const normal = Object.fromEntries(TEMPLATE_LEADS.map((l) => [l, normalComplex(template(profile, l))])) as Record<
    TemplateLead,
    Complex
  >;
  return { normal, rbbb: RBBB, lbbb: LBBB, pvc: PVC, vt: VT };
}

const SQRT_2PI = Math.sqrt(2 * Math.PI);
const qrsArea = (c: Complex) => c.qrs.reduce((sum, x) => sum + x.a * x.w * SQRT_2PI, 0);

/**
 * Frontal-plane QRS axis in degrees (−180 to 180), from the net QRS areas in
 * lead I (0°) and aVF (+90°): in the Einthoven model aVF = (√3/2)·|H|·sin θ.
 */
export function qrsAxis(morph: Morphology, profileId?: string): number {
  const { I, aVF } = frontalQrsAreas(morph, profileId);
  return Math.round((Math.atan2((2 * aVF) / Math.sqrt(3), I) * 180) / Math.PI);
}

/** Net QRS areas (mV·s) in leads I and aVF: the two leads of the quadrant method for the axis. */
export function frontalQrsAreas(morph: Morphology, profileId?: string): { I: number; aVF: number } {
  const c = complexesFor(profileId)[morph];
  const i = qrsArea(c.I);
  return { I: i, aVF: qrsArea(c.II) - i / 2 };
}

/* ───────────── Rhythm: what the atria and the ventricles do ───────────── */

/**
 * The rhythm to draw. Rates are in beats per minute, PR intervals in seconds.
 * A first-degree AV block is a sinus rhythm with a PR over 0.2 s.
 */
export type RhythmSpec =
  /** Sinus rhythm; `pvcEvery` replaces every n-th beat with a ventricular extrasystole (2: bigeminy, 3: trigeminy). */
  | { type: 'sinus'; rate: number; pr?: number; pvcEvery?: number }
  /** Atrial fibrillation with this mean ventricular rate. */
  | { type: 'af'; rate: number }
  /** Typical atrial flutter (atrial rate 300 by default) with fixed 2:1 or 4:1 conduction, or variable. */
  | { type: 'flutter'; ratio: 2 | 4 | 'variable'; atrialRate?: number }
  /** Second-degree AV block, Mobitz I: groups of `ratio` P waves, the last one blocked (4 → 4:3). */
  | { type: 'wenckebach'; rate: number; ratio: number; pr?: number }
  /** Second-degree AV block, Mobitz II: constant PR, the last P wave of each group of `ratio` blocked. */
  | { type: 'mobitz2'; rate: number; ratio: number; pr?: number }
  /** 2:1 AV block: every other P wave conducted. */
  | { type: 'avb2to1'; rate: number; pr?: number }
  /** Third-degree AV block: atria at `rate`, ventricles driven by an escape rhythm. */
  | { type: 'avb3'; rate: number; escape: 'junctional' | 'ventricular'; escapeRate: number }
  /** Monomorphic ventricular tachycardia, with the sinus node going on by itself (AV dissociation). */
  | { type: 'vt'; rate: number; atrialRate?: number };

export interface EcgSpec {
  rhythm: RhythmSpec;
  /** Activation of supraventricular beats: normal, or a complete bundle branch block. */
  conduction?: 'normal' | 'rbbb' | 'lbbb';
  /** Morphology overlay for normally conducted beats (a key of ECG_PROFILES). */
  profile?: string;
  seconds: number;
  /** Samples per second (250 Hz is enough for display). */
  sampleRate?: number;
  /** Onset of the first QRS, s. */
  startAt?: number;
  /** Seed of the random parts (atrial fibrillation, variable flutter conduction). */
  seed?: number;
}

/** How the atria show on the ECG: discrete P waves, flutter waves or fibrillation. */
export type AtrialMode = 'p' | 'flutter' | 'fibrillation';

export interface AtrialEvent {
  /** Onset of the P wave; for flutter and fibrillation, the time of the activation (for the ladder diagram). */
  at: number;
  conducted: boolean;
}

export interface VentricularEvent {
  /** QRS onset, s. */
  at: number;
  morph: Morphology;
  /** The preceding R–R interval, s: it sets the length of repolarisation (QT). */
  rr: number;
  origin: 'conducted' | 'junctional' | 'ventricular';
  /** Index in `atrial` of the impulse this beat conducts. */
  from?: number;
}

export interface EcgSchedule {
  mode: AtrialMode;
  atrial: AtrialEvent[];
  ventricular: VentricularEvent[];
  /** Flutter cycle length, s. */
  flutterCycle?: number;
}

/** Small, fast, seeded generator (mulberry32): the same seed always gives the same sequence. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Flutter wave conducted to the QRS after this delay, s. */
const FLUTTER_FR = 0.27;

/** The atrial and ventricular events for a rhythm, from a little before the strip to a little after it. */
export function ecgSchedule(spec: EcgSpec): EcgSchedule {
  const r = spec.rhythm;
  const start = spec.startAt ?? 0.25;
  const end = spec.seconds + 1.5;
  const sv: Morphology = spec.conduction ?? 'normal';
  const seed = spec.seed ?? 1;
  const atrial: AtrialEvent[] = [];
  const ventricular: VentricularEvent[] = [];
  const conduct = (a: number, at: number, rr: number) => {
    atrial.push({ at: a, conducted: true });
    ventricular.push({ at, morph: sv, rr, origin: 'conducted', from: atrial.length - 1 });
  };

  switch (r.type) {
    case 'sinus': {
      const rr = 60 / r.rate;
      const pr = r.pr ?? 0.16;
      let last = start - rr;
      for (let n = 1, t = start; t < end; n++, t += rr) {
        if (r.pvcEvery && n % r.pvcEvery === 0) {
          // The extrasystole comes early; the sinus P wave still fires on time, hidden in it and not
          // conducted, so the next sinus beat keeps the rhythm (full compensatory pause).
          const at = t - 0.35 * rr;
          atrial.push({ at: t - pr, conducted: false });
          ventricular.push({ at, morph: 'pvc', rr: at - last, origin: 'ventricular' });
          last = at;
        } else {
          conduct(t - pr, t, t - last);
          last = t;
        }
      }
      return { mode: 'p', atrial, ventricular };
    }
    case 'af': {
      const mean = 60 / r.rate;
      const beats = seededRandom(seed);
      let last = start - mean;
      for (let t = start; t < end; t += Math.max(0.3, mean * (0.62 + 0.76 * beats()))) {
        ventricular.push({ at: t, morph: sv, rr: t - last, origin: 'conducted' });
        last = t;
      }
      // Chaotic atrial activations (about 350–550 a minute) for the ladder diagram; each QRS conducts
      // the last one that reached the AV node at least 100 ms earlier.
      const chaos = seededRandom(seed ^ 0x51ed27);
      for (let a = start - 1; a < end; a += 0.11 + 0.06 * chaos()) atrial.push({ at: a, conducted: false });
      let k = 0;
      for (const v of ventricular) {
        while (k + 1 < atrial.length && atrial[k + 1]!.at <= v.at - 0.1) k++;
        if (atrial[k]!.at <= v.at - 0.1) {
          atrial[k]!.conducted = true;
          v.from = k;
        }
      }
      return { mode: 'fibrillation', atrial, ventricular };
    }
    case 'flutter': {
      const cl = 60 / (r.atrialRate ?? 300);
      const firstConducted = start - FLUTTER_FR;
      const before = Math.ceil((firstConducted + 1.2) / cl);
      for (let j = -before; firstConducted + j * cl < end; j++)
        atrial.push({ at: firstConducted + j * cl, conducted: false });
      const pick = seededRandom(seed);
      const step = () => (r.ratio === 'variable' ? (pick() < 0.5 ? 2 : 4) : r.ratio);
      let last = start - (r.ratio === 'variable' ? 2 : r.ratio) * cl;
      for (let i = before; i < atrial.length; i += step()) {
        const at = atrial[i]!.at + FLUTTER_FR;
        if (at >= end) break;
        atrial[i]!.conducted = true;
        ventricular.push({ at, morph: sv, rr: at - last, origin: 'conducted', from: i });
        last = at;
      }
      return { mode: 'flutter', atrial, ventricular, flutterCycle: cl };
    }
    case 'wenckebach':
    case 'mobitz2':
    case 'avb2to1': {
      const pp = 60 / r.rate;
      const n = r.type === 'avb2to1' ? 2 : Math.max(2, Math.round(r.ratio));
      const pr0 = r.pr ?? (r.type === 'wenckebach' ? 0.2 : 0.16);
      // Mobitz I: the PR lengthens by less at each beat (+100, +50, +25 ms…), so the R–R intervals shorten
      // before the pause, and the pause is shorter than two P–P intervals.
      const prs = Array.from({ length: n - 1 }, (_, j) => (r.type === 'wenckebach' ? pr0 + 0.2 * (1 - 0.5 ** j) : pr0));
      // The blocked P wave of the previous group, so the strip opens with a pause.
      atrial.push({ at: start - prs[0]! - pp, conducted: false });
      let last = start - (2 * pp - (prs[n - 2]! - prs[0]!));
      for (let j = 0, p = start - prs[0]!; p < end; j = (j + 1) % n, p += pp) {
        if (j < n - 1) {
          const at = p + prs[j]!;
          conduct(p, at, at - last);
          last = at;
        } else atrial.push({ at: p, conducted: false });
      }
      return { mode: 'p', atrial, ventricular };
    }
    case 'avb3': {
      const pp = 60 / r.rate;
      const vv = 60 / r.escapeRate;
      const morph: Morphology = r.escape === 'ventricular' ? 'pvc' : sv;
      for (let t = start, last = start - vv; t < end; last = t, t += vv)
        ventricular.push({
          at: t,
          morph,
          rr: t - last,
          origin: r.escape === 'ventricular' ? 'ventricular' : 'junctional',
        });
      // No impulse crosses: the P waves march on at their own rate, unrelated to the QRS.
      const first = start + 0.3 - Math.ceil((start + 1.3) / pp) * pp;
      for (let a = first, j = 0; a < end; j++, a = first + j * pp) atrial.push({ at: a, conducted: false });
      return { mode: 'p', atrial, ventricular };
    }
    case 'vt': {
      const vv = 60 / r.rate;
      const pp = 60 / (r.atrialRate ?? 85);
      for (let t = start, last = start - vv; t < end; last = t, t += vv)
        ventricular.push({ at: t, morph: 'vt', rr: t - last, origin: 'ventricular' });
      const first = start + 0.12 - Math.ceil((start + 1.12) / pp) * pp;
      for (let a = first, j = 0; a < end; j++, a = first + j * pp) atrial.push({ at: a, conducted: false });
      return { mode: 'p', atrial, ventricular };
    }
  }
}

/* ───────────── Atrial waveforms ───────────── */

/** Typical counter-clockwise flutter: the wave in the inferior leads over one cycle (positive amplitude = negative sawtooth). */
const FLUTTER_KNOTS: [number, number][] = [
  [0, 0],
  [0.45, -0.3],
  [0.62, -0.62],
  [0.72, -1],
  [0.86, 0.3],
];

function flutterShapeRaw(phase: number): number {
  const k = FLUTTER_KNOTS;
  const n = k.length;
  const x = ((phase % 1) + 1) % 1;
  let i = n - 1;
  for (let j = 0; j < n; j++) if (k[j]![0] <= x) i = j;
  const at = (j: number) => {
    const m = ((j % n) + n) % n;
    return { x: k[m]![0] + Math.floor(j / n), y: k[m]![1] };
  };
  // Periodic Catmull–Rom spline through the knots.
  const p0 = at(i - 1);
  const p1 = at(i);
  const p2 = at(i + 1);
  const p3 = at(i + 2);
  const t = (x - p1.x) / (p2.x - p1.x);
  const m1 = ((p2.y - p0.y) / (p2.x - p0.x)) * (p2.x - p1.x);
  const m2 = ((p3.y - p1.y) / (p3.x - p1.x)) * (p2.x - p1.x);
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1.y + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2.y + (t3 - t2) * m2;
}

/** The flutter wave has no isoelectric baseline: the ECG's baseline is its mean. */
const FLUTTER_MEAN = (() => {
  let sum = 0;
  for (let i = 0; i < 1000; i++) sum += flutterShapeRaw(i / 1000);
  return sum / 1000;
})();
const flutterShape = (phase: number) => flutterShapeRaw(phase) - FLUTTER_MEAN;

/** Phase of the flutter cycle at which the steep negative deflection begins (the atrial event time). */
const FLUTTER_EVENT_PHASE = 0.55;

/** Flutter amplitude per lead: negative sawtooth in II (and so III and aVF), positive deflections in V1. */
const FLUTTER_AMP: Record<TemplateLead, number> = {
  I: -0.02,
  II: 0.2,
  V1: -0.13,
  V2: -0.07,
  V3: -0.03,
  V4: 0,
  V5: 0.03,
  V6: 0.05,
};

/** Fibrillatory waves: a right-atrial source (seen best in V1) and a left/inferior one, weights per lead in mV. */
const FIB_WEIGHTS: Record<TemplateLead, [number, number]> = {
  I: [0.01, 0.012],
  II: [0.015, 0.045],
  V1: [0.075, 0.012],
  V2: [0.05, 0.012],
  V3: [0.028, 0.012],
  V4: [0.014, 0.012],
  V5: [0.008, 0.012],
  V6: [0.006, 0.012],
};

/** One fibrillatory source: a few sinusoids at 5–8 Hz with slowly drifting amplitude, unit RMS. */
function fibrillationSource(seed: number, fLo: number, fHi: number): (t: number) => number {
  const rnd = seededRandom(seed);
  const parts = Array.from({ length: 4 }, () => ({
    f: fLo + (fHi - fLo) * rnd(),
    ph: 2 * Math.PI * rnd(),
    m: 0.12 + 0.35 * rnd(),
    mph: 2 * Math.PI * rnd(),
    a: 0.6 + 0.4 * rnd(),
  }));
  const rms = Math.sqrt(parts.reduce((s, p) => s + (p.a * p.a * (0.6 * 0.6 + 0.08)) / 2, 0));
  return (t) =>
    parts.reduce(
      (s, p) =>
        s + p.a * (0.6 + 0.4 * Math.sin(2 * Math.PI * p.m * t + p.mph)) * Math.sin(2 * Math.PI * p.f * t + p.ph),
      0,
    ) / rms;
}

/* ───────────── Drawing the trace ───────────── */

type Buffers = Record<TemplateLead, Float32Array>;

function addAtrial(buf: Buffers, sched: EcgSchedule, spec: EcgSpec, fs: number, n: number) {
  const profile = profileOf(spec.profile);
  if (sched.mode === 'p') {
    const amp = TEMPLATE_LEADS.map((l) => template(profile, l).p);
    for (const a of sched.atrial) {
      const from = Math.max(0, Math.floor((a.at - 0.04) * fs));
      const to = Math.min(n, Math.ceil((a.at + 0.15) * fs));
      for (let i = from; i < to; i++) {
        const pw = g(i / fs - a.at, 0.05, 0.022);
        TEMPLATE_LEADS.forEach((l, k) => (buf[l][i]! += amp[k]! * pw));
      }
    }
    return;
  }
  if (sched.mode === 'flutter') {
    const cl = sched.flutterCycle!;
    const t0 = sched.atrial[0]?.at ?? 0;
    for (let i = 0; i < n; i++) {
      const f = flutterShape((i / fs - t0) / cl + FLUTTER_EVENT_PHASE);
      for (const l of TEMPLATE_LEADS) buf[l][i]! += FLUTTER_AMP[l] * f;
    }
    return;
  }
  const seed = spec.seed ?? 1;
  const right = fibrillationSource(seed ^ 0x2545f491, 6, 8);
  const left = fibrillationSource(seed ^ 0x6a09e667, 5, 7);
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    const ra = right(t);
    const la = left(t);
    for (const l of TEMPLATE_LEADS) buf[l][i]! += FIB_WEIGHTS[l][0] * ra + FIB_WEIGHTS[l][1] * la;
  }
}

/** Repolarisation timing of a beat: QT follows the preceding R–R (Bazett, QTc 400 ms) and lengthens with a wide QRS. */
export function repolarisation(morph: Morphology, rr: number) {
  const scale = Math.sqrt(Math.min(2.5, Math.max(0.25, rr)));
  const qt = 0.4 * scale + (QRS_DURATION[morph] - 0.09);
  return { qt, tCentre: qt - 0.1 * scale, tWidth: 0.045 * scale, j: QRS_DURATION[morph] - 0.005 };
}

function addVentricular(buf: Buffers, sched: EcgSchedule, profileId: string | undefined, fs: number, n: number) {
  const complexes = complexesFor(profileId);
  for (const v of sched.ventricular) {
    const c = complexes[v.morph];
    const { tCentre, tWidth, j } = repolarisation(v.morph, v.rr);
    const from = Math.max(0, Math.floor((v.at - 0.04) * fs));
    const to = Math.min(n, Math.ceil((v.at + tCentre + Math.max(4 * tWidth, 0.3)) * fs));
    for (let i = from; i < to; i++) {
      const x = i / fs - v.at;
      const stShape = sigmoid((x - j) / 0.006) * (1 - sigmoid((x - tCentre) / 0.035));
      const tShape = g(x, tCentre, tWidth);
      for (const l of TEMPLATE_LEADS) {
        const k = c[l];
        let value = k.st * stShape + k.t * tShape;
        for (const q of k.qrs) value += q.a * g(x, q.c, q.w);
        buf[l][i]! += value;
      }
    }
  }
}

/** All twelve leads, sampled, in mV. */
export function ecgLeads(spec: EcgSpec): Record<Lead, Float32Array> {
  const fs = spec.sampleRate ?? 250;
  const n = Math.round(spec.seconds * fs);
  const sched = ecgSchedule(spec);
  const buf = Object.fromEntries(TEMPLATE_LEADS.map((l) => [l, new Float32Array(n)])) as Buffers;
  addAtrial(buf, sched, spec, fs, n);
  addVentricular(buf, sched, spec.profile, fs, n);
  const derived = (f: (i: number, ii: number) => number) => {
    const out = new Float32Array(n);
    for (let k = 0; k < n; k++) out[k] = f(buf.I[k]!, buf.II[k]!);
    return out;
  };
  return {
    ...buf,
    III: derived((i, ii) => ii - i),
    aVR: derived((i, ii) => -(i + ii) / 2),
    aVL: derived((i, ii) => i - ii / 2),
    aVF: derived((i, ii) => ii - i / 2),
  };
}

/* ───────────── What a careful reader would measure ───────────── */

export type Regularity = 'regular' | 'regularly_irregular' | 'irregularly_irregular';

export interface EcgFacts {
  /** Ventricular rate from the mean R–R interval on the strip, beats per minute. */
  ventricularRate: number;
  /** Atrial rate (P waves or flutter waves); null in atrial fibrillation. */
  atrialRate: number | null;
  regularity: Regularity;
  atrial: AtrialMode;
  /** PR intervals of the conducted P waves on the strip, ms, distinct values in order of appearance. */
  pr: number[];
  /** QRS duration of the dominant complexes, ms. */
  qrs: number;
  /** QT and QTc (Bazett) of the dominant complexes, ms; not given when the R–R intervals vary. */
  qt: number | null;
  qtc: number | null;
  /** Frontal-plane QRS axis of the dominant complexes, degrees. */
  axis: number;
  /** Activation of the dominant complexes. */
  morphology: Morphology;
  /** Beats on the strip: conducted, from a ventricular or junctional focus, and P waves not conducted. */
  conducted: number;
  ectopic: number;
  blocked: number;
}

const REGULARITY: Record<RhythmSpec['type'], (r: RhythmSpec) => Regularity> = {
  sinus: (r) => (r.type === 'sinus' && r.pvcEvery ? 'regularly_irregular' : 'regular'),
  af: () => 'irregularly_irregular',
  flutter: (r) => (r.type === 'flutter' && r.ratio === 'variable' ? 'irregularly_irregular' : 'regular'),
  wenckebach: () => 'regularly_irregular',
  mobitz2: () => 'regularly_irregular',
  avb2to1: () => 'regular',
  avb3: () => 'regular',
  vt: () => 'regular',
};

export function ecgFacts(spec: EcgSpec): EcgFacts {
  const sched = ecgSchedule(spec);
  const inStrip = (t: number) => t >= 0 && t < spec.seconds;
  const beats = sched.ventricular.filter((v) => inStrip(v.at));
  const rrs = beats.slice(1).map((v, i) => v.at - beats[i]!.at);
  const meanRr = rrs.length
    ? rrs.reduce((a, b) => a + b, 0) / rrs.length
    : 60 / ('rate' in spec.rhythm ? spec.rhythm.rate : 75);
  const counts = new Map<Morphology, number>();
  for (const v of beats) counts.set(v.morph, (counts.get(v.morph) ?? 0) + 1);
  const dominant = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'normal';
  const regularity = REGULARITY[spec.rhythm.type](spec.rhythm);
  const r = spec.rhythm;
  const atrialRate =
    r.type === 'af'
      ? null
      : r.type === 'flutter'
        ? 60 / sched.flutterCycle!
        : r.type === 'vt'
          ? (r.atrialRate ?? 85)
          : r.rate;
  const pr: number[] = [];
  for (const v of beats) {
    if (v.from === undefined || sched.mode !== 'p') continue;
    const ms = Math.round((v.at - sched.atrial[v.from]!.at) * 1000);
    if (!pr.includes(ms)) pr.push(ms);
  }
  // QT is read on beats that follow equal R–R intervals; not in ventricular tachycardia.
  const qtRr = dominant === 'vt' ? null : regularity === 'regular' ? meanRr : r.type === 'sinus' ? 60 / r.rate : null;
  const rep = qtRr === null ? null : repolarisation(dominant, qtRr);
  return {
    ventricularRate: Math.round(60 / meanRr),
    atrialRate: atrialRate === null ? null : Math.round(atrialRate),
    regularity,
    atrial: sched.mode,
    pr,
    qrs: Math.round(QRS_DURATION[dominant] * 1000),
    qt: rep ? Math.round(rep.qt * 1000) : null,
    qtc: rep && qtRr ? Math.round((rep.qt / Math.sqrt(qtRr)) * 1000) : null,
    axis: qrsAxis(dominant, spec.profile),
    morphology: dominant,
    conducted: beats.filter((v) => v.origin === 'conducted').length,
    ectopic: beats.filter((v) => v.origin !== 'conducted').length,
    blocked: sched.atrial.filter((a) => inStrip(a.at) && !a.conducted && sched.mode === 'p').length,
  };
}

/* ───────────── Compatibility with the bedside monitor and the case ECGs ───────────── */

export interface TraceOptions {
  profile?: string;
  hr: number;
  seconds: number;
  /** Samples per second (250 Hz is enough for display). */
  sampleRate?: number;
  /** Every n-th beat is a premature ventricular beat (followed by a compensatory pause). */
  pvcEvery?: number;
  /** Offset of the first QRS, s. */
  startAt?: number;
}

export interface Beat {
  /** QRS onset, s. */
  at: number;
  pvc: boolean;
}

/** A sinus rhythm with optional extrasystoles, as the clinical cases describe it. */
export function sinusSpec(opts: TraceOptions): EcgSpec {
  return {
    rhythm: { type: 'sinus', rate: opts.hr, pvcEvery: opts.pvcEvery },
    profile: opts.profile,
    seconds: opts.seconds,
    sampleRate: opts.sampleRate,
    startAt: opts.startAt,
  };
}

/** The beats `ecgTrace` draws for these options (the bedside monitor syncs its pulse wave and beep to them). */
export function beatSchedule(opts: TraceOptions): Beat[] {
  return ecgSchedule(sinusSpec(opts)).ventricular.map((v) => ({ at: v.at, pvc: v.morph === 'pvc' }));
}

/** Sampled trace in mV for one lead. */
export function ecgTrace(lead: Lead, opts: TraceOptions): Float32Array {
  return ecgLeads(sinusSpec(opts))[lead];
}

/** ST shift (mV) of a lead at J + 60 ms, for checks and for the debrief. */
export function stShift(lead: Lead, profileId: string): number {
  const profile = profileOf(profileId);
  const v = (l: TemplateLead) => template(profile, l).st;
  switch (lead) {
    case 'III':
      return v('II') - v('I');
    case 'aVR':
      return -(v('I') + v('II')) / 2;
    case 'aVL':
      return v('I') - v('II') / 2;
    case 'aVF':
      return v('II') - v('I') / 2;
    default:
      return v(lead);
  }
}
