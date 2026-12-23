'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Activity, ArrowRight, Check, Clock, Minus, RotateCcw, TriangleAlert, X } from 'lucide-react';
import type { Debrief, DebriefItem } from '@medstudy/sim';
import type { DebriefExtras, PublicScenario, PublicSimState } from '@/server/sim';
import { ProfessorChat } from '@/components/professor/ProfessorChat';
import { SourceList } from '@/components/SourceList';
import { Badge, Button, LinkButton, Panel, cx } from '@/components/ui';
import { CasePhysiology } from './CasePhysiology';
import { CaseTimeline, fmtMin, type TimelineTarget } from './CaseTimeline';
import { EcgDialog } from './EcgDialog';

/** Used when the case authors no opening for this ending (see Scenario.outcomes). */
const OUTCOME: Record<Debrief['outcome'], { title: string; text: string }> = {
  transferred: { title: 'Il caso si è chiuso con un trasferimento.', text: 'Hai affidato il paziente a chi proseguirà le cure.' },
  deteriorated: { title: 'Le condizioni sono peggiorate.', text: 'Il caso si è chiuso per un peggioramento clinico.' },
  timeout: { title: 'Il tempo del caso è finito.', text: 'Il caso si è chiuso allo scadere del tempo disponibile.' },
  stopped: { title: 'Hai interrotto il caso.', text: 'Il debriefing valuta quello che hai fatto fino all’interruzione.' },
  running: { title: 'Il caso è ancora in corso.', text: '' },
};

/** Explicit class lists (Tailwind needs whole class names in the source): counts plus up to four time tiles. */
const TILE_GRID: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5',
  6: 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6',
};

const CATEGORY: Record<DebriefItem['category'], { title: string; hint: string }> = {
  critical: { title: 'Azioni critiche', hint: 'Quelle che cambiano la prognosi del paziente.' },
  important: { title: 'Azioni importanti', hint: 'Buona pratica che completa la gestione.' },
  avoid: { title: 'Scelte da evitare', hint: 'Azioni non indicate in questo paziente.' },
};

function status(item: DebriefItem): { label: string; tone: 'ok' | 'critical' | 'neutral'; Icon: typeof Check } {
  if (item.status === 'na') return { label: 'Non applicabile', tone: 'neutral', Icon: Minus };
  if (item.category === 'avoid')
    return item.status === 'met' ? { label: 'Evitata', tone: 'ok', Icon: Check } : { label: 'Fatta, da evitare', tone: 'critical', Icon: X };
  return item.status === 'met' ? { label: 'Fatto', tone: 'ok', Icon: Check } : { label: 'Mancato', tone: 'critical', Icon: X };
}

function Tile({ label, value, hint, ok, className }: { label: string; value: string; hint: string; ok: boolean | null; className?: string }) {
  return (
    <div className={cx('card px-4 py-3', className)}>
      <div className="eyebrow">{label}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="tabular text-2xl font-medium whitespace-nowrap text-pearl">{value}</span>
        {ok === null ? null : ok ? (
          <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-ok">
            <Check className="size-3.5" aria-hidden /> nei tempi
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-critical">
            <TriangleAlert className="size-3.5" aria-hidden /> da migliorare
          </span>
        )}
      </div>
      <div className="mt-0.5 text-xs text-pearl-3">{hint}</div>
    </div>
  );
}

