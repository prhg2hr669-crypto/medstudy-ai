'use client';

import { useState } from 'react';
import { Check, X, CircleDot } from 'lucide-react';
import type { PublicQuestion, AnswerFeedback } from '@/server/quiz';
import { Badge, Button, ReviewBadge, cx, inputClass } from '@/components/ui';
import { SourceList } from '@/components/SourceList';

export type QuizResponse =
  | { type: 'mcq' | 'clinical'; optionId: string }
  | { type: 'true_false'; value: boolean }
  | { type: 'completion'; text: string }
  | { type: 'open'; text: string };

const TYPE_LABEL: Record<string, string> = {
  mcq: 'Scelta multipla',
  clinical: 'Caso clinico',
  true_false: 'Vero o falso',
  completion: 'Completamento',
  open: 'Risposta aperta',
};

/** One question: answer input, then (when given) the graded feedback with reasoning and sources. */
export function QuestionCard({
  q,
  feedback,
  busy,
  onSubmit,
  submitLabel = 'Conferma',
  allowSkip,
  onSkip,
}: {
  q: PublicQuestion;
  feedback?: AnswerFeedback | null;
  busy?: boolean;
  onSubmit: (r: QuizResponse) => void;
  submitLabel?: string;
  allowSkip?: boolean;
  onSkip?: () => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  const [tf, setTf] = useState<boolean | null>(null);
  const [text, setText] = useState('');
  const locked = !!feedback;
  const options = 'options' in q ? q.options : null;

  const response = (): QuizResponse | null => {
    if (q.type === 'mcq' || q.type === 'clinical') return choice ? { type: q.type, optionId: choice } : null;
    if (q.type === 'true_false') return tf === null ? null : { type: 'true_false', value: tf };
    if (q.type === 'completion') return text.trim() ? { type: 'completion', text } : null;
    return text.trim() ? { type: 'open', text } : null;
  };
  const r = response();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="ice">{TYPE_LABEL[q.type] ?? q.type}</Badge>
        <Badge>{q.topicTitle}</Badge>
        <Badge>{['', 'Ricordo', 'Comprensione', 'Ragionamento'][q.difficulty]}</Badge>
        {q.review ? <ReviewBadge mark={q.review} short /> : <Badge title="Domanda ricavata dal testo che hai caricato: non è revisionata">Dal tuo documento</Badge>}
      </div>
      {'vignette' in q && q.vignette ? <p className="reviewed-block bg-white/[0.02] px-4 py-3 text-[15px] leading-relaxed text-pearl-2">{q.vignette}</p> : null}
      <h2 className="text-xl leading-snug text-pearl">{q.stem}</h2>

      {options ? (
        <div className="flex flex-col gap-2" role="radiogroup">
          {options.map((o, i) => {
            const fb = feedback?.options?.find((x) => x.id === o.id);
            const picked = choice === o.id;
            return (
              <div key={o.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={picked}
                  disabled={locked}
                  onClick={() => setChoice(o.id)}
                  className={cx(
                    'flex w-full items-start gap-3 rounded-[var(--radius-card)] border px-4 py-3 text-left text-[15px] transition-colors',
                    !locked && (picked ? 'border-ice/60 bg-ice/10 text-pearl' : 'border-hairline bg-white/[0.02] text-pearl-2 hover:border-hairline-strong hover:text-pearl'),
                    locked && fb?.correct && 'border-ok/50 bg-ok/10 text-pearl',
                    locked && !fb?.correct && picked && 'border-critical/50 bg-critical/10 text-pearl',
                    locked && !fb?.correct && !picked && 'border-hairline text-pearl-3',
                  )}
                >
                  <span className="tabular mt-0.5 w-5 shrink-0 text-xs text-pearl-3">{String.fromCharCode(65 + i)}</span>
                  <span className="flex-1">{o.text}</span>
                  {locked && fb?.correct ? <Check className="size-4 text-ok" /> : null}
                  {locked && picked && !fb?.correct ? <X className="size-4 text-critical" /> : null}
                </button>
                {locked && fb && (fb.correct || picked) ? <p className="mt-1.5 pl-12 text-sm leading-relaxed text-pearl-3">{fb.rationale}</p> : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {q.type === 'true_false' ? (
        <div className="flex gap-3">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              disabled={locked}
              onClick={() => setTf(v)}
              className={cx(
                'flex-1 rounded-[var(--radius-card)] border px-4 py-3 text-[15px] transition-colors',
                tf === v ? 'border-ice/60 bg-ice/10 text-pearl' : 'border-hairline bg-white/[0.02] text-pearl-2 hover:border-hairline-strong',
              )}
            >
              {v ? 'Vero' : 'Falso'}
            </button>
          ))}
        </div>
      ) : null}

      {q.type === 'completion' ? (
        <input
          value={text}
          disabled={locked}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && r && !locked) onSubmit(r);
          }}
          placeholder="Scrivi la parola o l’espressione mancante"
          className={inputClass}
          aria-label="Risposta"
        />
      ) : null}
      {q.type === 'open' ? (
        <textarea
          value={text}
          disabled={locked}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder="Rispondi come all’esame: definizione, meccanismo, conseguenze."
          className={cx(inputClass, 'resize-y leading-relaxed')}
          aria-label="Risposta"
        />
      ) : null}

      {!locked ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={!r} loading={busy} onClick={() => r && onSubmit(r)}>
            {submitLabel}
          </Button>
          {allowSkip ? (
            <Button variant="ghost" onClick={onSkip}>
              Non lo so
            </Button>
          ) : null}
        </div>
      ) : null}

      {feedback ? <FeedbackBlock fb={feedback} /> : null}
    </div>
  );
}

export function FeedbackBlock({ fb, showOptions }: { fb: AnswerFeedback; showOptions?: boolean }) {
  const tone = fb.outcome === 'correct' ? 'ok' : fb.outcome === 'partial' ? 'warn' : 'critical';
  return (
    <div className="flex flex-col gap-4 animate-rise">
      <div className="flex items-center gap-2">
        <Badge tone={tone}>
          <CircleDot className="size-3" />
          {fb.outcome === 'correct' ? 'Corretta' : fb.outcome === 'partial' ? 'Parziale' : 'Da rivedere'}
        </Badge>
        {!fb.options && fb.feedback !== fb.explanation ? <span className="text-sm text-pearl-2">{fb.feedback}</span> : null}
      </div>
      {showOptions && fb.options ? (
        <ul className="flex flex-col gap-1.5">
          {fb.options.map((o) => (
            <li key={o.id} className={cx('rounded-[var(--radius-control)] border px-3 py-2 text-sm', o.correct ? 'border-ok/40 bg-ok/5 text-pearl' : 'border-hairline text-pearl-3')}>
              <span className="flex items-start gap-2">
                {o.correct ? <Check className="mt-0.5 size-4 shrink-0 text-ok" /> : <span className="size-4 shrink-0" />}
                <span>
                  {o.text}
                  <span className="mt-0.5 block text-xs leading-relaxed text-pearl-3">{o.rationale}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {fb.outcome !== 'correct' && fb.correctAnswer ? (
        <p className="text-sm text-pearl-2">
          <span className="text-pearl-3">Risposta attesa: </span>
          {fb.correctAnswer}
        </p>
      ) : null}
      {fb.coveredKeyPoints?.length || fb.missingKeyPoints?.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fb.coveredKeyPoints?.length ? (
            <div className="card p-3 text-sm">
              <div className="eyebrow mb-1.5 text-ok">Punti presenti</div>
              <ul className="prose-lumen space-y-1 text-pearl-2">
                {fb.coveredKeyPoints.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {fb.missingKeyPoints?.length ? (
            <div className="card p-3 text-sm">
              <div className="eyebrow mb-1.5 text-warn">Punti mancanti</div>
              <ul className="prose-lumen space-y-1 text-pearl-2">
                {fb.missingKeyPoints.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="reviewed-block bg-white/[0.02] px-4 py-3">
        <div className="eyebrow mb-1">Spiegazione</div>
        <p className="text-[15px] leading-relaxed text-pearl-2">{fb.explanation}</p>
        <div className="eyebrow mb-1 mt-3">Ragionamento</div>
        <p className="text-sm leading-relaxed text-pearl-3">{fb.reasoning}</p>
        <SourceList sources={fb.sources} className="mt-3" />
      </div>
    </div>
  );
}
