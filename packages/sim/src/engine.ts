import { normalizeText } from '@medstudy/content';
import type { Criterion, Effect, Fact, Outcome, Rhythm, RubricItem, Scenario, Vitals } from './schema';

/* ──────────────────────────────── Types ──────────────────────────────── */

export type SimAction =
  | { type: 'ask'; text: string }
  | { type: 'examine'; itemId: string }
  | { type: 'order'; investigationId: string }
  | { type: 'treat'; treatmentId: string }
  | { type: 'diagnose'; diagnosisId: string }
  | { type: 'differential'; diagnosisIds: string[] }
  | { type: 'wait'; minutes: number }
  | { type: 'end' };

export interface SimEvent {
  /** Scenario clock, minutes from first medical contact. */
  minute: number;
  kind: 'student' | 'patient' | 'finding' | 'result' | 'treatment' | 'monitor' | 'info' | 'warning' | 'end';
  text: string;
  /** Action key or authored id that produced it. */
  ref?: string;
}

export interface PendingResult {
  investigationId: string;
  readyAt: number;
}

/** The delayed effect of a treatment, due at `at` on the case clock. */
export interface ScheduledEffect {
  treatmentId: string;
  at: number;
}

export interface SimState {
  scenarioId: string;
  version: string;
  minute: number;
  vitals: Vitals;
  rhythm: Rhythm;
  /** First minute each action key was done (see schema.ts for the key format). */
  done: Record<string, number>;
  pending: PendingResult[];
  /** Investigations whose results are available, with the minute they arrived. */
  results: Record<string, number>;
  /**
   * Heart rate and rhythm when each result arrived, so a tracing is always
   * redrawn as it was acquired (optional: sessions saved before 0.2 lack it).
   */
  resultVitals?: Record<string, { hr: number; rhythm: Rhythm }>;
  diagnosis: string | null;
  differential: string[];
  firedEvents: string[];
  /** Delayed treatment effects still to come (optional: sessions saved before 0.3 lack it). */
  scheduled?: ScheduledEffect[];
  log: SimEvent[];
  status: 'running' | 'ended';
  endReason: 'transferred' | 'timeout' | 'stopped' | 'deteriorated' | null;
  /** The action key or event id that ended the case (optional: sessions saved before 0.3 lack it). */
  endedBy?: string | null;
}

export interface ActResult {
  state: SimState;
  events: SimEvent[];
}

/* ────────────────────────────── Dialogue ─────────────────────────────── */

