'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  BellRing,
  Check,
  ClipboardList,
  FlaskConical,
  Hourglass,
  Info,
  Mic,
  MicOff,
  Pill,
  ScanLine,
  Send,
  Stethoscope,
  TriangleAlert,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Debrief, SimAction, SimEvent, Vitals } from '@medstudy/sim';
import type { DebriefExtras, PublicScenario, PublicSimState } from '@/server/sim';
import { api, errorMessage } from '@/lib/api';
import type { ReviewMark } from '@/lib/review';
import { speak, stopSpeaking, useDictation } from '@/lib/speech';
import { BedsideMonitor, enableMonitorSound } from '@/components/hospital/BedsideMonitor';
import { CaseDebrief } from '@/components/hospital/CaseDebrief';
import { fmtMin } from '@/components/hospital/CaseTimeline';
import { EcgDialog } from '@/components/hospital/EcgDialog';
import { SourceList } from '@/components/SourceList';
import { Badge, Button, EducationalOnly, Notice, ReviewBadge, cx, inputClass } from '@/components/ui';

export interface CaseSession {
  id: string;
  state: PublicSimState;
  debrief: Debrief | null;
  extras: DebriefExtras | null;
}

interface ActResponse {
  state: PublicSimState;
  events: SimEvent[];
  debrief: Debrief | null;
  extras: DebriefExtras | null;
}

type Pane = 'diary' | 'actions' | 'results';
type Tab = 'exam' | 'tests' | 'therapy' | 'diagnosis';
type Result = PublicSimState['results'][number];

let NONCE = 0;
const nonce = () => ++NONCE;

const noop = () => () => {};
const useTts = () => useSyncExternalStore(noop, () => 'speechSynthesis' in window, () => false);

function vitalsDelta(a: Vitals, b: Vitals): Partial<Vitals> | null {
  const out: Partial<Vitals> = {};
  for (const k of Object.keys(b) as (keyof Vitals)[]) if (Math.abs(b[k] - a[k]) >= 0.5) out[k] = b[k] - a[k];
  return Object.keys(out).length ? out : null;
}

/** What the student should cover when taking the history (generic structure, not this case's answers). */
const HISTORY_GUIDE = [
  ['Il sintomo principale', 'esordio, durata, caratteristiche, sede, cosa lo peggiora o lo migliora, intensità'],
  ['Sintomi associati', 'quelli che orientano verso un apparato o una causa'],
  ['Anamnesi', 'episodi simili, malattie note, fattori di rischio cardiovascolare, familiarità'],
  ['Farmaci e allergie', 'terapia in corso e se viene davvero assunta, farmaci da banco, allergie'],
  ['Le cause da non perdere', 'domande che le escludono o le rendono probabili'],
] as const;

const KIND_ICON = { ecg: Activity, lab: FlaskConical, imaging: ScanLine, bedside: Stethoscope } as const;

