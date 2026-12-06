import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SCENARIO_BY_ID } from '@medstudy/sim';
import { requireStudent } from '@/server/session';
import { SCENARIO_SLUGS } from '@/server/catalog';
import { getSim, openSim, publicScenario } from '@/server/sim';
import { reviewMark } from '@/server/review';
import { HospitalCase, type CaseSession } from './HospitalCase';

const scenarioOf = (slug: string) => {
  const id = SCENARIO_SLUGS[slug];
  return id ? SCENARIO_BY_ID.get(id) : undefined;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const sc = scenarioOf((await params).slug);
  return { title: sc ? `${sc.title} · Ospedale virtuale` : 'Ospedale virtuale' };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ session?: string }>;
}) {
  const user = await requireStudent();
  const { slug } = await params;
  const sc = scenarioOf(slug);
  if (!sc) notFound();
  const sp = await searchParams;
  let initial: CaseSession | null = null;
  if (sp.session && UUID.test(sp.session)) {
    const r = await getSim(user.id, sp.session);
    if (r && r.scenario.id === sc.id) initial = { id: r.sessionId, state: r.state, debrief: r.debrief, extras: r.extras };
  }
  const [resumeId, review] = await Promise.all([initial ? null : openSim(user.id, sc.id), reviewMark('scenario', sc.id)]);
  return <HospitalCase scenario={publicScenario(sc)} review={review} slug={slug} initial={initial} resumeId={resumeId} />;
}
