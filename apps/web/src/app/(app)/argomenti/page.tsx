import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, Orbit } from 'lucide-react';
import { GRAPH, TOPIC_BY_ID } from '@medstudy/content';
import { requireStudent } from '@/server/session';
import { assessmentsFor } from '@/server/learning';
import { topicAreas } from '@/server/catalog';
import { reviewMarks } from '@/server/review';
import { LinkButton, PageHeader, Panel, ReviewSummary, StateChip, cx } from '@/components/ui';
import { STATE_ORDER, StateBar, StateLegend } from '@/components/viz/ProgressCharts';

export const metadata: Metadata = { title: 'Argomenti' };

/** Depth-first order of an area's subtree, with depth for indentation. */
function ordered(rootId: string): { id: string; depth: number }[] {
  const out: { id: string; depth: number }[] = [];
  const walk = (id: string, depth: number) => {
    out.push({ id, depth });
    for (const c of GRAPH.children.get(id) ?? []) walk(c, depth + 1);
  };
  walk(rootId, 0);
  return out;
}

export default async function TopicsPage() {
  const user = await requireStudent();
  const [assessments, marks] = await Promise.all([assessmentsFor(user.id), reviewMarks('topic')]);
  const stateOf = (id: string) => assessments.get(id)?.state ?? 'not_studied';
  const areas = topicAreas();
  const all = areas.flatMap((a) => a.topicIds);
  const counts = Object.fromEntries(STATE_ORDER.map((k) => [k, all.filter((id) => stateOf(id) === k).length])) as Record<string, number>;

  return (
    <>
      <PageHeader
        eyebrow="Argomenti"
        title="Il programma, collegato."
        description="Ogni argomento ha la sua scheda con fonti, i prerequisiti da conoscere prima e gli ambienti dove esercitarlo. Per ora copriamo l’area cardiovascolare, dalla cellula al caso clinico."
        actions={
          <LinkButton href="/universo">
            <Orbit className="size-4" aria-hidden /> Esplora l’universo 3D
          </LinkButton>
        }
      />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <StateLegend counts={counts} />
        <ReviewSummary marks={marks} many="argomenti" reviewed="rivisti" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {areas.map((a) => {
          const rows = ordered(a.id);
          const areaCounts = Object.fromEntries(STATE_ORDER.map((k) => [k, a.topicIds.filter((id) => stateOf(id) === k).length])) as Record<string, number>;
          return (
            <Panel key={a.id} title={a.title} eyebrow={`${a.topicIds.length} argomenti`}>
              <StateBar counts={areaCounts} label={a.title} />
              <ul className="mt-4 flex flex-col">
                {rows.map(({ id, depth }) => {
                  const t = TOPIC_BY_ID.get(id)!;
                  return (
                    <li key={id}>
                      <Link
                        href={`/argomenti/${id}`}
                        className="group flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-2 py-1.5 hover:bg-white/[0.03]"
                        style={{ paddingLeft: `${0.5 + depth * 1}rem` }}
                      >
                        <span className={cx('flex min-w-0 items-center gap-1.5 text-sm group-hover:text-ice', depth === 0 ? 'font-medium text-pearl' : 'text-pearl-2')}>
                          <span className="truncate">{t.titleIt}</span>
                          {marks[id]?.state === 'approved' ? (
                            <BadgeCheck className="size-3.5 shrink-0 text-ok" aria-label={`Rivisto da ${marks[id]?.reviewerName ?? 'un medico'}`} />
                          ) : null}
                        </span>
                        <StateChip state={stateOf(id)} className="shrink-0" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
