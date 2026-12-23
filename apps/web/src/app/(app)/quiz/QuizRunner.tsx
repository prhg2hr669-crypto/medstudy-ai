'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Clock, ListChecks, RotateCcw, Timer } from 'lucide-react';
import type { AnswerFeedback, PublicQuestion } from '@/server/quiz';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, Notice, Panel, cx, inputClass } from '@/components/ui';
import { FeedbackBlock, QuestionCard, type QuizResponse } from '@/components/quiz/QuestionCard';

/** Elapsed milliseconds; outside the component so render stays pure. */
function msSince(t: number): number {
  return Date.now() - t;
}

interface Started {
  attemptId: string;
  mode: 'practice' | 'exam' | 'check';
  minutes: number | null;
  questions: PublicQuestion[];
}
interface Finished {
  total: number;
  answered: number;
  correct: number;
  partial: number;
  review: (AnswerFeedback & { question: PublicQuestion; answered: boolean })[];
  byTopic: { topicId: string; title: string; total: number; correct: number }[];
}

export function QuizRunner({
  areas,
  exams,
  initial,
}: {
  areas: { id: string; title: string; topicIds: string[] }[];
  exams: { id: string; name: string; topicIds: string[] }[];
  initial: { topicId: string | null; topicTitle: string | null; examId?: string | null; mode: 'practice' | 'exam'; count: number };
}) {
  const [mode, setMode] = useState<'practice' | 'exam'>(initial.mode);
  const [scope, setScope] = useState<string>(
    initial.topicId ? `topic:${initial.topicId}` : initial.examId ? `exam:${initial.examId}` : exams[0] ? `exam:${exams[0].id}` : 'all',
  );
  const [count, setCount] = useState(initial.count);
  const [quiz, setQuiz] = useState<Started | null>(null);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<Record<string, AnswerFeedback | 'recorded'>>({});
  const [result, setResult] = useState<Finished | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  const topicIds = useMemo(() => {
    if (scope.startsWith('topic:')) return [scope.slice(6)];
    if (scope.startsWith('area:')) return areas.find((a) => a.id === scope.slice(5))?.topicIds ?? null;
    if (scope.startsWith('exam:')) return exams.find((e) => e.id === scope.slice(5))?.topicIds ?? null;
    return null;
  }, [scope, areas, exams]);

  const finishRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n > deadline) {
        clearInterval(t);
        finishRef.current();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [deadline]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const q = await api<Started>('/quiz', { body: { mode, topicIds: topicIds && topicIds.length ? topicIds : null, count, examId: scope.startsWith('exam:') ? scope.slice(5) : null } });
      setQuiz(q);
      setIndex(0);
      setFeedback({});
      setResult(null);
      shownAt.current = Date.now();
      setNow(Date.now());
      setDeadline(q.minutes ? Date.now() + q.minutes * 60_000 : null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!quiz) return;
    setBusy(true);
    try {
      setResult(await api<Finished>(`/quiz/${quiz.attemptId}/finish`, { method: 'POST' }));
      setDeadline(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    finishRef.current = () => void finish();
  });

  const answer = async (r: QuizResponse) => {
    if (!quiz) return;
    const q = quiz.questions[index]!;
    setBusy(true);
    try {
      const fb = await api<AnswerFeedback | { recorded: true }>(`/quiz/${quiz.attemptId}/answer`, { body: { questionId: q.id, response: r, timeMs: msSince(shownAt.current) } });
      setFeedback((f) => ({ ...f, [q.id]: 'recorded' in fb ? 'recorded' : fb }));
      if ('recorded' in fb) next();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (!quiz) return;
    if (index + 1 < quiz.questions.length) {
      setIndex((i) => i + 1);
      shownAt.current = Date.now();
    } else void finish();
  };

  if (result) return <Results result={result} onAgain={() => { setQuiz(null); setResult(null); }} />;

  if (quiz) {
    const q = quiz.questions[index]!;
    const fb = feedback[q.id];
    const left = deadline ? Math.max(0, Math.round((deadline - now) / 1000)) : null;
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        <Panel>
          <div className="mb-5 flex items-center justify-between">
            <span className="eyebrow">
              Domanda {index + 1} di {quiz.questions.length}
            </span>
            {left !== null ? (
              <span className={cx('flex items-center gap-1.5 text-sm tabular', left < 60 ? 'text-critical' : 'text-pearl-2')}>
                <Timer className="size-4" /> {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
              </span>
            ) : null}
          </div>
          <QuestionCard key={q.id} q={q} feedback={fb && fb !== 'recorded' ? fb : null} busy={busy} onSubmit={answer} submitLabel={quiz.mode === 'exam' ? 'Registra e prosegui' : 'Conferma'} />
          {fb && fb !== 'recorded' ? (
            <div className="mt-6 flex justify-end">
              <Button variant="primary" onClick={next} loading={busy}>
                {index + 1 < quiz.questions.length ? 'Prossima domanda' : 'Vedi il riepilogo'} <ArrowRight className="size-4" />
              </Button>
            </div>
          ) : null}
          {error ? <p className="mt-4 text-sm text-critical">{error}</p> : null}
        </Panel>
        <aside className="flex flex-col gap-3">
          <div className="card p-4">
            <div className="eyebrow mb-3">{quiz.mode === 'exam' ? 'Simulazione d’esame' : 'Esercizio'}</div>
            <div className="flex flex-wrap gap-1.5">
              {quiz.questions.map((x, i) => {
                const f = feedback[x.id];
                return (
                  <span
                    key={x.id}
                    className={cx(
                      'flex size-7 items-center justify-center rounded text-xs tabular',
                      i === index ? 'border border-ice text-pearl' : 'border border-hairline text-pearl-3',
                      f === 'recorded' && 'bg-white/10',
                      f && f !== 'recorded' && f.outcome === 'correct' && 'bg-ok/20 text-ok',
                      f && f !== 'recorded' && f.outcome === 'partial' && 'bg-warn/20 text-warn',
                      f && f !== 'recorded' && f.outcome === 'incorrect' && 'bg-critical/20 text-critical',
                    )}
                  >
                    {i + 1}
                  </span>
                );
              })}
            </div>
            {quiz.mode === 'exam' ? <p className="mt-3 text-xs leading-relaxed text-pearl-3">In simulazione vedi correzioni e spiegazioni alla fine, come all’esame.</p> : null}
          </div>
          <Button variant="ghost" onClick={finish} loading={busy}>
            Termina e consegna
          </Button>
        </aside>
      </div>
    );
  }

  return (
    <Panel className="max-w-3xl">
      <div className="grid gap-5">
        <div className="flex gap-2" role="tablist">
          {(
            [
              ['practice', 'Esercizio', 'Correzione subito dopo ogni risposta'],
              ['exam', 'Simulazione d’esame', 'Tempo limitato, correzione alla fine'],
            ] as const
          ).map(([id, label, hint]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => setMode(id)}
              className={cx('flex-1 rounded-[var(--radius-card)] border p-4 text-left', mode === id ? 'border-ice/50 bg-ice/10' : 'border-hairline hover:border-hairline-strong')}
            >
              <span className="flex items-center gap-2 text-[15px] text-pearl">
                {id === 'exam' ? <Clock className="size-4 text-ice" /> : <ListChecks className="size-4 text-ice" />}
                {label}
              </span>
              <span className={cx('mt-1 block text-xs', mode === id ? 'text-pearl-2' : 'text-pearl-3')}>{hint}</span>
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-pearl-2">Argomenti</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)} className={inputClass}>
            {initial.topicId ? <option value={`topic:${initial.topicId}`}>Solo: {initial.topicTitle}</option> : null}
            {exams.map((e) => (
              <option key={e.id} value={`exam:${e.id}`}>
                Programma d’esame: {e.name}
              </option>
            ))}
            <option value="all">Tutto il cardiovascolare (parti dai punti deboli)</option>
            {areas.map((a) => (
              <option key={a.id} value={`area:${a.id}`}>
                {a.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-pearl-2">Numero di domande: {count}</span>
          <input type="range" min={5} max={40} step={5} value={count} onChange={(e) => setCount(Number(e.target.value))} className="accent-[#58d5e8]" />
        </label>
        {error ? <Notice tone="warn">{error}</Notice> : null}
        <div>
          <Button variant="primary" size="lg" onClick={start} loading={busy}>
            Inizia <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function Results({ result, onAgain }: { result: Finished; onAgain: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-6 animate-rise">
      <Panel eyebrow="Riepilogo" title={`${result.correct} corrette su ${result.total}${result.partial ? `, ${result.partial} parziali` : ''}`} actions={<Button onClick={onAgain}><RotateCcw className="size-4" /> Nuovo quiz</Button>}>
        <p className="text-sm text-pearl-3">
          {result.answered < result.total ? `${result.total - result.answered} senza risposta. ` : ''}Le risposte sbagliate sono diventate flashcard: le ritrovi nel ripasso.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {result.byTopic.map((t) => (
            <div key={t.topicId} className="card flex items-center justify-between gap-3 px-3 py-2">
              <span className="truncate text-sm text-pearl-2">{t.title}</span>
              <Badge tone={t.correct === t.total ? 'ok' : t.correct === 0 ? 'critical' : 'warn'}>
                {t.correct}/{t.total}
              </Badge>
            </div>
          ))}
        </div>
      </Panel>
      <div className="flex flex-col gap-2">
        {result.review.map((r, i) => (
          <div key={r.questionId} className="card">
            <button type="button" onClick={() => setOpen(open === r.questionId ? null : r.questionId)} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={open === r.questionId}>
              <span className="tabular text-xs text-pearl-3">{String(i + 1).padStart(2, '0')}</span>
              <span className="flex-1 text-sm text-pearl">{r.question.stem}</span>
              <Badge tone={r.outcome === 'correct' ? 'ok' : r.outcome === 'partial' ? 'warn' : 'critical'}>{!r.answered ? 'Senza risposta' : r.outcome === 'correct' ? 'Corretta' : r.outcome === 'partial' ? 'Parziale' : 'Errata'}</Badge>
            </button>
            {open === r.questionId ? (
              <div className="border-t border-hairline p-4">
                <FeedbackBlock fb={r} showOptions />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