export function CaseDebrief({
  scenario,
  state,
  debrief,
  extras,
  onRestart,
  restarting,
}: {
  scenario: PublicScenario;
  state: PublicSimState;
  debrief: Debrief;
  extras: DebriefExtras;
  onRestart: () => void;
  restarting?: boolean;
}) {
  const [ecgOpen, setEcgOpen] = useState<string | null>(null);
  const o = extras.outcome ?? OUTCOME[debrief.outcome];
  const milestones = debrief.milestones ?? [];
  const tiles = 2 + milestones.length;
  // Targets drawn on the timeline: from arrival, or from the action that starts the interval when it happened.
  const targets: TimelineTarget[] = milestones.flatMap((m) => {
    if (m.target === null) return [];
    const start = m.fromAction ? (m.at !== null && m.minutes !== null ? m.at - m.minutes : null) : 0;
    return start === null ? [] : [{ minute: start + m.target, label: `${m.label}: obiettivo ${fmtMin(m.target)} min` }];
  });
  const dxLabel = (id: string | null) => (id ? (scenario.diagnoses.find((d) => d.id === id)?.label ?? id) : 'nessuna');
  const missed = debrief.items.filter((i) => i.status === 'missed');
  const focusTopic = missed[0]?.topicIds[0] ?? debrief.items[0]?.topicIds[0];
  const ecg = extras.ecgs.find((e) => e.id === ecgOpen);
  const acquired = ecg ? state.results.find((r) => r.id === ecg.id) : undefined;
  const interpretation = (id: string) => debrief.investigations.find((i) => i.id === id)?.interpretation;

  return (
    <div className="flex flex-col gap-6">
      <section className="panel glow-field relative overflow-hidden p-5 sm:p-7 animate-rise">
        <div className="eyebrow">Debriefing · {scenario.title}</div>
        <h2 className="mt-2 font-serif text-3xl leading-tight text-pearl sm:text-4xl">{o.title}</h2>
        <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-pearl-2">
          {o.text} {debrief.summary}
        </p>
        <div className={cx('mt-5 grid gap-3', TILE_GRID[tiles] ?? TILE_GRID[6])}>
          <Tile
            label="Azioni critiche"
            value={`${debrief.counts.criticalMet} su ${debrief.counts.critical}`}
            hint="Cambiano la prognosi"
            ok={debrief.counts.criticalMet === debrief.counts.critical}
          />
          <Tile
            label="Azioni importanti"
            value={`${debrief.counts.importantMet} su ${debrief.counts.important}`}
            hint="Completano la gestione"
            ok={null}
          />
          {milestones.map((m, i) => (
            <Tile
              key={m.id}
              label={m.label}
              value={m.minutes === null ? m.missing : `${fmtMin(m.minutes)} min`}
              hint={m.fromAction && m.at !== null ? `${m.hint} · dall’inizio del caso: ${fmtMin(m.at)} min` : m.hint}
              ok={m.met}
              // An odd last tile spans the two columns of the phone layout.
              className={tiles % 2 === 1 && i === milestones.length - 1 ? 'col-span-2 sm:col-span-1' : undefined}
            />
          ))}
        </div>
        <p className="mt-4 text-xs text-pearl-3">È un riscontro sulla simulazione per imparare, non un voto e non una valutazione clinica.</p>
      </section>

      <Panel title="Il caso sulla linea del tempo" eyebrow={`${fmtMin(debrief.minutes)} minuti di gioco`}>
        <CaseTimeline log={state.log} minutes={debrief.minutes} targets={targets} />
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {(['critical', 'important', 'avoid'] as const).map((cat) => {
            const items = debrief.items.filter((i) => i.category === cat);
            if (!items.length) return null;
            return (
              <Panel key={cat} title={CATEGORY[cat].title} eyebrow={CATEGORY[cat].hint}>
                <ul className="flex flex-col divide-y divide-hairline">
                  {items.map((item) => {
                    const st = status(item);
                    return (
                      <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                        <span
                          className={cx(
                            'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
                            st.tone === 'ok' && 'bg-ok/15 text-ok',
                            st.tone === 'critical' && 'bg-critical/15 text-critical',
                            st.tone === 'neutral' && 'bg-white/5 text-pearl-3',
                          )}
                          aria-hidden
                        >
                          <st.Icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                            <span className="font-medium text-pearl">{item.label}</span>
                            <Badge tone={st.tone === 'neutral' ? 'neutral' : st.tone}>{st.label}</Badge>
                            {item.minute !== undefined ? <span className="tabular text-xs text-pearl-3">min {fmtMin(item.minute)}</span> : null}
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-pearl-2">{item.feedback}</p>
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                            {item.topicIds.map((id) => (
                              <Link key={id} href={`/argomenti/${id}`} className="inline-flex items-center gap-1 text-ice hover:underline">
                                {extras.topics[id] ?? id} <ArrowRight className="size-3" aria-hidden />
                              </Link>
                            ))}
                          </div>
                          <SourceList sources={item.sources} className="mt-1.5" />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            );
          })}
        </div>

        <aside className="flex flex-col gap-6">
          <Panel title="Diagnosi">
            <dl className="flex flex-col gap-3 text-sm">
              <div>
                <dt className="eyebrow mb-0.5">La tua diagnosi di lavoro</dt>
                <dd className="flex items-center gap-2 text-pearl">
                  {debrief.diagnosis.right ? <Check className="size-4 text-ok" aria-hidden /> : <X className="size-4 text-critical" aria-hidden />}
                  {dxLabel(debrief.diagnosis.chosen)}
                  <span className="sr-only">{debrief.diagnosis.right ? '(corretta)' : '(non corretta)'}</span>
                </dd>
              </div>
              <div>
                <dt className="eyebrow mb-0.5">Diagnosi del caso</dt>
                <dd className="text-pearl">{dxLabel(debrief.diagnosis.correct)}</dd>
              </div>
              {state.differential.length ? (
                <div>
                  <dt className="eyebrow mb-0.5">Il tuo differenziale</dt>
                  <dd className="text-pearl-2">{state.differential.map((id) => dxLabel(id)).join(' · ')}</dd>
                </div>
              ) : null}
            </dl>
          </Panel>

          {debrief.missedFacts.length || debrief.missedExam.length ? (
            <Panel title="Cosa non hai raccolto" eyebrow="Dati importanti del caso">
              {debrief.missedFacts.length ? (
                <>
                  <div className="eyebrow mb-1.5">Anamnesi</div>
                  <ul className="mb-3 flex flex-col gap-1 text-sm text-pearl-2">
                    {debrief.missedFacts.map((f) => (
                      <li key={f.id} className="flex gap-2">
                        <span className="mt-2 size-1 shrink-0 rounded-full bg-pearl-3" aria-hidden />
                        {f.label}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {debrief.missedExam.length ? (
                <>
                  <div className="eyebrow mb-1.5">Esame obiettivo</div>
                  <ul className="flex flex-col gap-1 text-sm text-pearl-2">
                    {debrief.missedExam.map((f) => (
                      <li key={f.id} className="flex gap-2">
                        <span className="mt-2 size-1 shrink-0 rounded-full bg-pearl-3" aria-hidden />
                        {f.label}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </Panel>
          ) : null}

          <Panel title="Dove andare adesso">
            <ul className="flex flex-col gap-2">
              {extras.next.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="card-raised flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-pearl hover:border-ice/40">
                    <span>{n.label}</span>
                    <ArrowRight className="size-4 shrink-0 text-ice" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>

      {extras.physiology ? <CasePhysiology physiology={extras.physiology} topics={extras.topics} /> : null}

      <Panel title="Gli esami e il loro referto" eyebrow="Referti revisionati del caso">
        <ul className="flex flex-col divide-y divide-hairline">
          {debrief.investigations.map((inv) => {
            const tracing = extras.ecgs.find((e) => e.id === inv.id);
            return (
              <li key={inv.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-4">
                <div className="flex shrink-0 items-start gap-2 sm:w-56">
                  {inv.ordered ? (
                    <Badge tone="ice">
                      <Check className="size-3" aria-hidden /> Richiesto
                    </Badge>
                  ) : (
                    <Badge>Non richiesto</Badge>
                  )}
                  <span className="text-sm font-medium text-pearl">{inv.label}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-relaxed text-pearl-2">{inv.interpretation}</p>
                  {tracing ? (
                    <Button size="sm" variant="secondary" className="mt-2" onClick={() => setEcgOpen(tracing.id)}>
                      <Activity className="size-4" aria-hidden /> Rivedi il tracciato con il referto
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel title="Discuti il caso con il Professore" eyebrow="Spiegazioni sul debriefing">
        <ProfessorChat
          environment="hospital"
          topicId={focusTopic}
          selection={{
            caso: scenario.title,
            esito: o.title,
            riepilogo: debrief.summary,
            mancati: missed.map((m) => m.label),
            diagnosiScelta: dxLabel(debrief.diagnosis.chosen),
            diagnosiDelCaso: dxLabel(debrief.diagnosis.correct),
          }}
          suggestions={[
            ...missed.slice(0, 2).map((m) => `Perché conta: ${m.label.charAt(0).toLowerCase()}${m.label.slice(1)}?`),
            `Ripassiamo: ${dxLabel(debrief.diagnosis.correct)}`,
          ].slice(0, 3)}
          compact
          className="h-[30rem]"
        />
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={onRestart} loading={restarting}>
          <RotateCcw className="size-4" aria-hidden /> Rifai il caso
        </Button>
        <LinkButton href="/ospedale" variant="secondary">
          Torna all’ospedale
        </LinkButton>
        <span className="inline-flex items-center gap-1.5 text-xs text-pearl-3">
          <Clock className="size-3.5" aria-hidden /> I risultati di questo caso aggiornano i tuoi progressi sugli argomenti collegati.
        </span>
      </div>

      {ecg ? (
        <EcgDialog
          open
          onClose={() => setEcgOpen(null)}
          title={ecg.label}
          subtitle={
            acquired
              ? `Il tracciato che hai acquisito al minuto ${fmtMin(acquired.at)} · FC ${Math.round(acquired.hr)}/min`
              : 'Il tracciato che avresti visto all’arrivo (non lo hai richiesto)'
          }
          profile={ecg.profile}
          hr={acquired?.hr ?? ecg.hr}
          rhythm={acquired?.rhythm ?? ecg.rhythm}
        >
          <div className="reviewed-block px-4 py-3">
            <div className="eyebrow mb-1">Referto revisionato</div>
            <p className="text-sm leading-relaxed text-pearl-2">{interpretation(ecg.id)}</p>
          </div>
        </EcgDialog>
      ) : null}
    </div>
  );
}
