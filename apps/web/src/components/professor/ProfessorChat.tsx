'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, FileText, Mic, MicOff, RotateCcw, Sparkles } from 'lucide-react';
import type { EnvironmentId, SceneAction, TutorReply, TutorState } from '@medstudy/ai';
import { api, errorMessage } from '@/lib/api';
import { useDictation } from '@/lib/speech';
import { cx } from '@/components/ui';
import { AiAnswer } from './AiAnswer';

interface Msg {
  role: 'student' | 'professor';
  text: string;
  reply?: TutorReply;
}

export const STRATEGIES = [
  { id: 'patient', label: 'Paziente' },
  { id: 'socratic', label: 'Socratico' },
  { id: 'examiner', label: 'Esaminatore' },
  { id: 'rapid', label: 'Ripasso rapido' },
] as const;

const storageKey = (env: string, topic?: string) => `medstudy.chat.${env}.${topic ?? 'all'}`;

function load(key: string): { messages: Msg[]; state: TutorState } {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) return JSON.parse(raw) as { messages: Msg[]; state: TutorState };
  } catch {
    /* storage unavailable */
  }
  return { messages: [], state: {} };
}

/**
 * The professor, embeddable in any environment. The host passes its context
 * (environment, topic, selection) and may handle scene actions (highlight a
 * structure, open a diagram); unhandled actions become links.
 */
export function ProfessorChat({
  environment,
  topicId,
  selection,
  defaultStrategy = 'patient',
  suggestions = [],
  initialQuestion,
  onAction,
  cardTopics,
  compact,
  className,
}: {
  environment: EnvironmentId;
  topicId?: string;
  selection?: Record<string, unknown>;
  defaultStrategy?: string;
  suggestions?: string[];
  initialQuestion?: string;
  onAction?: (a: SceneAction) => boolean;
  cardTopics?: Record<string, string>;
  compact?: boolean;
  className?: string;
}) {
  const key = storageKey(environment, topicId);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [tutorState, setTutorState] = useState<TutorState>({});
  const [strategy, setStrategy] = useState(defaultStrategy);
  const [useDocs, setUseDocs] = useState(true);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const dictation = useDictation(useCallback((t: string) => setInput((v) => (v ? `${v} ${t}` : t)), []));

  useEffect(() => {
    const saved = load(key);
    // Restore the conversation of this environment after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMessages(saved.messages);
    setTutorState(saved.state);
  }, [key]);

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify({ messages: messages.slice(-30), state: tutorState }));
    } catch {
      /* storage unavailable */
    }
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [key, messages, tutorState]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      setInput('');
      setError(null);
      const history = messages.map((m) => ({ role: m.role, text: m.text })).slice(-12);
      setMessages((m) => [...m, { role: 'student', text: message }]);
      setBusy(true);
      try {
        const reply = await api<TutorReply>('/professor', {
          body: { message, strategy, context: { environment, topicId, selection }, history, state: tutorState, useDocuments: useDocs },
        });
        setMessages((m) => [...m, { role: 'professor', text: reply.text, reply }]);
        setTutorState(reply.state ?? {});
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [busy, messages, strategy, environment, topicId, selection, tutorState, useDocs],
  );

  useEffect(() => {
    if (initialQuestion && !asked.current) {
      asked.current = true;
      void send(initialQuestion);
    }
  }, [initialQuestion, send]);

  return (
    <div className={cx('flex min-h-0 flex-col', className)}>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-hairline pb-3">
        <Sparkles className="mr-1 size-4 text-violet" aria-hidden />
        {STRATEGIES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStrategy(s.id)}
            aria-pressed={strategy === s.id}
            className={cx('rounded-full border px-2.5 py-0.5 text-xs transition-colors', strategy === s.id ? 'border-violet/50 bg-violet/15 text-violet' : 'border-hairline text-pearl-3 hover:text-pearl-2')}
          >
            {s.label}
          </button>
        ))}
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => setUseDocs((v) => !v)}
          aria-pressed={useDocs}
          title="Cerca anche nei documenti che hai caricato"
          className={cx('flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs', useDocs ? 'border-ice/40 text-ice' : 'border-hairline text-pearl-3')}
        >
          <FileText className="size-3" /> I miei documenti
        </button>
        {messages.length ? (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setTutorState({});
            }}
            className="rounded p-1 text-pearl-3 hover:text-pearl"
            title="Nuova conversazione"
            aria-label="Nuova conversazione"
          >
            <RotateCcw className="size-3.5" />
          </button>
        ) : null}
      </div>

      <div ref={scroller} className={cx('scrollbar-thin flex-1 space-y-4 overflow-y-auto py-4', compact ? 'min-h-[220px]' : 'min-h-[320px]')} aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-pearl-3">Chiedi una spiegazione, fatti interrogare o scegli uno spunto:</p>
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className="rounded-[var(--radius-card)] border border-hairline px-3 py-2 text-left text-sm text-pearl-2 hover:border-violet/40 hover:text-pearl">
                {s}
              </button>
            ))}
          </div>
        ) : null}
        {messages.map((m, i) =>
          m.role === 'student' ? (
            <div key={i} className="ml-auto max-w-[85%] rounded-[var(--radius-card)] rounded-br-sm bg-surface-3 px-3.5 py-2 text-[15px] text-pearl">
              {m.text}
            </div>
          ) : m.reply ? (
            <AiAnswer key={i} reply={m.reply} onAction={onAction} cardTopics={cardTopics} />
          ) : null,
        )}
        {busy ? (
          <div className="flex items-center gap-2 text-sm text-pearl-3">
            <span className="size-2 rounded-full bg-violet animate-pulse-glow" /> Il professore sta preparando la risposta…
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        ) : null}
      </div>

      <form
        className="relative border-t border-hairline pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          value={dictation.interim ? `${input} ${dictation.interim}` : input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={compact ? 2 : 3}
          maxLength={4000}
          placeholder={tutorState.pending ? 'Rispondi alla domanda del professore…' : 'Scrivi una domanda…'}
          aria-label="Messaggio per il professore"
          className="w-full resize-none rounded-[var(--radius-card)] border border-hairline-strong bg-canvas/60 py-2.5 pl-3 pr-24 text-[15px] text-pearl outline-none placeholder:text-pearl-3 focus:border-violet/50"
        />
        <div className="absolute bottom-2.5 right-2 flex items-center gap-1">
          {dictation.supported ? (
            <button
              type="button"
              onClick={dictation.listening ? dictation.stop : dictation.start}
              title="Detta (riconoscimento vocale del browser)"
              aria-label={dictation.listening ? 'Ferma la dettatura' : 'Detta la domanda'}
              className={cx('flex size-8 items-center justify-center rounded-full', dictation.listening ? 'bg-critical/20 text-critical' : 'text-pearl-3 hover:text-pearl')}
            >
              {dictation.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>
          ) : null}
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Invia"
            className="flex size-8 items-center justify-center rounded-full bg-violet text-canvas transition-opacity disabled:opacity-30"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
