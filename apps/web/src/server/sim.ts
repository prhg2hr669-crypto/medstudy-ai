import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { TOPIC_BY_ID } from '@medstudy/content';
import {
  SCENARIOS,
  SCENARIO_BY_ID,
  act,
  debrief,
  milestonesOf,
  outcomeOf,
  startSession,
  type Debrief,
  type Scenario,
  type SimState,
} from '@medstudy/sim';
import { slugOfScenario } from './catalog';
import { getDb, schema as s } from './db';
import { recordEvents } from './learning';

export const SimActionInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ask'), text: z.string().min(1).max(300) }),
  z.object({ type: z.literal('examine'), itemId: z.string().max(80) }),
  z.object({ type: z.literal('order'), investigationId: z.string().max(80) }),
  z.object({ type: z.literal('treat'), treatmentId: z.string().max(80) }),
  z.object({ type: z.literal('diagnose'), diagnosisId: z.string().max(80) }),
  z.object({ type: z.literal('differential'), diagnosisIds: z.array(z.string().max(80)).min(1).max(6) }),
  z.object({ type: z.literal('wait'), minutes: z.number().min(1).max(30) }),
  z.object({ type: z.literal('end') }),
]);

/** The scenario as the student may see it: choices, never answers or the rubric. */
export function publicScenario(sc: Scenario) {
  return {
    id: sc.id,
    version: sc.version,
    title: sc.title,
    subtitle: sc.subtitle,
    setting: sc.setting,
    disclaimer: sc.disclaimer,
    status: sc.status,
    patient: sc.patient,
    minutesPerQuestion: sc.minutesPerQuestion,
    timeLimit: sc.timeLimit,
    exam: sc.exam.map((e) => ({ id: e.id, label: e.label, minutes: e.minutes })),
    investigations: sc.investigations.map((i) => ({ id: i.id, label: i.label, kind: i.kind, minutes: i.minutes, resultAfter: i.resultAfter })),
    treatments: sc.treatments.map((t) => ({ id: t.id, label: t.label, detail: t.detail, minutes: t.minutes, ends: t.ends })),
    diagnoses: sc.diagnoses.map((d) => ({ id: d.id, label: d.label })),
    sources: sc.sources,
  };
}
export type PublicScenario = ReturnType<typeof publicScenario>;

/** Session state plus the results the student has already received. */
export function publicState(sc: Scenario, st: SimState) {
  return {
    minute: st.minute,
    vitals: st.vitals,
    rhythm: st.rhythm,
    status: st.status,
    endReason: st.endReason,
    diagnosis: st.diagnosis,
    differential: st.differential,
    log: st.log,
    pending: st.pending.map((p) => ({ id: p.investigationId, readyAt: p.readyAt })),
    done: Object.keys(st.done),
    results: Object.entries(st.results).map(([id, at]) => {
      const inv = sc.investigations.find((i) => i.id === id)!;
      const rec = st.resultVitals?.[id] ?? { hr: st.vitals.hr, rhythm: st.rhythm };
      return {
        id,
        label: inv.label,
        kind: inv.kind,
        at,
        result: inv.result,
        values: inv.values,
        ecgProfile: inv.ecgProfile ?? null,
        hr: rec.hr,
        rhythm: rec.rhythm,
      };
    }),
    history: sc.facts.filter((f) => st.done[`ask:${f.id}`] !== undefined).map((f) => ({ id: f.id, label: f.label, answer: f.answer })),
    findings: sc.exam.filter((e) => st.done[`examine:${e.id}`] !== undefined).map((e) => ({ id: e.id, label: e.label, finding: e.finding })),
  };
}
export type PublicSimState = ReturnType<typeof publicState>;

export function listScenarios() {
  return SCENARIOS.map((sc) => ({
    id: sc.id,
    slug: slugOfScenario(sc.id),
    title: sc.title,
    subtitle: sc.subtitle,
    setting: sc.setting,
    status: sc.status,
    timeLimit: sc.timeLimit,
    topicIds: sc.topicIds,
  }));
}

/**
 * What the debrief reveals beyond the rubric: where to go next and the titles
 * of the topics it links to. Sent only once the case is over, because both
 * name the diagnosis.
 */