/** Word-start match: "fum" matches "fuma" and "fumatore", not "profumo". */
function startsWord(norm: string, term: string): boolean {
  const escaped = normalizeText(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![a-z0-9])${escaped}`).test(norm);
}

function intentMatches(norm: string, intent: string[]): boolean {
  return intent.every((term) => term.split('|').some((alt) => startsWord(norm, alt)));
}

/**
 * Facts a question asks about, best first. The patient can only disclose
 * authored facts: a question that matches none gets a neutral reply.
 */
export function matchFacts(scenario: Scenario, question: string, limit = 3): Fact[] {
  const norm = normalizeText(question);
  const scored: { fact: Fact; score: number }[] = [];
  for (const fact of scenario.facts) {
    let best = 0;
    for (const intent of fact.intents) if (intentMatches(norm, intent)) best = Math.max(best, intent.length);
    if (best) scored.push({ fact, score: best });
  }
  // "How are you?"-type facts answer only when nothing more specific matched.
  const specific = scored.filter((s) => s.fact.category !== 'presenting');
  return (specific.length ? specific : scored)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.fact);
}

export const UNKNOWN_QUESTION_REPLY =
  'Non saprei cosa dirle, dottore. (Suggerimento: chiedi di esordio, tipo, sede e irradiazione del dolore, sintomi associati, fattori di rischio, farmaci, allergie.)';

/* ─────────────────────────────── Engine ──────────────────────────────── */

const LIMITS: Record<keyof Vitals, [number, number]> = {
  hr: [20, 220],
  sbp: [40, 260],
  dbp: [20, 160],
  spo2: [50, 100],
  rr: [4, 60],
  temp: [30, 43],
  pain: [0, 10],
};

function applyEffect(state: SimState, effect: Effect) {
  for (const [k, d] of Object.entries(effect.vitals ?? {}) as [keyof Vitals, number][]) {
    const [lo, hi] = LIMITS[k];
    state.vitals[k] = Math.min(hi, Math.max(lo, Math.round((state.vitals[k] + d) * 10) / 10));
  }
  if (effect.rhythm) state.rhythm = effect.rhythm;
}

export function startSession(scenario: Scenario): SimState {
  return {
    scenarioId: scenario.id,
    version: scenario.version,
    minute: 0,
    vitals: { ...scenario.initial.vitals },
    rhythm: scenario.initial.rhythm,
    done: {},
    pending: [],
    results: {},
    resultVitals: {},
    diagnosis: null,
    differential: [],
    firedEvents: [],
    scheduled: [],
    log: [{ minute: 0, kind: 'info', text: scenario.patient.arrival }],
    status: 'running',
    endReason: null,
    endedBy: null,
  };
}

/** A result becomes available now: remember when, and the rhythm it was recorded in. */
function deliver(state: SimState, investigationId: string) {
  state.results[investigationId] = state.minute;
  (state.resultVitals ??= {})[investigationId] = { hr: state.vitals.hr, rhythm: state.rhythm };
}

function mark(state: SimState, key: string, minute: number) {
  if (state.done[key] === undefined) state.done[key] = minute;
}

/**
 * Move the clock forward, delivering results, delayed treatment effects and
 * authored events in time order (at the same minute: results, then effects,
 * then events).
 */
function advance(scenario: Scenario, state: SimState, to: number, out: SimEvent[]) {
  const target = Math.min(to, scenario.timeLimit);
  for (;;) {
    const nextResult = state.pending.filter((p) => p.readyAt <= target).sort((a, b) => a.readyAt - b.readyAt)[0];
    const nextEffect = (state.scheduled ?? []).filter((s) => s.at <= target).sort((a, b) => a.at - b.at)[0];
    const nextEvent = scenario.events
      .filter((e) => !state.firedEvents.includes(e.id) && e.atMinute <= target && e.atMinute >= 0)
      .sort((a, b) => a.atMinute - b.atMinute)[0];
    if (!nextResult && !nextEffect && !nextEvent) break;
    const resultAt = nextResult?.readyAt ?? Infinity;
    const effectAt = nextEffect?.at ?? Infinity;
    const eventAt = nextEvent?.atMinute ?? Infinity;
    if (nextEffect && effectAt < resultAt && effectAt <= eventAt) {
      state.minute = Math.max(state.minute, effectAt);
      state.scheduled = (state.scheduled ?? []).filter((s) => s !== nextEffect);
      const tr = scenario.treatments.find((t) => t.id === nextEffect.treatmentId);
      if (tr?.later) {
        applyEffect(state, tr.later.effect);
        push(state, out, {
          minute: state.minute,
          kind: 'treatment',
          text: tr.later.effect.message,
          ref: `later:${tr.id}`,
        });
      }
      continue;
    }
    if (nextResult && resultAt <= eventAt) {
      state.minute = Math.max(state.minute, nextResult.readyAt);
      state.pending = state.pending.filter((p) => p !== nextResult);
      const inv = scenario.investigations.find((i) => i.id === nextResult.investigationId)!;
      deliver(state, inv.id);
      push(state, out, {
        minute: state.minute,
        kind: 'result',
        text: `${inv.label}: ${inv.result}`,
        ref: `order:${inv.id}`,
      });
      continue;
    }
    const ev = nextEvent!;
    state.firedEvents.push(ev.id);
    const prevented = ev.unless.some((k) => state.done[k] !== undefined && state.done[k]! <= ev.atMinute);
    if (prevented) continue;
    state.minute = Math.max(state.minute, ev.atMinute);
    applyEffect(state, ev.effect);
    push(state, out, { minute: state.minute, kind: ev.ends ? 'end' : 'monitor', text: ev.effect.message, ref: ev.id });
    if (ev.ends) {
      end(state, out, 'deteriorated', ev.id);
      return;
    }
  }
  state.minute = Math.max(state.minute, target);
  if (target >= scenario.timeLimit && state.status === 'running') {
    push(state, out, {
      minute: state.minute,
      kind: 'end',
      text: `Sono trascorsi ${scenario.timeLimit} minuti: il caso si chiude qui.`,
    });
    end(state, out, 'timeout');
  }
}

function push(state: SimState, out: SimEvent[], e: SimEvent) {
  const ev = { ...e, minute: Math.round(e.minute * 10) / 10 };
  state.log.push(ev);
  out.push(ev);
}

function end(state: SimState, _out: SimEvent[], reason: NonNullable<SimState['endReason']>, by: string | null = null) {
  state.status = 'ended';
  state.endReason = reason;
  state.endedBy = by;
  state.scheduled = [];
}

/**
 * The engine: a pure function (state, action) → (state', events). The input
 * state is never mutated, so every run can be replayed from its action log.
 */
export function act(scenario: Scenario, input: SimState, action: SimAction): ActResult {
  const state: SimState = structuredClone(input);
  const out: SimEvent[] = [];
  if (state.status === 'ended') return { state, events: out };
  const now = state.minute;

  switch (action.type) {
    case 'ask': {
      const text = action.text.trim().slice(0, 300);
      if (!text) break;
      push(state, out, { minute: now, kind: 'student', text });
      const facts = matchFacts(scenario, text);
      if (!facts.length)
        push(state, out, { minute: now, kind: 'patient', text: scenario.unknownReply ?? UNKNOWN_QUESTION_REPLY });
      for (const f of facts) {
        mark(state, `ask:${f.id}`, now);
        push(state, out, { minute: now, kind: 'patient', text: f.answer, ref: `ask:${f.id}` });
      }
      advance(scenario, state, now + scenario.minutesPerQuestion, out);
      break;
    }
    case 'examine': {
      const item = scenario.exam.find((e) => e.id === action.itemId);
      if (!item) break;
      push(state, out, { minute: now, kind: 'student', text: `Esame obiettivo: ${item.label.toLowerCase()}` });
      advance(scenario, state, now + item.minutes, out);
      if (state.status !== 'running') break;
      mark(state, `examine:${item.id}`, state.minute);
      push(state, out, { minute: state.minute, kind: 'finding', text: item.finding, ref: `examine:${item.id}` });
      break;
    }
    case 'order': {
      const inv = scenario.investigations.find((i) => i.id === action.investigationId);
      if (!inv) break;
      if (state.done[`order:${inv.id}`] !== undefined && inv.kind !== 'ecg') {
        push(state, out, { minute: now, kind: 'info', text: `${inv.label}: già richiesto.` });
        break;
      }
      push(state, out, { minute: now, kind: 'student', text: `Richiedo: ${inv.label}` });
      advance(scenario, state, now + inv.minutes, out);
      if (state.status !== 'running') break;
      mark(state, `order:${inv.id}`, state.minute);
      if (inv.resultAfter === 0) {
        deliver(state, inv.id);
        push(state, out, {
          minute: state.minute,
          kind: 'result',
          text: `${inv.label}: ${inv.result}`,
          ref: `order:${inv.id}`,
        });
      } else {
        state.pending.push({ investigationId: inv.id, readyAt: state.minute + inv.resultAfter });
        push(state, out, {
          minute: state.minute,
          kind: 'info',
          text: `${inv.label}: prelievo eseguito, risultato atteso tra circa ${inv.resultAfter} minuti.`,
        });
      }
      break;
    }
    case 'treat': {
      const tr = scenario.treatments.find((t) => t.id === action.treatmentId);
      if (!tr) break;
      const missing = tr.requires.filter((k) => state.done[k] === undefined);
      if (missing.length) {
        push(state, out, { minute: now, kind: 'warning', text: tr.blockedMessage ?? 'Non ancora possibile.' });
        break;
      }
      if (state.done[`treat:${tr.id}`] !== undefined && !tr.ends) {
        push(state, out, { minute: now, kind: 'info', text: `${tr.label}: già eseguito.` });
        break;
      }
      push(state, out, { minute: now, kind: 'student', text: tr.label });
      const hypotensive = !!tr.lowPressure && state.vitals.sbp < tr.lowPressure.belowSbp;
      const effect = hypotensive ? tr.lowPressure!.effect : tr.effect;
      mark(state, `treat:${tr.id}`, now);
      applyEffect(state, effect);
      push(state, out, { minute: now, kind: 'treatment', text: effect.message, ref: `treat:${tr.id}` });
      if (tr.ends) {
        state.minute = now + tr.minutes;
        end(state, out, 'transferred', `treat:${tr.id}`);
        push(state, out, { minute: state.minute, kind: 'end', text: 'Il caso si chiude: passa al debriefing.' });
        break;
      }
      if (tr.later && !hypotensive)
        (state.scheduled ??= []).push({ treatmentId: tr.id, at: now + tr.later.afterMinutes });
      advance(scenario, state, now + tr.minutes, out);
      break;
    }
    case 'diagnose': {
      const dx = scenario.diagnoses.find((d) => d.id === action.diagnosisId);
      if (!dx) break;
      state.diagnosis = dx.id;
      mark(state, `diagnose:${dx.id}`, now);
      push(state, out, { minute: now, kind: 'student', text: `Diagnosi di lavoro: ${dx.label}` });
      break;
    }
    case 'differential': {
      const ids = action.diagnosisIds.filter((id) => scenario.diagnoses.some((d) => d.id === id));
      for (const id of ids) {
        if (!state.differential.includes(id)) state.differential.push(id);
        mark(state, `differential:${id}`, now);
      }
      if (ids.length)
        push(state, out, {
          minute: now,
          kind: 'student',
          text: `Diagnosi differenziale: ${ids.map((id) => scenario.diagnoses.find((d) => d.id === id)!.label).join(', ')}`,
        });
      break;
    }
    case 'wait': {
      const minutes = Math.min(30, Math.max(1, Math.round(action.minutes)));
      push(state, out, { minute: now, kind: 'student', text: `Attendo ${minutes} minuti.` });
      advance(scenario, state, now + minutes, out);
      break;
    }
    case 'end': {
      push(state, out, { minute: now, kind: 'end', text: 'Caso interrotto dallo studente.' });
      end(state, out, 'stopped');
      break;
    }
  }
  return { state, events: out };
}

/** Replay a whole run from its actions (used by tests and to rebuild a session). */
export function replay(scenario: Scenario, actions: SimAction[]): SimState {
  let s = startSession(scenario);
  for (const a of actions) s = act(scenario, s, a).state;
  return s;
}

/* ─────────────────────────────── Debrief ─────────────────────────────── */

export interface DebriefItem {
  id: string;
  label: string;
  category: RubricItem['category'];
  status: 'met' | 'missed' | 'na';
  /** Minute of the action that met it, when relevant. */
  minute?: number;
  feedback: string;
  topicIds: string[];
  sources: RubricItem['sources'];
}

export interface DebriefMilestone {
  id: string;
  label: string;
  hint: string;
  missing: string;
  /** Minutes from the start of the interval to its end; null when it did not happen. */
  minutes: number | null;
  /** Minute of the case clock at which the interval ended (null when it did not). */
  at: number | null;
  /** True when the interval starts at an action rather than at arrival. */
  fromAction: boolean;
  target: number | null;
  /** Whether the target was met; null without a target. */
  met: boolean | null;
}

export interface Debrief {
  outcome: NonNullable<SimState['endReason']> | 'running';
  /** The action key or event id that ended the case, when known. */
  endedBy: string | null;
  minutes: number;
  milestones: DebriefMilestone[];
  items: DebriefItem[];
  counts: { criticalMet: number; critical: number; importantMet: number; important: number; errors: number };
  missedFacts: { id: string; label: string }[];
  missedExam: { id: string; label: string }[];
  diagnosis: { chosen: string | null; correct: string; right: boolean };
  investigations: { id: string; label: string; interpretation: string; ordered: boolean }[];
  learningEvents: { topicId: string; outcome: 'correct' | 'incorrect'; weight: number; ref: string }[];
  summary: string;
}

/** First minute any of the keys was done. */
function firstOf(done: Record<string, number>, keys: string[]): number | undefined {
  const times = keys.map((k) => done[k]).filter((x): x is number => x !== undefined);
  return times.length ? Math.min(...times) : undefined;
}

function evaluate(c: Criterion, done: Record<string, number>): { status: 'met' | 'missed' | 'na'; minute?: number } {
  const at = (k: string) => done[k];
  switch (c.kind) {
    case 'done_within': {
      const m = at(c.key);
      return m !== undefined && m <= c.minutes ? { status: 'met', minute: m } : { status: 'missed', minute: m };
    }
    case 'any_within': {
      const m = firstOf(done, c.any);
      return m !== undefined && m <= c.minutes ? { status: 'met', minute: m } : { status: 'missed', minute: m };
    }
    case 'done': {
      const m = firstOf(done, c.any);
      return m !== undefined ? { status: 'met', minute: m } : { status: 'missed' };
    }
    case 'not_done': {
      const m = firstOf(done, c.any);
      return m === undefined ? { status: 'met' } : { status: 'missed', minute: m };
    }
    case 'before': {
      const first = firstOf(done, c.first);
      const then = firstOf(done, c.then);
      if (then === undefined) {
        if (c.otherwise === 'na') return { status: 'na' };
        if (c.otherwise === 'met') return { status: 'met' };
        return first !== undefined ? { status: 'met', minute: first } : { status: 'missed' };
      }
      return first !== undefined && first <= then
        ? { status: 'met', minute: first }
        : { status: 'missed', minute: then };
    }
    case 'gap_within': {
      const from = at(c.from);
      const to = at(c.to);
      if (from === undefined || to === undefined) return { status: 'missed' };
      return to - from <= c.minutes ? { status: 'met', minute: to } : { status: 'missed', minute: to };
    }
  }
}

const round = (x: number | undefined | null) => (x === undefined || x === null ? null : Math.round(x * 10) / 10);

/** The scenario's time intervals measured on a run (also used to complete debriefs stored before 0.3). */
export function milestonesOf(scenario: Scenario, done: Record<string, number>): DebriefMilestone[] {
  return scenario.milestones.map((m) => {
    const start = m.from ? firstOf(done, m.from) : 0;
    const stop = firstOf(done, m.to);
    const minutes = start !== undefined && stop !== undefined && stop >= start ? round(stop - start) : null;
    return {
      id: m.id,
      label: m.label,
      hint: m.hint,
      missing: m.missing,
      minutes,
      at: stop !== undefined ? round(stop) : null,
      fromAction: !!m.from,
      target: m.target ?? null,
      met: m.target === undefined ? null : minutes !== null && minutes <= m.target,
    };
  });
}

/** How the debrief opens: by the action or event that ended the case, then by the end reason. */
export function outcomeOf(scenario: Scenario, d: Pick<Debrief, 'endedBy' | 'outcome'>): Outcome | null {
  return (d.endedBy ? scenario.outcomes[d.endedBy] : undefined) ?? scenario.outcomes[d.outcome] ?? null;
}

/**
 * Rubric-based debrief: every item says what was expected, whether and when
 * it happened, why it matters and where it comes from. It is feedback on a
 * simulation, not a grade.
 */
export function debrief(scenario: Scenario, state: SimState): Debrief {
  const items: DebriefItem[] = scenario.rubric.map((r) => {
    const ev = evaluate(r.criterion, state.done);
    return {
      id: r.id,
      label: r.label,
      category: r.category,
      status: ev.status,
      minute: ev.minute === undefined ? undefined : Math.round(ev.minute * 10) / 10,
      feedback: ev.status === 'missed' ? r.missed : r.met,
      topicIds: r.topicIds,
      sources: r.sources,
    };
  });
  const by = (cat: RubricItem['category']) => items.filter((i) => i.category === cat && i.status !== 'na');
  const counts = {
    criticalMet: by('critical').filter((i) => i.status === 'met').length,
    critical: by('critical').length,
    importantMet: by('important').filter((i) => i.status === 'met').length,
    important: by('important').length,
    errors: by('avoid').filter((i) => i.status === 'missed').length,
  };
  const learningEvents = items
    .filter((i) => i.status !== 'na')
    .flatMap((i) =>
      i.topicIds.map((topicId) => ({
        topicId,
        outcome: i.status === 'met' ? ('correct' as const) : ('incorrect' as const),
        weight: i.category === 'critical' ? 1.5 : 1,
        ref: `${scenario.id}:${i.id}`,
      })),
    );
  const right = state.diagnosis === scenario.correctDiagnosis;
  const outcome = state.endReason ?? 'running';
  const summary =
    `${counts.criticalMet} azioni critiche su ${counts.critical}, ${counts.importantMet} azioni importanti su ${counts.important}` +
    (counts.errors
      ? `, ${counts.errors} ${counts.errors === 1 ? 'scelta da evitare' : 'scelte da evitare'}`
      : ', nessuna scelta da evitare') +
    '. È un riscontro sulla simulazione, non un voto.';
  return {
    outcome,
    endedBy: state.endedBy ?? null,
    minutes: Math.round(state.minute * 10) / 10,
    milestones: milestonesOf(scenario, state.done),
    items,
    counts,
    missedFacts: scenario.facts
      .filter((f) => f.important && state.done[`ask:${f.id}`] === undefined)
      .map((f) => ({ id: f.id, label: f.label })),
    missedExam: scenario.exam
      .filter((e) => e.important && state.done[`examine:${e.id}`] === undefined)
      .map((e) => ({ id: e.id, label: e.label })),
    diagnosis: { chosen: state.diagnosis, correct: scenario.correctDiagnosis, right },
    investigations: scenario.investigations.map((i) => ({
      id: i.id,
      label: i.label,
      interpretation: i.interpretation,
      ordered: state.done[`order:${i.id}`] !== undefined,
    })),
    learningEvents,
    summary,
  };
}
