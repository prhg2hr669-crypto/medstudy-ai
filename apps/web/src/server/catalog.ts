import { ANATOMY_STRUCTURES, GRAPH, ORAL_RUBRICS, TOPICS, TOPIC_BY_ID, subtreeOf } from '@medstudy/content';
import { EXPERIMENTS } from '@medstudy/physio';
import { SCENARIOS } from '@medstudy/sim';
import { ECG_PATTERNS } from '@medstudy/sim/ecg-lab';
import { ECHO_TOPIC, ECHO_VIEWS } from '@/lib/echo/views';

/** Areas of the knowledge graph used by pickers (quiz, flashcards, documents). */
export function topicAreas(): { id: string; title: string; topicIds: string[] }[] {
  const roots = TOPICS.filter((t) => t.parentId === 'cv');
  return roots.map((r) => ({ id: r.id, title: r.titleIt, topicIds: subtreeOf(GRAPH, r.id) }));
}

export function topicOptions(): { id: string; title: string; area: string }[] {
  const areaOf = (id: string): string => {
    let t = TOPIC_BY_ID.get(id);
    while (t?.parentId && t.parentId !== 'cv') t = TOPIC_BY_ID.get(t.parentId);
    return t?.titleIt ?? '';
  };
  return TOPICS.filter((t) => t.id !== 'cv').map((t) => ({ id: t.id, title: t.titleIt, area: areaOf(t.id) }));
}

/* ───────────── Links from a topic to the environments that teach it ───────────── */

/** Friendly URL slugs of the clinical cases. */
export const SCENARIO_SLUGS: Record<string, string> = {
  stemi: 'ed.chest_pain.stemi_anterior',
  'edema-polmonare': 'ed.dyspnoea.acute_pulmonary_oedema',
  'fibrillazione-atriale': 'ed.palpitations.af_rapid',
};
export const slugOfScenario = (id: string) => Object.entries(SCENARIO_SLUGS).find(([, v]) => v === id)?.[0] ?? null;

export interface TopicLink {
  href: string;
  label: string;
  environment: 'anatomy' | 'heartlab' | 'biolab' | 'hospital' | 'oral' | 'quiz';
}

/** Topics whose teaching lives in HeartLab (cycle, pressures, loops, ECG). */
const HEARTLAB_TOPICS =
  /^cv\.physio\.(cardiac_cycle|pv_loop|wiggers|frank_starling|preload|afterload|contractility|cardiac_output|stroke_volume|heart_sounds|windkessel)|^cv\.ep\.|^cv\.heart\.(left_ventricle|mitral_valve|aortic_valve)$/;

export function topicLinks(topicId: string): TopicLink[] {
  const links: TopicLink[] = [];
  for (const s of ANATOMY_STRUCTURES.filter((x) => x.topicId === topicId))
    links.push({ href: `/anatomia?structure=${s.id}`, label: `${s.names.it} in Anatomia 3D`, environment: 'anatomy' });
  const patterns = ECG_PATTERNS.filter((p) => p.topicId === topicId);
  // A rhythm disorder is taught by its tracings in the ECG lab; the cycle model only beats in sinus rhythm.
  if (HEARTLAB_TOPICS.test(topicId) && (!patterns.length || topicId === 'cv.ep.normal_ecg'))
    links.push({ href: `/heartlab?topic=${topicId}`, label: 'Guardalo accadere in HeartLab', environment: 'heartlab' });
  for (const p of patterns)
    links.push({
      href: `/heartlab/ecg?pattern=${p.id}`,
      label: `Laboratorio ECG: ${p.title}`,
      environment: 'heartlab',
    });
  if (topicId === ECHO_TOPIC) {
    links.push({ href: '/heartlab/eco', label: 'Piani ecocardiografici in HeartLab', environment: 'heartlab' });
    links.push({
      href: '/heartlab/eco?mode=riconosci',
      label: 'Riconosci la vista ecocardiografica',
      environment: 'heartlab',
    });
  }
  // A chamber or a valve: the first standard view that shows it.
  for (const s of ANATOMY_STRUCTURES.filter((x) => x.topicId === topicId)) {
    const v = ECHO_VIEWS.find((x) => x.structures.includes(s.id));
    if (v)
      links.push({
        href: `/heartlab/eco?vista=${v.id}`,
        label: `${s.names.it} in ecocardiografia: ${v.title}`,
        environment: 'heartlab',
      });
  }
  for (const e of EXPERIMENTS.filter((x) => x.topicId === topicId))
    links.push({ href: `/biolab?experiment=${e.id}`, label: `Esperimento: ${e.title}`, environment: 'biolab' });
  for (const sc of SCENARIOS) {
    const slug = slugOfScenario(sc.id);
    if (slug && JSON.stringify(sc).includes(`"${topicId}"`))
      links.push({ href: `/ospedale/${slug}`, label: `Caso clinico: ${sc.title}`, environment: 'hospital' });
  }
  for (const r of ORAL_RUBRICS.filter((x) => x.topicId === topicId || x.questions.some((q) => q.topicId === topicId)))
    links.push({ href: `/orale?rubric=${r.id}`, label: `Interrogazione: ${r.title}`, environment: 'oral' });
  return links;
}