export function debriefExtras(sc: Scenario, d: Debrief) {
  const ids = new Set([...d.items.flatMap((i) => i.topicIds), ...sc.next.map((n) => n.topicId), ...(sc.physiology?.topicIds ?? [])]);
  return {
    /** How the debrief opens for this case and this ending (null: the generic text for the end reason). */
    outcome: outcomeOf(sc, d),
    next: sc.next,
    topics: Object.fromEntries([...ids].map((id) => [id, TOPIC_BY_ID.get(id)?.titleIt ?? id])),
    /** The case's tracings, so the debrief can show them next to their report even if never ordered. */
    ecgs: sc.investigations
      .filter((i) => i.kind === 'ecg' && i.ecgProfile)
      .map((i) => ({ id: i.id, label: i.label, profile: i.ecgProfile!, hr: sc.initial.vitals.hr, rhythm: sc.initial.rhythm })),
    /** "Why the treatment works": two states of the cardiovascular model, computed and drawn in the browser. */
    physiology: sc.physiology ?? null,
  };
}

/** Debriefs stored before version 0.3 of the engine lack milestones and the action that ended the case. */
function completeDebrief(sc: Scenario, d: Debrief, state: SimState): Debrief {
  const stored = d as Partial<Debrief>;
  return {
    ...d,
    endedBy: stored.endedBy ?? state.endedBy ?? null,
    milestones: stored.milestones ?? milestonesOf(sc, state.done),
  };
}
export type DebriefExtras = ReturnType<typeof debriefExtras>;

export async function startSim(userId: string, scenarioId: string) {
  const sc = SCENARIO_BY_ID.get(scenarioId);
  if (!sc) return null;
  const state = startSession(sc);
  const db = await getDb();
  const [row] = await db
    .insert(s.simSessions)
    .values({ userId, scenarioId: sc.id, scenarioVersion: sc.version, state })
    .returning({ id: s.simSessions.id });
  return { sessionId: row!.id, scenario: publicScenario(sc), state: publicState(sc, state) };
}

async function load(userId: string, sessionId: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(s.simSessions)
    .where(and(eq(s.simSessions.id, sessionId), eq(s.simSessions.userId, userId)));
  return row ?? null;
}

export async function getSim(userId: string, sessionId: string) {
  const row = await load(userId, sessionId);
  if (!row) return null;
  const sc = SCENARIO_BY_ID.get(row.scenarioId);
  if (!sc) return null;
  const d = row.debrief ? completeDebrief(sc, row.debrief as Debrief, row.state as SimState) : null;
  return {
    sessionId: row.id,
    scenario: publicScenario(sc),
    state: publicState(sc, row.state as SimState),
    debrief: d,
    extras: d ? debriefExtras(sc, d) : null,
  };
}

/** The student's unfinished session of a scenario, if any (to resume it). */
export async function openSim(userId: string, scenarioId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ id: s.simSessions.id })
    .from(s.simSessions)
    .where(and(eq(s.simSessions.userId, userId), eq(s.simSessions.scenarioId, scenarioId), isNull(s.simSessions.finishedAt)))
    .orderBy(desc(s.simSessions.startedAt))
    .limit(1);
  return row?.id ?? null;
}

async function finalize(userId: string, sessionId: string, sc: Scenario, state: SimState): Promise<Debrief> {
  const d = debrief(sc, state);
  const db = await getDb();
  await db.update(s.simSessions).set({ state, debrief: d, finishedAt: new Date() }).where(eq(s.simSessions.id, sessionId));
  await recordEvents(
    userId,
    d.learningEvents.map((e) => ({ topicId: e.topicId, kind: 'sim_action', outcome: e.outcome, weight: e.weight, environment: 'hospital', payload: { ref: e.ref } })),
  );
  return d;
}

export async function actSim(userId: string, sessionId: string, action: z.infer<typeof SimActionInput>) {
  const row = await load(userId, sessionId);
  if (!row || row.finishedAt) return null;
  const sc = SCENARIO_BY_ID.get(row.scenarioId);
  if (!sc) return null;
  const { state, events } = act(sc, row.state as SimState, action);
  const db = await getDb();
  await db.insert(s.simActions).values({ sessionId, simMinute: (row.state as SimState).minute, action });
  let d: Debrief | null = null;
  if (state.status === 'ended') d = await finalize(userId, sessionId, sc, state);
  else await db.update(s.simSessions).set({ state }).where(eq(s.simSessions.id, sessionId));
  return { state: publicState(sc, state), events, debrief: d, extras: d ? debriefExtras(sc, d) : null };
}

export async function recentSims(userId: string, limit = 10) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.simSessions)
    .where(eq(s.simSessions.userId, userId))
    .orderBy(desc(s.simSessions.startedAt))
    .limit(limit);
  return rows.map((r) => {
    const d = r.debrief as Debrief | null;
    return {
      id: r.id,
      scenarioId: r.scenarioId,
      slug: slugOfScenario(r.scenarioId),
      title: SCENARIO_BY_ID.get(r.scenarioId)?.title ?? r.scenarioId,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
      summary: d?.summary ?? null,
    };
  });
}
