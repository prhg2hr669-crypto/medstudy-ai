import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Clock, HeartPulse, MessageSquareText, Activity, ListChecks } from 'lucide-react';
import { SCENARIO_BY_ID } from '@medstudy/sim';
import { ecgTrace } from '@medstudy/sim/ecg12';
import { requireStudent } from '@/server/session';
import { listScenarios, openSim, recentSims } from '@/server/sim';
import { reviewMarks } from '@/server/review';
import { formatDateTime } from '@/lib/format';
import { Badge, EducationalOnly, EmptyState, LinkButton, PageHeader, Panel, ReviewBadge } from '@/components/ui';

export const metadata: Metadata = { title: 'Ospedale virtuale' };

/** A monitor strip drawn on the server from the synthetic lead II at the patient's arrival heart rate. */
function Strip({ hr }: { hr: number }) {
  const fs = 125;
  const seconds = 4;
  const trace = ecgTrace('II', { hr, seconds, sampleRate: fs, startAt: 0.4 });
  const w = 400;
  const h = 70;
  let d = '';
  trace.forEach((v, i) => {
    d += `${i ? 'L' : 'M'}${((i / (seconds * fs)) * w).toFixed(1)},${(h * 0.62 - v * 30).toFixed(1)}`;
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full" aria-hidden preserveAspectRatio="none">
      <path d={d} fill="none" stroke="#4fe3a1" strokeWidth="1.6" vectorEffect="non-scaling-stroke" className="trace-draw" />
    </svg>
  );
}

const HOW = [
  { Icon: Clock, title: 'Il tempo è clinico', text: 'Domande, manovre, esami e terapie fanno avanzare l’orologio del caso.' },
  { Icon: MessageSquareText, title: 'Parli con il paziente', text: 'Scrivi o detta le domande: risponde solo con i dati della sua scheda.' },
  { Icon: Activity, title: 'Monitor ed ECG', text: 'Parametri che cambiano con le tue scelte e un ECG a 12 derivazioni da leggere.' },
  { Icon: ListChecks, title: 'Debriefing', text: 'Ogni scelta confrontata con le raccomandazioni citate, con i tempi e cosa ripassare.' },
];

export default async function HospitalPage() {
  const user = await requireStudent();
  const scenarios = listScenarios();
  const [recent, marks] = await Promise.all([recentSims(user.id, 8), reviewMarks('scenario')]);
  const open = new Map(await Promise.all(scenarios.map(async (s) => [s.id, await openSim(user.id, s.id)] as const)));

  return (
    <>
      <PageHeader
        eyebrow="Ospedale virtuale"
        title="Il pronto soccorso è aperto."
        description="Casi clinici simulati in cui il tempo conta: raccogli l’anamnesi parlando con il paziente, visitalo, leggi il monitor e l’ECG, decidi la terapia. Alla fine il debriefing ti mostra cosa hai fatto, quando, e perché conta."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {scenarios.map((s, i) => {
            const sc = SCENARIO_BY_ID.get(s.id)!;
            const resume = open.get(s.id);
            const v = sc.initial.vitals;
            return (
              <article key={s.id} className="panel glow-field relative overflow-hidden animate-rise">
                <div className="grid grid-cols-1 gap-0 md:grid-cols-[minmax(0,1fr)_16rem]">
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="eyebrow">Pronto soccorso · caso {i + 1}</span>
                      <ReviewBadge mark={marks[s.id]} />
                    </div>
                    <h2 className="mt-2 font-serif text-3xl leading-tight text-pearl">{s.title}</h2>
                    <p className="mt-1 text-pearl-2">{s.subtitle}</p>
                    <p className="mt-3 text-sm leading-relaxed text-pearl-3">{s.setting}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-pearl-3">
                      <Badge>
                        <Clock className="size-3" aria-hidden /> {s.timeLimit} minuti di gioco
                      </Badge>
                      <Badge>{sc.patient.sex === 'F' ? 'Paziente simulata' : 'Paziente simulato'}</Badge>
                      <Badge>ECG sintetico didattico</Badge>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      {s.slug ? (
                        <LinkButton href={`/ospedale/${s.slug}`} variant="primary">
                          Entra in sala <ArrowRight className="size-4" aria-hidden />
                        </LinkButton>
                      ) : null}
                      {resume && s.slug ? (
                        <Link href={`/ospedale/${s.slug}?session=${resume}`} className="text-sm text-ice hover:underline">
                          Riprendi il caso in corso
                        </Link>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-col justify-between gap-3 border-t border-hairline bg-[#03070c] p-4 md:border-t-0 md:border-l">
                    <div className="flex items-center justify-between text-[10px] tracking-wider text-pearl-3 uppercase">
                      <span className="inline-flex items-center gap-1">
                        <HeartPulse className="size-3 text-critical" aria-hidden /> All’arrivo
                      </span>
                      <span>Triage</span>
                    </div>
                    <Strip hr={v.hr} />
                    <dl className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <dt className="text-[10px] text-[#4fe3a1] uppercase">FC</dt>
                        <dd className="tabular text-lg text-[#4fe3a1]">{v.hr}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-[#ff8a7a] uppercase">PA</dt>
                        <dd className="tabular text-lg text-[#ff8a7a]">
                          {v.sbp}/{v.dbp}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-[#58d5e8] uppercase">SpO₂</dt>
                        <dd className="tabular text-lg text-[#58d5e8]">{v.spo2}%</dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </article>
            );
          })}
          <p className="text-sm text-pearl-3">
            Ogni caso viene pubblicato in bozza e passa alla revisione di un medico prima di perdere l’etichetta. Altri casi arriveranno dopo la
            revisione.
          </p>
        </div>

        <aside className="flex flex-col gap-4">
          <Panel title="Come funziona">
            <ul className="flex flex-col gap-3">
              {HOW.map(({ Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ice/10 text-ice" aria-hidden>
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <div className="text-sm font-medium text-pearl">{title}</div>
                    <p className="text-sm leading-relaxed text-pearl-3">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Le tue sessioni">
            {recent.length ? (
              <ul className="flex flex-col divide-y divide-hairline">
                {recent.map((r) => (
                  <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link href={r.slug ? `/ospedale/${r.slug}?session=${r.id}` : '/ospedale'} className="group flex flex-col gap-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm text-pearl group-hover:text-ice">{r.title}</span>
                        {r.finishedAt ? <Badge>Concluso</Badge> : <Badge tone="ice">In corso</Badge>}
                      </span>
                      <span className="text-xs text-pearl-3">{formatDateTime(r.startedAt)}</span>
                      {r.summary ? <span className="line-clamp-2 text-xs leading-relaxed text-pearl-2">{r.summary}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nessun caso ancora">Il primo paziente ti aspetta in sala visita.</EmptyState>
            )}
          </Panel>
        </aside>
      </div>
      <EducationalOnly className="mt-8" />
    </>
  );
}
