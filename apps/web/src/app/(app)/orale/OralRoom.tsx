'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, BookOpen, GraduationCap, History, Mic, MicOff, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import type { OralReport } from '@medstudy/learning';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { speak, stopSpeaking, useDictation } from '@/lib/speech';
import type { ReviewMark } from '@/lib/review';
import { Badge, Button, EmptyState, LinkButton, Notice, Panel, ReviewBadge, cx } from '@/components/ui';

interface Turn {
  role: 'examiner' | 'student';
  text: string;
  questionId?: string;
  kind?: 'question' | 'follow_up' | 'correction' | 'transition' | 'closing';
}
interface PublicOral {
  rubricId: string;
  title: string;
  index: number;
  total: number;
  finished: boolean;
  transcript: Turn[];
}
interface Rubric {
  id: string;
  title: string;
  intro: string;
  topicId: string;
  topicTitle: string;
  questions: number;
  status: string;
  review: ReviewMark | null;
}
interface Recent {
  id: string;
  rubricId: string;
  title: string;
  startedAt: string;
  finishedAt: string | null;
  band: OralReport['band'] | null;
}
interface Session {
  id: string;
  state: PublicOral;
  report: OralReport | null;
}

const BANDS: Record<OralReport['band'], { label: string; tone: 'ok' | 'ice' | 'warn' | 'critical' }> = {
  solida: { label: 'Esposizione solida', tone: 'ok' },
  buona: { label: 'Buona esposizione', tone: 'ice' },
  parziale: { label: 'Risposte parziali', tone: 'warn' },
  da_rivedere: { label: 'Da rivedere', tone: 'critical' },
};
const VOICE_KEY = 'medstudy.oral.voice';