export function HospitalCase({
  scenario,
  review,
  slug,
  initial,
  resumeId,
}: {
  scenario: PublicScenario;
  /** Where the case stands with the medical reviewers. */
  review: ReviewMark | null;
  slug: string;
  initial: CaseSession | null;
  resumeId: string | null;
}) {
  const [session, setSession] = useState<CaseSession | null>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pane, setPane] = useState<Pane>('diary');
  const [tab, setTab] = useState<Tab>('exam');
  const [question, setQuestion] = useState('');
  const [voice, setVoice] = useState(false);
  const [sound, setSound] = useState(false);
  const [delta, setDelta] = useState<{ key: number; values: Partial<Vitals> } | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [ecgOpen, setEcgOpen] = useState<string | null>(null);
  const [confirmTreat, setConfirmTreat] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const tts = useTts();
  const dictation = useDictation((text) => setQuestion((q) => (q ? `${q} ${text}` : text).slice(0, 300)));
  const diaryRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const logLength = session?.state.log.length ?? 0;
  useEffect(() => {
    const el = diaryRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [logLength]);

  useEffect(
    () => () => {
      stopSpeaking();
      enableMonitorSound(false);
    },
    [],
  );

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ sessionId: string; state: PublicSimState }>('/sim', { body: { scenarioId: scenario.id } });
      setSession({ id: r.sessionId, state: r.state, debrief: null, extras: null });
      setPane('diary');
      setFresh([]);
      setDelta(null);
      window.history.replaceState(null, '', `/ospedale/${slug}?session=${r.sessionId}`);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const act = async (action: SimAction) => {
    if (!session || busy || session.state.status !== 'running') return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<ActResponse>(`/sim/${session.id}/act`, { body: { action } });
      const changed = vitalsDelta(session.state.vitals, r.state.vitals);
      if (changed) setDelta({ key: nonce(), values: changed });
      setFresh(r.events.filter((e) => e.kind === 'result' && e.ref).map((e) => e.ref!.replace('order:', '')));
      setSession({ id: session.id, state: r.state, debrief: r.debrief, extras: r.extras });
      setConfirmTreat(null);
      if (voice) {
        const said = r.events.filter((e) => e.kind === 'patient').map((e) => e.text);
        if (said.length) speak(said.join(' '));
      }
      if (r.debrief) {
        enableMonitorSound(false);
        setSound(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const ask = (e?: FormEvent) => {
    e?.preventDefault();
    const text = question.trim();
    if (!text) return;
    if (dictation.listening) dictation.stop();
    setQuestion('');
    void act({ type: 'ask', text });
    inputRef.current?.focus();
  };

  /* ───────────────────────────── Briefing ───────────────────────────── */

  if (!session)
    return (
      <Briefing scenario={scenario} review={review} slug={slug} resumeId={resumeId} busy={busy} error={error} onStart={start} />
    );

  const st = session.state;
  const running = st.status === 'running';
  const done = new Set(st.done);
  const ecg = st.results.find((r) => r.id === ecgOpen);

  /* ───────────────────────────── Debrief ────────────────────────────── */

  if (session.debrief && session.extras)
    return (
      <div className="flex flex-col gap-6">
        <BackLink />
        <CaseDebrief
          scenario={scenario}
          state={st}
          debrief={session.debrief}
          extras={session.extras}
          onRestart={start}
          restarting={busy}
        />
        <details className="panel group p-5">
          <summary className="cursor-pointer list-none text-lg font-medium text-pearl marker:hidden">
            Rivedi il diario del caso <span className="text-sm text-pearl-3">({st.log.length} voci)</span>
          </summary>
          <div className="mt-4 max-h-[32rem] overflow-y-auto pr-1 scrollbar-thin">
            <Diary log={st.log} />
          </div>
        </details>
        {error ? <Notice tone="warn">{error}</Notice> : null}
        <EducationalOnly />
      </div>
    );

  /* ───────────────────────────── Case room ──────────────────────────── */

  const monitorProfile = st.results.find((r) => r.kind === 'ecg')?.ecgProfile ?? 'normal';

  return (
    <div className="flex flex-col gap-4">
      <CaseBar
        scenario={scenario}
        review={review}
        minute={st.minute}
        running={running}
        busy={busy}
        sound={sound}
        voice={voice}
        tts={tts}
        confirmEnd={confirmEnd}
        onWait={(minutes) => act({ type: 'wait', minutes })}
        onSound={() => {
          enableMonitorSound(!sound);
          setSound(!sound);
        }}
        onVoice={() => {
          if (voice) stopSpeaking();
          setVoice(!voice);
        }}
        onEnd={() => {
          if (!confirmEnd) setConfirmEnd(true);
          else {
            setConfirmEnd(false);
            void act({ type: 'end' });
          }
        }}
        onCancelEnd={() => setConfirmEnd(false)}
      />
      {error ? <Notice tone="warn">{error}</Notice> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <BedsideMonitor vitals={st.vitals} rhythm={st.rhythm} profile={monitorProfile} sound={sound} delta={delta} frozen={!running} />

          <div role="tablist" aria-label="Sezioni del caso" className="grid grid-cols-3 gap-1 rounded-[var(--radius-card)] border border-hairline bg-surface p-1 lg:hidden">
            {(
              [
                ['diary', 'Paziente'],
                ['actions', 'Azioni'],
                ['results', 'Referti'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={pane === id}
                onClick={() => setPane(id)}
                className={cx(
                  'relative rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors',
                  pane === id ? 'bg-surface-3 text-pearl' : 'text-pearl-3 hover:text-pearl',
                )}
              >
                {label}
                {id === 'results' && fresh.length && pane !== 'results' ? (
                  <span className="absolute top-1.5 right-2 size-2 rounded-full bg-ice" aria-label="nuovi referti" />
                ) : null}
              </button>
            ))}
          </div>

          <section className={cx('panel flex flex-col overflow-hidden', pane !== 'diary' && 'hidden lg:flex')} aria-label="Dialogo e diario clinico">
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-3 text-pearl-2" aria-hidden>
                  <UserRound className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-pearl">{scenario.patient.label}</div>
                  <div className="truncate text-xs text-pearl-3">Diario clinico · ogni domanda costa {fmtMin(scenario.minutesPerQuestion * 60)} secondi</div>
                </div>
              </div>
            </div>
            <div ref={diaryRef} className="h-[24rem] overflow-y-auto px-4 py-4 scrollbar-thin sm:h-[28rem]" aria-live="polite">
              <Diary log={st.log} />
              {busy ? (
                <div className="mt-3 flex items-center gap-2 text-xs text-pearl-3">
                  <span className="size-1.5 animate-pulse rounded-full bg-ice" aria-hidden /> Il tempo scorre…
                </div>
              ) : null}
            </div>
            <form onSubmit={ask} className="flex flex-col gap-2 border-t border-hairline p-3">
              {!st.history.length && running ? (
                <button
                  type="button"
                  onClick={() => setQuestion('Buongiorno, sono il medico di turno. Che cosa le è successo?')}
                  className="self-start rounded-full border border-hairline-strong px-3 py-1 text-xs text-pearl-2 hover:border-ice/50 hover:text-pearl"
                >
                  Presentati e chiedi che cosa è successo
                </button>
              ) : null}
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  value={dictation.listening && dictation.interim ? `${question} ${dictation.interim}`.trim() : question}
                  onChange={(e) => setQuestion(e.target.value.slice(0, 300))}
                  placeholder={running ? 'Chiedi al paziente…' : 'Il caso è chiuso'}
                  disabled={!running}
                  aria-label="Domanda al paziente"
                  className={cx(inputClass, 'h-10')}
                />
                {dictation.supported ? (
                  <Button
                    type="button"
                    variant={dictation.listening ? 'danger' : 'ghost'}
                    className="w-10 shrink-0 px-0"
                    onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
                    disabled={!running}
                    aria-label={dictation.listening ? 'Ferma la dettatura' : 'Detta la domanda'}
                    title="Dettatura con il riconoscimento vocale del browser"
                  >
                    {dictation.listening ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
                  </Button>
                ) : null}
                <Button type="submit" variant="primary" className="w-10 shrink-0 px-0" disabled={!running || !question.trim()} loading={busy} aria-label="Invia la domanda">
                  {busy ? null : <Send className="size-4" aria-hidden />}
                </Button>
              </div>
              {dictation.error ? <p className="text-xs text-critical">{dictation.error}</p> : null}
              <details className="text-xs text-pearl-3">
                <summary className="cursor-pointer select-none hover:text-pearl-2">Traccia per l’anamnesi</summary>
                <dl className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {HISTORY_GUIDE.map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-pearl-2">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2">
                  Il paziente risponde solo con quello che c’è nella sua scheda: se una domanda non trova risposta, prova a formularla in modo più
                  semplice e diretto.
                </p>
              </details>
            </form>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section className={cx('panel overflow-hidden', pane !== 'actions' && 'hidden lg:block')} aria-label="Azioni">
            <div role="tablist" aria-label="Tipo di azione" className="grid grid-cols-4 border-b border-hairline">
              {(
                [
                  ['exam', 'Esame', Stethoscope],
                  ['tests', 'Esami', FlaskConical],
                  ['therapy', 'Terapia', Pill],
                  ['diagnosis', 'Diagnosi', ClipboardList],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cx(
                    'flex flex-col items-center gap-1 border-b-2 px-2 py-2.5 text-xs transition-colors',
                    tab === id ? 'border-ice text-pearl' : 'border-transparent text-pearl-3 hover:text-pearl-2',
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
            <div className="max-h-[34rem] overflow-y-auto p-2 scrollbar-thin" role="tabpanel">
              {tab === 'exam' ? (
                <ul className="flex flex-col">
                  {scenario.exam.map((item) => {
                    const finding = st.findings.find((f) => f.id === item.id);
                    return (
                      <li key={item.id}>
                        <ActionRow
                          label={item.label}
                          cost={`${fmtMin(item.minutes)} min`}
                          done={!!finding}
                          disabled={!running || busy || !!finding}
                          onClick={() => act({ type: 'examine', itemId: item.id })}
                        >
                          {finding ? <span className="mt-1 block text-xs leading-relaxed text-pearl-2">{finding.finding}</span> : null}
                        </ActionRow>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {tab === 'tests' ? (
                <ul className="flex flex-col">
                  {scenario.investigations.map((inv) => {
                    const Icon = KIND_ICON[inv.kind];
                    const pending = st.pending.find((p) => p.id === inv.id);
                    const result = st.results.find((r) => r.id === inv.id);
                    const repeatable = inv.kind === 'ecg';
                    const ordered = done.has(`order:${inv.id}`);
                    return (
                      <li key={inv.id}>
                        <ActionRow
                          icon={<Icon className="size-4" aria-hidden />}
                          label={ordered && repeatable ? `Ripeti: ${inv.label}` : inv.label}
                          cost={`${fmtMin(inv.minutes)} min`}
                          done={ordered && !repeatable}
                          disabled={!running || busy || (ordered && !repeatable)}
                          onClick={() => act({ type: 'order', investigationId: inv.id })}
                        >
                          <span className="mt-0.5 block text-xs text-pearl-3">
                            {pending ? (
                              <span className="inline-flex items-center gap-1 text-warn">
                                <Hourglass className="size-3" aria-hidden /> In corso · pronto al minuto {fmtMin(pending.readyAt)}
                              </span>
                            ) : result ? (
                              <button type="button" onClick={() => (inv.kind === 'ecg' ? setEcgOpen(inv.id) : setPane('results'))} className="text-ice hover:underline">
                                Referto disponibile (minuto {fmtMin(result.at)})
                              </button>
                            ) : inv.resultAfter ? (
                              `Risultato dopo circa ${fmtMin(inv.resultAfter)} minuti`
                            ) : (
                              'Risultato subito'
                            )}
                          </span>
                        </ActionRow>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {tab === 'therapy' ? (
                <ul className="flex flex-col">
                  {scenario.treatments.map((tr) => {
                    const given = done.has(`treat:${tr.id}`);
                    const open = confirmTreat === tr.id;
                    return (
                      <li key={tr.id} className={cx('rounded-[var(--radius-control)]', open && 'bg-white/[0.04]')}>
                        <ActionRow
                          label={tr.label}
                          cost={`${fmtMin(tr.minutes)} min`}
                          done={given}
                          disabled={!running || busy || given}
                          onClick={() => setConfirmTreat(open ? null : tr.id)}
                          badge={tr.ends ? <Badge tone="warn">chiude il caso</Badge> : null}
                          expanded={open}
                        />
                        {open ? (
                          <div className="px-3 pb-3 animate-fade-in">
                            <p className="text-xs leading-relaxed text-pearl-2">{tr.detail}</p>
                            <div className="mt-2.5 flex gap-2">
                              <Button size="sm" variant="primary" onClick={() => act({ type: 'treat', treatmentId: tr.id })} loading={busy}>
                                Conferma
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setConfirmTreat(null)}>
                                Annulla
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {tab === 'diagnosis' ? (
                <div className="flex flex-col gap-2 p-1">
                  <p className="px-2 pt-1 text-xs leading-relaxed text-pearl-3">
                    Aggiungi le ipotesi al differenziale e scegli una diagnosi di lavoro. Ragionare non fa scorrere l’orologio; puoi cambiare la diagnosi di
                    lavoro in ogni momento.
                  </p>
                  <ul className="flex flex-col">
                    {scenario.diagnoses.map((dx) => {
                      const inDd = st.differential.includes(dx.id);
                      const working = st.diagnosis === dx.id;
                      return (
                        <li key={dx.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-2 hover:bg-white/[0.03]">
                          <span className={cx('min-w-0 flex-1 text-sm', working ? 'text-ice' : 'text-pearl')}>{dx.label}</span>
                          <span className="flex shrink-0 gap-1.5">
                            <Button
                              size="sm"
                              variant={inDd ? 'secondary' : 'ghost'}
                              disabled={!running || busy || inDd}
                              onClick={() => act({ type: 'differential', diagnosisIds: [dx.id] })}
                              className="h-7 px-2 text-xs"
                            >
                              {inDd ? <Check className="size-3.5" aria-hidden /> : null}
                              {inDd ? 'Nel differenziale' : 'Differenziale'}
                            </Button>
                            <Button
                              size="sm"
                              variant={working ? 'primary' : 'ghost'}
                              disabled={!running || busy || working}
                              onClick={() => act({ type: 'diagnose', diagnosisId: dx.id })}
                              className="h-7 px-2 text-xs"
                            >
                              {working ? 'Diagnosi di lavoro' : 'Scegli'}
                            </Button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          </section>

          <section className={cx('panel p-4', pane !== 'results' && 'hidden lg:block')} aria-label="Referti e cartella">
            <Results st={st} fresh={fresh} scenario={scenario} onOpenEcg={setEcgOpen} />
          </section>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-hairline pt-4">
        <p className="text-xs leading-relaxed text-pearl-3">{scenario.disclaimer}</p>
        <SourceList sources={scenario.sources} />
      </div>

      {ecg?.ecgProfile ? (
        <EcgDialog
          open
          onClose={() => setEcgOpen(null)}
          title={ecg.label}
          subtitle={`Acquisito al minuto ${fmtMin(ecg.at)} · FC ${Math.round(ecg.hr)}/min · il referto è nel debriefing`}
          profile={ecg.ecgProfile}
          hr={ecg.hr}
          rhythm={ecg.rhythm}
        />
      ) : null}
    </div>
  );
}

/* ───────────────────────────── Pieces ───────────────────────────── */

function BackLink() {
  return (
    <Link href="/ospedale" className="inline-flex items-center gap-1.5 self-start text-sm text-pearl-3 hover:text-pearl">
      <ArrowLeft className="size-4" aria-hidden /> Ospedale virtuale
    </Link>
  );
}

function Briefing({
  scenario,
  review,
  slug,
  resumeId,
  busy,
  error,
  onStart,
}: {
  scenario: PublicScenario;
  review: ReviewMark | null;
  slug: string;
  resumeId: string | null;
  busy: boolean;
  error: string | null;
  onStart: () => void;
}) {
  const steps = [
    ['Il tempo è clinico', 'Ogni domanda, manovra, esame o terapia fa avanzare l’orologio del caso. Il paziente non aspetta.'],
    ['Il paziente risponde dalla sua scheda', 'Puoi chiedere a parole tue: risponde solo con quello che il caso prevede, senza inventare.'],
    ['Leggi tu l’ECG', 'Il tracciato a 12 derivazioni è sintetico e senza referto: l’interpretazione è il tuo compito.'],
    ['Debriefing con le fonti', 'Alla fine ogni scelta è confrontata con le raccomandazioni citate, con i tempi e i collegamenti per ripassare.'],
  ];
  return (
    <div className="flex flex-col gap-6">
      <BackLink />
      <section className="panel hero-aurora relative overflow-hidden p-6 sm:p-8 animate-rise">
        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow">Pronto soccorso · caso clinico simulato</span>
          <ReviewBadge mark={review} signed />
        </div>
        <h1 className="mt-3 max-w-3xl font-serif text-4xl leading-tight text-pearl sm:text-5xl">{scenario.title}</h1>
        <p className="mt-2 text-lg text-pearl-2">{scenario.subtitle}</p>
        <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-pearl-2">{scenario.setting}</p>
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="card-raised px-4 py-3">
            <div className="eyebrow">Paziente</div>
            <div className="mt-1 text-sm text-pearl">{scenario.patient.label}</div>
          </div>
          <div className="card-raised px-4 py-3">
            <div className="eyebrow">Motivo dell’accesso</div>
            <div className="mt-1 text-sm text-pearl">{scenario.patient.chiefComplaint}</div>
          </div>
          <div className="card-raised px-4 py-3">
            <div className="eyebrow">Tempo del caso</div>
            <div className="mt-1 text-sm text-pearl">{scenario.timeLimit} minuti di gioco</div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="primary" size="lg" onClick={onStart} loading={busy}>
            Entra in sala
          </Button>
          {resumeId ? (
            <a href={`/ospedale/${slug}?session=${resumeId}`} className="text-sm text-ice hover:underline">
              Riprendi il caso lasciato a metà
            </a>
          ) : null}
        </div>
        {error ? <Notice tone="warn" className="mt-4">{error}</Notice> : null}
      </section>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([title, text], i) => (
          <li key={title} className="card px-4 py-4">
            <div className="tabular text-xs text-ice">0{i + 1}</div>
            <div className="mt-1 font-medium text-pearl">{title}</div>
            <p className="mt-1 text-sm leading-relaxed text-pearl-3">{text}</p>
          </li>
        ))}
      </ol>
      <Notice tone="warn">{scenario.disclaimer}</Notice>
      <SourceList sources={scenario.sources} />
    </div>
  );
}

function CaseBar({
  scenario,
  review,
  minute,
  running,
  busy,
  sound,
  voice,
  tts,
  confirmEnd,
  onWait,
  onSound,
  onVoice,
  onEnd,
  onCancelEnd,
}: {
  scenario: PublicScenario;
  review: ReviewMark | null;
  minute: number;
  running: boolean;
  busy: boolean;
  sound: boolean;
  voice: boolean;
  tts: boolean;
  confirmEnd: boolean;
  onWait: (m: number) => void;
  onSound: () => void;
  onVoice: () => void;
  onEnd: () => void;
  onCancelEnd: () => void;
}) {
  const pct = Math.min(100, (minute / scenario.timeLimit) * 100);
  return (
    <div className="panel flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <BackLinkCompact />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-pearl">{scenario.title}</span>
            <ReviewBadge mark={review} short className="shrink-0" />
          </div>
          <div className="truncate text-xs text-pearl-3">{scenario.patient.chiefComplaint}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-[9.5rem] flex-col gap-1" aria-label={`Minuto ${fmtMin(minute)} di ${scenario.timeLimit}`}>
          <div className="flex items-baseline gap-1.5">
            <span className="eyebrow">Minuto</span>
            <span className="tabular text-xl font-medium text-pearl">{fmtMin(minute)}</span>
            <span className="tabular text-xs text-pearl-3">/ {scenario.timeLimit}</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-white/5">
            <div className="h-full rounded-full bg-ice transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Attendi">
          <span className="mr-1 text-xs text-pearl-3">Attendi</span>
          {[1, 5, 10].map((m) => (
            <Button key={m} size="sm" variant="secondary" className="h-8 px-2.5" disabled={!running || busy} onClick={() => onWait(m)}>
              {m}′
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={sound ? 'secondary' : 'ghost'}
            onClick={onSound}
            disabled={!running}
            aria-pressed={sound}
            title="Il bip del saturimetro: il tono scende quando la saturazione cala"
          >
            {sound ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            <span className="hidden sm:inline">Monitor</span>
          </Button>
          {tts ? (
            <Button size="sm" variant={voice ? 'secondary' : 'ghost'} onClick={onVoice} aria-pressed={voice} title="Il paziente risponde a voce (sintesi vocale del browser)">
              <UserRound className="size-4" aria-hidden />
              <span className="hidden sm:inline">Voce</span>
            </Button>
          ) : null}
        </div>
        {confirmEnd ? (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-pearl-2">Chiudere il caso?</span>
            <Button size="sm" variant="danger" onClick={onEnd} disabled={busy}>
              Sì, vai al debriefing
            </Button>
            <Button size="sm" variant="ghost" onClick={onCancelEnd}>
              No
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" onClick={onEnd} disabled={!running || busy}>
            Termina
          </Button>
        )}
      </div>
    </div>
  );
}

function BackLinkCompact() {
  return (
    <Link href="/ospedale" className="grid size-8 shrink-0 place-items-center rounded-full border border-hairline text-pearl-3 hover:text-pearl" aria-label="Torna all’ospedale virtuale">
      <ArrowLeft className="size-4" aria-hidden />
    </Link>
  );
}

function ActionRow({
  label,
  cost,
  done,
  disabled,
  onClick,
  icon,
  badge,
  expanded,
  children,
}: {
  label: string;
  cost: string;
  done?: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon?: ReactNode;
  badge?: ReactNode;
  expanded?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={cx('rounded-[var(--radius-control)] transition-colors', !disabled && 'hover:bg-white/5')}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-expanded={expanded}
        className={cx(
          'flex w-full items-start gap-3 px-3 py-2.5 text-left',
          disabled && !done && 'opacity-50',
          disabled && 'cursor-default',
        )}
      >
        {icon ? <span className="mt-0.5 shrink-0 text-pearl-3">{icon}</span> : null}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm text-pearl">
          {label}
          {badge}
        </span>
        <span className="tabular mt-0.5 shrink-0 text-xs text-pearl-3">
          {done ? (
            <span className="inline-flex items-center gap-1 text-ok">
              <Check className="size-3.5" aria-hidden /> fatto
            </span>
          ) : (
            cost
          )}
        </span>
      </button>
      {children ? <div className={cx('-mt-2 pr-3 pb-2.5', icon ? 'pl-10' : 'pl-3')}>{children}</div> : null}
    </div>
  );
}

const DIARY_STYLE: Record<SimEvent['kind'], { label: string; Icon: typeof Info; cls: string }> = {
  student: { label: 'Tu', Icon: Info, cls: '' },
  patient: { label: 'Paziente', Icon: UserRound, cls: '' },
  finding: { label: 'Esame obiettivo', Icon: Stethoscope, cls: 'border-ice/25 bg-ice/[0.05]' },
  result: { label: 'Referto', Icon: FlaskConical, cls: 'border-ice/25 bg-ice/[0.05]' },
  treatment: { label: 'Terapia', Icon: Pill, cls: 'border-hairline-strong bg-white/[0.04]' },
  monitor: { label: 'Monitor', Icon: BellRing, cls: 'border-warn/30 bg-warn/[0.06]' },
  warning: { label: 'Attenzione', Icon: TriangleAlert, cls: 'border-warn/30 bg-warn/[0.06]' },
  info: { label: 'Nota', Icon: Info, cls: 'border-hairline bg-transparent' },
  end: { label: 'Fine', Icon: Info, cls: '' },
};

function Diary({ log }: { log: SimEvent[] }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {log.map((e, i) => {
        const s = DIARY_STYLE[e.kind];
        const time = <span className="tabular text-[10px] text-pearl-3">min {fmtMin(e.minute)}</span>;
        if (e.kind === 'student')
          return (
            <li key={i} className="flex flex-col items-end gap-0.5">
              {time}
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ice/12 px-3.5 py-2 text-sm leading-relaxed text-pearl">{e.text}</p>
            </li>
          );
        if (e.kind === 'patient')
          return (
            <li key={i} className="flex flex-col items-start gap-0.5">
              <span className="flex items-center gap-1.5">
                <span className="text-[10px] tracking-wider text-pearl-3 uppercase">Paziente</span>
                {time}
              </span>
              <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-surface-3 px-3.5 py-2 text-sm leading-relaxed text-pearl">{e.text}</p>
            </li>
          );
        if (e.kind === 'end')
          return (
            <li key={i} className="my-2 flex items-center gap-3 text-xs text-pearl-3">
              <span className="h-px flex-1 bg-hairline-strong" aria-hidden />
              {e.text}
              <span className="h-px flex-1 bg-hairline-strong" aria-hidden />
            </li>
          );
        return (
          <li key={i} className={cx('rounded-[var(--radius-card)] border px-3 py-2', s.cls)}>
            <div className="mb-0.5 flex items-center gap-1.5 text-[10px] tracking-wider text-pearl-3 uppercase">
              <s.Icon className={cx('size-3', e.kind === 'monitor' || e.kind === 'warning' ? 'text-warn' : 'text-ice')} aria-hidden />
              {s.label} · <span className="tabular normal-case">min {fmtMin(e.minute)}</span>
            </div>
            <p className="text-sm leading-relaxed text-pearl-2">{e.text}</p>
          </li>
        );
      })}
    </ol>
  );
}

function Results({
  st,
  fresh,
  scenario,
  onOpenEcg,
}: {
  st: PublicSimState;
  fresh: string[];
  scenario: PublicScenario;
  onOpenEcg: (id: string) => void;
}) {
  const results = [...st.results].sort((a, b) => b.at - a.at);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-medium text-pearl">Referti</h2>
        {!results.length && !st.pending.length ? (
          <p className="mt-1 text-sm text-pearl-3">Nessun esame ancora. Gli esami si richiedono dalla scheda Esami.</p>
        ) : null}
      </div>
      {st.pending.length ? (
        <ul className="flex flex-col gap-2">
          {st.pending.map((p) => {
            const inv = scenario.investigations.find((i) => i.id === p.id)!;
            const orderedAt = p.readyAt - inv.resultAfter;
            const pct = Math.min(100, Math.max(0, ((st.minute - orderedAt) / Math.max(1, inv.resultAfter)) * 100));
            return (
              <li key={p.id} className="card-raised px-3 py-2.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-pearl">{inv.label}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-warn">
                    <Hourglass className="size-3" aria-hidden /> minuto {fmtMin(p.readyAt)}
                  </span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/5">
                  <div className="h-full rounded-full bg-warn/70" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {results.length ? (
        <ul className="flex flex-col gap-3">
          {results.map((r) => (
            <ResultCard key={r.id} r={r} fresh={fresh.includes(r.id)} onOpenEcg={onOpenEcg} />
          ))}
        </ul>
      ) : null}

      {st.history.length || st.findings.length ? (
        <details className="border-t border-hairline pt-3" open>
          <summary className="cursor-pointer text-sm font-medium text-pearl select-none">Cartella clinica</summary>
          {st.history.length ? (
            <>
              <div className="eyebrow mt-3 mb-1.5">Anamnesi raccolta</div>
              <ul className="flex flex-col gap-1 text-sm text-pearl-2">
                {st.history.map((h) => (
                  <li key={h.id} className="flex gap-2">
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-ice" aria-hidden />
                    {h.label}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {st.findings.length ? (
            <>
              <div className="eyebrow mt-3 mb-1.5">Esame obiettivo</div>
              <dl className="flex flex-col gap-1.5 text-sm">
                {st.findings.map((f) => (
                  <div key={f.id}>
                    <dt className="text-pearl">{f.label}</dt>
                    <dd className="text-pearl-2">{f.finding}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}
        </details>
      ) : null}
    </div>
  );
}

function ResultCard({ r, fresh, onOpenEcg }: { r: Result; fresh: boolean; onOpenEcg: (id: string) => void }) {
  const Icon = KIND_ICON[r.kind];
  return (
    <li className={cx('card-raised px-3 py-3', fresh && 'border-ice/40')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="size-4 shrink-0 text-ice" aria-hidden />
          <span className="text-sm font-medium text-pearl">{r.label}</span>
          {fresh ? <Badge tone="ice">Nuovo</Badge> : null}
        </div>
        <span className="tabular shrink-0 text-xs text-pearl-3">min {fmtMin(r.at)}</span>
      </div>
      {r.kind === 'ecg' && r.ecgProfile ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-pearl-3">12 derivazioni · FC {Math.round(r.hr)}/min · da interpretare</span>
          <Button size="sm" variant="secondary" onClick={() => onOpenEcg(r.id)}>
            <Activity className="size-4" aria-hidden /> Apri il tracciato
          </Button>
        </div>
      ) : r.values.length ? (
        <table className="mt-2 w-full text-xs">
          <caption className="sr-only">{r.label}</caption>
          <thead>
            <tr className="text-left text-pearl-3">
              <th className="py-1 font-normal">Esame</th>
              <th className="py-1 text-right font-normal">Valore</th>
              <th className="py-1 pl-3 font-normal">Riferimento</th>
            </tr>
          </thead>
          <tbody>
            {r.values.map((v) => (
              <tr key={v.name} className="border-t border-hairline">
                <td className="py-1.5 text-pearl-2">{v.name}</td>
                <td className="tabular py-1.5 text-right text-pearl">
                  <span className="inline-flex items-center gap-1">
                    {v.flag === 'H' ? <ArrowUp className="size-3 text-warn" aria-label="alto" /> : v.flag === 'L' ? <ArrowDown className="size-3 text-warn" aria-label="basso" /> : null}
                    {v.value} <span className="text-pearl-3">{v.unit}</span>
                  </span>
                </td>
                <td className="tabular py-1.5 pl-3 text-pearl-3">{v.reference}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-1.5 text-sm leading-relaxed text-pearl-2">{r.result.charAt(0).toUpperCase() + r.result.slice(1)}</p>
      )}
    </li>
  );
}
