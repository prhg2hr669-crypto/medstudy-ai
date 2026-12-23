import type { Metadata } from 'next';
import Link from 'next/link';
import { GraduationCap } from 'lucide-react';
import { SUBJECT_BY_ID, SUBJECTS, TOPIC_BY_ID } from '@medstudy/content';
import { READINESS_LABELS, examReadiness } from '@medstudy/learning';
import { requireStudent } from '@/server/session';
import { assessmentsFor, examsFor } from '@/server/learning';
import { daysUntilIso, formatDate, inDays } from '@/lib/format';
import { Badge, EmptyState, LinkButton, Notice, PageHeader, Panel, STATE_COLORS, STATE_LABELS, StateChip } from '@/components/ui';
import { AddExam, RemoveExam } from './ExamForms';
import { StateBar } from '@/components/viz/ProgressCharts';

export const metadata: Metadata = { title: 'Esami' };

const ORDER = ['consolidated', 'developing', 'practised', 'introduced', 'needs_review', 'weak', 'not_studied'] as const;
const FORMAT: Record<string, string> = { oral: 'Orale', written: 'Scritto', mixed: 'Scritto e orale' };
const RELIABILITY: Record<string, string> = { low: 'stima ancora poco affidabile', medium: 'stima abbastanza affidabile', high: 'stima affidabile' };
const LEVEL_TONE: Record<string, 'neutral' | 'critical' | 'warn' | 'ice' | 'ok'> = {
  not_assessable: 'neutral',
  to_build: 'critical',
  building: 'warn',
  good_base: 'ice',
  ready_for_simulation: 'ok',
};

export default async function ExamsPage() {
  const user = await requireStudent();
  const now = new Date();
  const [exams, assessments] = await Promise.all([examsFor(user.id), assessmentsFor(user.id, now)]);

  return (
    <>
      <PageHeader
        eyebrow="Esami"
        title="Sai dove sei, e cosa fare dopo."
        description="Per ogni esame vedi lo stato degli argomenti del programma, le priorità e quanto è affidabile la stima. Nessuna probabilità di superamento: solo ciò che le tue risposte mostrano."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          {exams.length === 0 ? (
            <EmptyState icon={<GraduationCap className="size-6" />} title="Nessun esame in programma">
              Aggiungi il prossimo esame: il piano di studio e le raccomandazioni si organizzano attorno alla data.
            </EmptyState>
          ) : (
            exams.map((exam) => {
              const r = examReadiness(exam, assessments, now);
              const days = daysUntilIso(exam.date, now);
              const n = exam.topicIds.length;
              const subject = exam.subjectId ? SUBJECT_BY_ID.get(exam.subjectId) : null;
              return (
                <section key={exam.id} className="panel p-5 md:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="eyebrow mb-1">
                        {FORMAT[exam.format ?? 'oral'] ?? exam.format}
                        {subject ? ` · ${subject.name}` : ''}
                      </div>
                      <h2 className="font-serif text-3xl text-pearl">{exam.name}</h2>
                      <p className="mt-1 text-sm text-pearl-2">
                        {formatDate(exam.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {inDays(days)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge tone={LEVEL_TONE[r.level]}>{READINESS_LABELS[r.level]}</Badge>
                      <span className="text-xs text-pearl-3">{RELIABILITY[r.reliability]}</span>
                    </div>
                  </div>

                  {n === 0 ? (
                    <Notice tone="warn" className="mt-5">
                      Il programma di questa materia non è ancora coperto dai contenuti curati (per ora: area cardiovascolare). Puoi comunque usare
                      documenti, Professore e piano libero.
                    </Notice>
                  ) : (
                    <>
                      <div className="mt-5">
                        <StateBar counts={r.counts} label={`Stato dei ${n} argomenti del programma`} />
                        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                          {ORDER.filter((k) => r.counts[k] > 0).map((k) => (
                            <li key={k} className="flex items-center gap-1.5 text-xs text-pearl-2">
                              <span className="size-2 rounded-full" style={{ background: STATE_COLORS[k] }} aria-hidden />
                              {STATE_LABELS[k]} <span className="tabular text-pearl-3">{r.counts[k]}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-pearl-2">{r.explanation}</p>
                      {r.priorities.length ? (
                        <div className="mt-5">
                          <div className="eyebrow mb-2">Da dove partire</div>
                          <ol className="flex flex-col gap-1.5">
                            {r.priorities.map((p) => (
                              <li key={p.topicId} className="flex items-center justify-between gap-3">
                                <Link href={`/argomenti/${p.topicId}`} className="text-sm text-pearl hover:text-ice">
                                  {TOPIC_BY_ID.get(p.topicId)?.titleIt ?? p.topicId}
                                </Link>
                                <StateChip state={p.state} />
                              </li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                    </>
                  )}

                  <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
                    {n > 0 ? (
                      <>
                        <LinkButton href={`/quiz?mode=exam&exam=${exam.id}`} variant="primary" size="sm">
                          Simulazione d’esame
                        </LinkButton>
                        <LinkButton href="/orale" size="sm">
                          Interrogazione orale
                        </LinkButton>
                      </>
                    ) : null}
                    <LinkButton href="/piano" variant="ghost" size="sm">
                      Piano di studio
                    </LinkButton>
                    <span className="ml-auto">
                      <RemoveExam id={exam.id} />
                    </span>
                  </div>
                </section>
              );
            })
          )}
        </div>
        <aside className="flex flex-col gap-4">
          <Panel title="Aggiungi un esame">
            <AddExam
              subjects={SUBJECTS.map((s) => ({ id: s.id, name: s.name, year: s.typicalYear, covered: !!s.rootTopicId }))}
            />
          </Panel>
          <Notice>
            I livelli vanno da «non ancora valutabile» a «pronto per la simulazione» e dipendono da quante verifiche hai fatto su ciascun argomento. Più
            rispondi, più la stima diventa affidabile.
          </Notice>
        </aside>
      </div>
    </>
  );
}