export function OralRoom({
  rubrics,
  recent,
  initialRubric,
  initialSession,
}: {
  rubrics: Rubric[];
  recent: Recent[];
  initialRubric: string | null;
  initialSession: string | null;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [history, setHistory] = useState(recent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState(false);
  const [tts, setTts] = useState(false);

  useEffect(() => {
    // Browser-only capabilities and preferences, read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTts(typeof window !== 'undefined' && 'speechSynthesis' in window);
    try {
      if (localStorage.getItem(VOICE_KEY) === '1') setVoice(true);
    } catch {
      /* storage unavailable: voice stays off */
    }
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    if (!initialSession) return;
    let cancelled = false;
    api<{ state: PublicOral; report: OralReport | null }>(`/oral/${initialSession}`)
      .then((r) => {
        if (!cancelled) setSession({ id: initialSession, ...r });
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [initialSession]);

  const toggleVoice = () => {
    const next = !voice;
    setVoice(next);
    if (!next) stopSpeaking();
    try {
      localStorage.setItem(VOICE_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  const sayNew = useCallback(
    (turns: Turn[]) => {
      if (!voice) return;
      const text = turns
        .filter((t) => t.role === 'examiner')
        .map((t) => t.text)
        .join(' ');
      if (text) speak(text);
    },
    [voice],
  );

  const start = async (rubricId: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ sessionId: string; state: PublicOral }>('/oral', { body: { rubricId } });
      setSession({ id: r.sessionId, state: r.state, report: null });
      sayNew(r.state.transcript);
      const rubric = rubrics.find((x) => x.id === rubricId);
      setHistory((h) => [
        { id: r.sessionId, rubricId, title: rubric?.title ?? rubricId, startedAt: new Date().toISOString(), finishedAt: null, band: null },
        ...h,
      ]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const open = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ state: PublicOral; report: OralReport | null }>(`/oral/${id}`);
      setSession({ id, ...r });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onUpdate = (id: string, state: PublicOral, report: OralReport | null, before: number) => {
    setSession({ id, state, report });
    sayNew(state.transcript.slice(before));
    if (report) setHistory((h) => h.map((x) => (x.id === id ? { ...x, finishedAt: new Date().toISOString(), band: report.band } : x)));
  };

  if (session) {
    const rubric = rubrics.find((r) => r.id === session.state.rubricId) ?? null;
    return (
      <div className="flex flex-col gap-6">
        {error ? <Notice tone="warn">{error}</Notice> : null}
        {session.report ? (
          <OralResult session={session} rubric={rubric} busy={busy} onAgain={() => void start(session.state.rubricId)} onBack={() => setSession(null)} />
        ) : (
          <Room
            session={session}
            voice={voice}
            tts={tts}
            onToggleVoice={toggleVoice}
            onUpdate={onUpdate}
            onBack={() => {
              stopSpeaking();
              setSession(null);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-4">
        {error ? <Notice tone="warn">{error}</Notice> : null}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {rubrics.map((r) => (
            <article
              key={r.id}
              className={cx('card flex flex-col gap-3 p-5 transition-colors', initialRubric === r.id && 'border-ice/50 shadow-[0_0_0_1px_rgb(88_213_232/0.25)]')}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="eyebrow mb-1">{r.topicTitle}</div>
                  <h2 className="font-serif text-2xl text-pearl">{r.title}</h2>
                </div>
                <GraduationCap className="mt-1 size-5 shrink-0 text-ice" aria-hidden />
              </div>
              <p className="text-sm leading-relaxed text-pearl-2">{r.intro}</p>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                <Badge>{r.questions === 1 ? '1 domanda' : `${r.questions} domande`}</Badge>
                <ReviewBadge mark={r.review} short />
                <Button variant={initialRubric === r.id ? 'primary' : 'secondary'} size="sm" className="ml-auto" loading={busy} onClick={() => void start(r.id)}>
                  Inizia
                </Button>
              </div>
            </article>
          ))}
        </div>
        <Notice>
          La valutazione è automatica e gratuita, senza modelli di AI esterni: le risposte sono confrontate con i punti chiave di una griglia curata (in bozza, in
          attesa di revisione medica). Può non riconoscere formulazioni insolite, quindi usa il resoconto come guida per ripassare, non come giudizio.
        </Notice>
      </div>

      <Panel title="Le tue interrogazioni" eyebrow="Storico">
        {history.length === 0 ? (
          <p className="text-sm text-pearl-3">Ancora nessuna simulazione. La prima richiede circa dieci minuti.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-hairline">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => void open(h.id)} className="flex w-full items-center gap-3 py-2.5 text-left hover:text-pearl">
                  <History className="size-4 shrink-0 text-pearl-3" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-pearl">{h.title}</span>
                    <span className="block text-xs text-pearl-3">{formatDateTime(h.startedAt)}</span>
                  </span>
                  {h.band ? <Badge tone={BANDS[h.band].tone}>{BANDS[h.band].label}</Badge> : <Badge>{h.finishedAt ? 'Chiusa' : 'In corso'}</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Room({
  session,
  voice,
  tts,
  onToggleVoice,
  onUpdate,
  onBack,
}: {
  session: Session;
  voice: boolean;
  tts: boolean;
  onToggleVoice: () => void;
  onUpdate: (id: string, state: PublicOral, report: OralReport | null, before: number) => void;
  onBack: () => void;
}) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const dictation = useDictation(useCallback((t: string) => setInput((v) => (v ? `${v} ${t}` : t)), []));
  const { state } = session;
  const current = Math.min(state.index + 1, state.total);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [state.transcript.length]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    if (dictation.listening) dictation.stop();
    setBusy(true);
    setError(null);
    try {
      const before = state.transcript.length;
      const r = await api<{ state: PublicOral; report: OralReport | null }>(`/oral/${session.id}/answer`, { body: { text } });
      setInput('');
      onUpdate(session.id, r.state, r.report, before + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      if (dictation.listening) dictation.stop();
      stopSpeaking();
      const r = await api<{ state: PublicOral; report: OralReport | null }>(`/oral/${session.id}/finish`, { method: 'POST' });
      onUpdate(session.id, r.state, r.report, r.state.transcript.length);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel flex min-h-[70dvh] flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-hairline px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Interrogazione in corso</div>
          <h2 className="truncate font-serif text-2xl text-pearl">{state.title}</h2>
        </div>
        <div className="flex items-center gap-1.5" aria-label={`Domanda ${current} di ${state.total}`}>
          {Array.from({ length: state.total }, (_, i) => (
            <span key={i} className={cx('h-1.5 w-6 rounded-full', i < state.index ? 'bg-ice' : i === state.index ? 'bg-ice/50' : 'bg-white/10')} />
          ))}
          <span className="ml-2 text-xs text-pearl-3 tabular">
            {current}/{state.total}
          </span>
        </div>
        {tts ? (
          <Button variant="ghost" size="sm" onClick={onToggleVoice} aria-pressed={voice} title="Legge ad alta voce le domande con la sintesi vocale del browser">
            {voice ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            {voice ? 'Voce attiva' : 'Voce spenta'}
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={onBack}>
          Esci
        </Button>
      </header>

      <div className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-6" aria-live="polite">
        {state.transcript.map((t, i) => (
          <TurnView key={i} turn={t} tts={tts} />
        ))}
        {busy ? <p className="text-sm text-pearl-3">L’esaminatore sta valutando la risposta…</p> : null}
        <div ref={end} />
      </div>

      <form
        className="border-t border-hairline p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {error ? (
          <p role="alert" className="mb-2 text-sm text-critical">
            {error}
          </p>
        ) : null}
        <div className="relative">
          <textarea
            value={dictation.interim ? `${input} ${dictation.interim}` : input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void send();
              }
            }}
            rows={4}
            maxLength={4000}
            disabled={state.finished}
            placeholder="Rispondi come faresti all’esame: definizione, meccanismo, conseguenze…"
            aria-label="La tua risposta"
            className="w-full resize-none rounded-[var(--radius-card)] border border-hairline-strong bg-canvas/60 py-3 pl-3 pr-24 text-[15px] leading-relaxed text-pearl outline-none placeholder:text-pearl-3 focus:border-ice/50"
          />
          <div className="absolute bottom-3 right-2 flex items-center gap-1">
            {dictation.supported ? (
              <button
                type="button"
                onClick={() => {
                  if (dictation.listening) dictation.stop();
                  else {
                    stopSpeaking();
                    dictation.start();
                  }
                }}
                title="Rispondi a voce (riconoscimento vocale del browser)"
                aria-label={dictation.listening ? 'Ferma la dettatura' : 'Rispondi a voce'}
                className={cx('flex size-9 items-center justify-center rounded-full', dictation.listening ? 'bg-critical/20 text-critical' : 'text-pearl-3 hover:text-pearl')}
              >
                {dictation.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </button>
            ) : null}
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Invia la risposta"
              className="flex size-9 items-center justify-center rounded-full bg-ice text-canvas transition-opacity disabled:opacity-30"
            >
              <ArrowUp className="size-4" />
            </button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-pearl-3">
          <span>
            {dictation.error
              ? dictation.error
              : dictation.supported
                ? 'Puoi rispondere a voce: il riconoscimento è del browser, che può elaborare l’audio sui server del suo fornitore. Ctrl+Invio per inviare.'
                : 'Ctrl+Invio per inviare.'}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={() => void finish()} disabled={busy}>
            <Square className="size-3.5" aria-hidden /> Termina e vedi il resoconto
          </Button>
        </div>
      </form>
    </section>
  );
}

function TurnView({ turn, tts }: { turn: Turn; tts: boolean }) {
  if (turn.role === 'student')
    return (
      <div className="ml-auto max-w-[85%] rounded-[var(--radius-card)] rounded-br-sm border border-hairline bg-surface-2 px-4 py-3 text-[15px] leading-relaxed text-pearl">
        {turn.text}
      </div>
    );
  if (turn.kind === 'transition' || turn.kind === 'closing') return <p className="text-sm italic text-pearl-3">{turn.text}</p>;
  const label = turn.kind === 'correction' ? 'Correzione' : turn.kind === 'follow_up' ? 'Approfondimento' : 'Domanda';
  return (
    <div
      className={cx(
        'max-w-[85%] rounded-[var(--radius-card)] rounded-bl-sm border px-4 py-3',
        turn.kind === 'correction' ? 'border-warn/30 bg-warn/5' : turn.kind === 'follow_up' ? 'border-ice/25 bg-ice/5' : 'border-hairline-strong bg-white/[0.03]',
      )}
    >
      <div className="mb-1 flex items-center gap-2">
        <span className={cx('eyebrow', turn.kind === 'correction' && 'text-warn')}>{label}</span>
        {tts ? (
          <button type="button" onClick={() => speak(turn.text)} className="text-pearl-3 hover:text-pearl" aria-label="Riascolta">
            <Volume2 className="size-3.5" />
          </button>
        ) : null}
      </div>
      <p className={cx('leading-relaxed text-pearl', turn.kind === 'question' ? 'font-serif text-xl' : 'text-[15px]')}>{turn.text}</p>
    </div>
  );
}

function OralResult({
  session,
  rubric,
  busy,
  onAgain,
  onBack,
}: {
  session: Session;
  rubric: Rubric | null;
  busy: boolean;
  onAgain: () => void;
  onBack: () => void;
}) {
  const report = session.report!;
  const band = BANDS[report.band];
  const prompts = new Map(session.state.transcript.filter((t) => t.kind === 'question' && t.questionId).map((t) => [t.questionId!, t.text]));
  const skipped = Math.max(0, session.state.total - report.questions.length);
  const [showTranscript, setShowTranscript] = useState(false);

  return (
    <div className="flex flex-col gap-6 animate-rise">
      <section className="panel relative overflow-hidden p-6 md:p-8">
        <div className="glow-field pointer-events-none absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <div className="eyebrow mb-2">Resoconto dell’interrogazione</div>
            <h2 className="font-serif text-4xl text-pearl">{session.state.title}</h2>
            <Badge tone={band.tone} className="mt-3">
              {band.label}
            </Badge>
            <p className="mt-3 text-[15px] leading-relaxed text-pearl-2">{report.summary}</p>
            {skipped > 0 ? (
              <p className="mt-2 text-sm text-pearl-3">
                {skipped === 1 ? 'Una domanda non è stata affrontata' : `${skipped} domande non sono state affrontate`} e conta come punto mancante.
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={busy} onClick={onAgain}>
              <RotateCcw className="size-4" aria-hidden /> Ripeti
            </Button>
            {rubric ? (
              <LinkButton href={`/argomenti/${rubric.topicId}`}>
                <BookOpen className="size-4" aria-hidden /> Ripassa l’argomento
              </LinkButton>
            ) : null}
            <Button variant="ghost" onClick={onBack}>
              Altre interrogazioni
            </Button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <ListPanel title="Punti che hai toccato" tone="ok" items={report.strengths} empty="Nessun punto chiave riconosciuto." />
        <ListPanel title="Punti da aggiungere" tone="warn" items={report.gaps} empty="Hai coperto tutti i punti chiave." />
        <ListPanel title="Imprecisioni" tone="critical" items={report.inaccuracies} empty="Nessuna imprecisione segnalata." />
      </div>

      <Panel title="Domanda per domanda" eyebrow="Dettaglio">
        {report.questions.length === 0 ? (
          <EmptyState title="Nessuna risposta da valutare">Hai chiuso l’interrogazione prima di rispondere.</EmptyState>
        ) : (
          <ol className="flex flex-col gap-5">
            {report.questions.map((q, i) => (
              <li key={q.questionId} className="flex flex-col gap-2">
                <p className="font-serif text-lg text-pearl">
                  {i + 1}. {prompts.get(q.questionId) ?? 'Domanda'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {q.covered.map((c) => (
                    <Badge key={c.id} tone="ok">
                      {c.text}
                    </Badge>
                  ))}
                  {q.missing.map((m) => (
                    <Badge key={m.id} tone="warn" title="Punto mancante">
                      {m.text}
                    </Badge>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-hairline pt-4">
          <Button variant="ghost" size="sm" onClick={() => setShowTranscript((v) => !v)}>
            {showTranscript ? 'Nascondi la trascrizione' : 'Rivedi la trascrizione'}
          </Button>
          {rubric ? (
            <Link href={`/quiz?topic=${rubric.topicId}`} className="text-sm text-ice hover:underline">
              Fai un quiz su {rubric.topicTitle.toLowerCase()}
            </Link>
          ) : null}
        </div>
        {showTranscript ? (
          <div className="mt-4 flex flex-col gap-3">
            {session.state.transcript.map((t, i) => (
              <TurnView key={i} turn={t} tts={false} />
            ))}
          </div>
        ) : null}
      </Panel>

      <Notice>
        Resoconto generato localmente confrontando le tue parole con i punti chiave della griglia (bozza in attesa di revisione medica). Non è un voto d’esame e può
        non riconoscere formulazioni corrette ma insolite.
      </Notice>
    </div>
  );
}

function ListPanel({ title, tone, items, empty }: { title: string; tone: 'ok' | 'warn' | 'critical'; items: string[]; empty: string }) {
  const dot = tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-critical';
  return (
    <Panel title={title}>
      {items.length === 0 ? (
        <p className="text-sm text-pearl-3">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((it, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-pearl-2">
              <span className={cx('mt-2 size-1.5 shrink-0 rounded-full', dot)} aria-hidden />
              {it}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
