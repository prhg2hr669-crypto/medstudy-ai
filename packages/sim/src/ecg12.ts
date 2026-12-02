/**
 * Synthetic 12-lead ECG for teaching. Each beat is a sum of Gaussian waves
 * (P, Q, R, S, T) as in McSharry et al., IEEE Trans Biomed Eng
 * 2003;50(3):289–294, plus a smooth ST-segment shift. Leads I and II and the
 * six precordial leads have their own templates; III, aVR, aVL and aVF are
 * derived with Einthoven's and Goldberger's relations, so the limb leads are
 * always mutually consistent (an ST elevation in I and aVL comes with the
 * reciprocal depression in III and aVF).
 *
 * It is NOT a recorded ECG: amplitudes are typical textbook values chosen for
 * readability and must be shown with the label "ECG sintetico didattico".
 */

export const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as const;
export type Lead = (typeof LEADS)[number];

const TEMPLATE_LEADS = ['I', 'II', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as const;
type TemplateLead = (typeof TEMPLATE_LEADS)[number];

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

/** One sinus beat of a template lead, `x` seconds after QRS onset. */
function sinusBeat(x: number, tp: LeadTemplate, tm: BeatTiming): number {
  const scale = Math.sqrt(tm.rr);
  const tCentre = tm.qt - 0.1 * scale;
  const st = tp.st * sigmoid((x - 0.085) / 0.006) * (1 - sigmoid((x - tCentre) / 0.035));
  return (
    tp.p * g(x, -tm.pr + 0.05, 0.022) +
    tp.q * g(x, 0.008, 0.008) +
    tp.r * g(x, 0.03, 0.011) +
    tp.s * g(x, 0.056, 0.011) +
    tp.t * g(x, tCentre, 0.045 * scale) +
    st
  );
}

/** A premature ventricular beat: no P wave, wide QRS, discordant T. */
function pvcBeat(x: number, tp: LeadTemplate, tm: BeatTiming): number {
  const sign = tp.r + tp.s >= 0 ? 1 : -1;
  const amp = Math.max(0.8, Math.abs(tp.r) + Math.abs(tp.s));
  return sign * (amp * g(x, 0.06, 0.035) - 0.35 * amp * g(x, tm.qt + 0.02, 0.06));
}

/** Value of a derived or template lead from the I, II and precordial values. */
function combine(lead: Lead, v: (l: TemplateLead) => number): number {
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

/** The beats `ecgTrace` draws for these options (the bedside monitor syncs its pulse wave and beep to them). */
export function beatSchedule(opts: TraceOptions): Beat[] {
  return beats(opts, beatTiming(opts.hr));
}

function beats(opts: TraceOptions, tm: BeatTiming): Beat[] {
  const out: Beat[] = [];
  let t = opts.startAt ?? 0.25;
  let n = 0;
  while (t < opts.seconds + tm.rr) {
    n++;
    const pvc = !!opts.pvcEvery && n % opts.pvcEvery === 0;
    if (pvc) {
      const at = t - 0.35 * tm.rr;
      out.push({ at, pvc: true });
      t += tm.rr; // full compensatory pause: the next sinus beat keeps the sinus rhythm
      continue;
    }
    out.push({ at: t, pvc: false });
    t += tm.rr;
  }
  return out;
}

/** Sampled trace in mV for one lead. */
export function ecgTrace(lead: Lead, opts: TraceOptions): Float32Array {
  const profile = ECG_PROFILES[opts.profile ?? 'normal'] ?? ECG_PROFILES.normal!;
  const fs = opts.sampleRate ?? 250;
  const tm = beatTiming(opts.hr);
  const list = beats(opts, tm);
  const templates = Object.fromEntries(TEMPLATE_LEADS.map((l) => [l, template(profile, l)])) as Record<
    TemplateLead,
    LeadTemplate
  >;
  const n = Math.round(opts.seconds * fs);
  const out = new Float32Array(n);
  let first = 0;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    while (first < list.length - 1 && list[first]!.at + 1.2 * tm.rr < t) first++;
    let value = 0;
    for (let b = Math.max(0, first - 1); b < list.length && list[b]!.at - 0.4 < t; b++) {
      const beat = list[b]!;
      const x = t - beat.at;
      if (x < -0.35 || x > tm.qt + 0.4) continue;
      value += combine(lead, (l) => (beat.pvc ? pvcBeat(x, templates[l], tm) : sinusBeat(x, templates[l], tm)));
    }
    out[i] = value;
  }
  return out;
}

/** ST shift (mV) of a lead at J + 60 ms, for checks and for the debrief. */
export function stShift(lead: Lead, profileId: string): number {
  const profile = ECG_PROFILES[profileId] ?? ECG_PROFILES.normal!;
  return combine(lead, (l) => template(profile, l).st);
}
