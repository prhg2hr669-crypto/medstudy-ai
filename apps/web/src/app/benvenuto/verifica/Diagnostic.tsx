'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { PublicQuestion } from '@/server/quiz';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, LinkButton } from '@/components/ui';
import { QuestionCard, type QuizResponse } from '@/components/quiz/QuestionCard';

type Answer = { questionId: string; response: QuizResponse | { type: 'skip' } };
interface Result {
  questionId: string;
  outcome: 'correct' | 'incorrect' | 'partial';
  skipped: boolean;
  correctAnswer: string | null;
  explanation: string;
}

export function Diagnostic({ questions }: { questions: PublicQuestion[] }) {
  const router = useRouter();
  const [i, setI] = useState(-1);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const record = async (a: Answer) => {
    const next = [...answers, a];
    setAnswers(next);
    if (i + 1 < questions.length) {
      setI(i + 1);
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ results: Result[] }>('/diagnostic', { body: { answers: next } });
      setResults(r.results);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (i < 0)
    return (
      <div className="animate-rise">
        <div className="eyebrow mb-2">Verifica iniziale · 6 domande · 3 minuti</div>
        <h1 className="font-serif text-4xl text-pearl">Da dove partiamo?</h1>
        <p className="mt-4 leading-relaxed text-pearl-2">
          Sei domande su anatomia, fisiologia, elettrocardiografia e clinica del cuore. Non è un voto: serve al motore di apprendimento per capire da
          dove partire. Se non sai una risposta, scegli “Non lo so”: è un’informazione utile, meglio di un tentativo a caso.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="primary" size="lg" onClick={() => setI(0)}>
            Inizia <ArrowRight className="size-4" />
          </Button>
          <LinkButton href="/oggi" variant="ghost" size="lg">
            Salta per ora
          </LinkButton>
        </div>
      </div>
    );

  if (results)
    return (
      <div className="animate-rise">
        <div className="eyebrow mb-2">Fatto</div>
        <h1 className="font-serif text-4xl text-pearl">Ecco il punto di partenza.</h1>
        <p className="mt-3 text-pearl-2">Ho aggiornato gli stati degli argomenti: la pagina Oggi ti propone già da dove cominciare.</p>
        <ul className="mt-6 flex flex-col gap-3">
          {results.map((r) => {
            const q = questions.find((x) => x.id === r.questionId)!;
            return (
              <li key={r.questionId} className="card p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-pearl">{q.topicTitle}</span>
                  <Badge tone={r.outcome === 'correct' ? 'ok' : r.skipped ? 'neutral' : 'critical'}>{r.outcome === 'correct' ? 'Corretta' : r.skipped ? 'Non lo so' : 'Da rivedere'}</Badge>
                </div>
                {r.outcome !== 'correct' ? <p className="mt-2 text-sm leading-relaxed text-pearl-3">{r.explanation}</p> : null}
              </li>
            );
          })}
        </ul>
        <Button
          variant="primary"
          size="lg"
          className="mt-8"
          onClick={() => {
            router.push('/oggi');
            router.refresh();
          }}
        >
          Vai a Oggi <ArrowRight className="size-4" />
        </Button>
      </div>
    );

  const q = questions[i]!;
  return (
    <div className="animate-rise" key={q.id}>
      <div className="eyebrow mb-6">
        Domanda {i + 1} di {questions.length}
      </div>
      <QuestionCard q={q} busy={busy} onSubmit={(r) => record({ questionId: q.id, response: r })} allowSkip onSkip={() => record({ questionId: q.id, response: { type: 'skip' } })} />
      {error ? (
        <p role="alert" className="mt-4 text-sm text-critical">
          {error}
        </p>
      ) : null}
    </div>
  );
}
