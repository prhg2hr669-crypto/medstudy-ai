'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Focus, LoaderCircle, RotateCcw, Search, Tags, Target, Trophy, X } from 'lucide-react';
import { ANATOMY_STRUCTURES, LAYER_LABELS, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import { api } from '@/lib/api';
import type { ReviewMark } from '@/lib/review';
import { StructureInfo } from '@/components/heart/StructureInfo';
import { VIEW_LABELS, type AnatomyLayer, type SceneFlash, type SceneView, type ViewName } from '@/components/heart/views';
import { Button, PageHeader, PrototypeBadge, ReviewSummary, cx, inputClass } from '@/components/ui';

const HeartScene = dynamic(() => import('@/components/heart/HeartScene'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-pearl-3">
      <LoaderCircle className="size-4 animate-spin" aria-hidden /> Carico il cuore 3D…
    </div>
  ),
});

const LAYERS = Object.keys(LAYER_LABELS) as AnatomyLayer[];
const ROUND = 8;
/** Request ids for camera moves and flashes (any increasing number will do). */
let NONCE = 1;
const nonce = () => ++NONCE;
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

interface Quiz {
  targets: string[];
  index: number;
  attempts: number;
  /** Last wrong pick, to tell the student what they clicked. */
  wrong: string | null;
  revealed: boolean;
  results: { id: string; found: boolean; attempts: number }[];
}

export function AnatomyExplorer({ initialStructure, marks }: { initialStructure: string | null; marks: Record<string, ReviewMark> }) {
  const [selected, setSelected] = useState<string | null>(initialStructure);
  const [view, setView] = useState<SceneView | null>(initialStructure ? { focus: initialStructure, nonce: 1 } : null);
  const [hidden, setHidden] = useState<ReadonlySet<AnatomyLayer>>(new Set());
  const [isolated, setIsolated] = useState<string[] | null>(null);
  const [ghost, setGhost] = useState(false);
  const [allLabels, setAllLabels] = useState(false);
  const [query, setQuery] = useState('');
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [flash, setFlash] = useState<SceneFlash | null>(null);

  const groups = useMemo(() => {
    const q = norm(query.trim());
    return LAYERS.map((layer) => ({
      layer,
      items: ANATOMY_STRUCTURES.filter(
        (s) => s.layer === layer && (!q || [s.names.it, s.names.en, s.names.la].some((n) => norm(n).includes(q))),
      ),
    })).filter((g) => g.items.length);
  }, [query]);

  const select = (id: string | null, focus = true) => {
    setSelected(id);
    if (!id) return;
    const layer = STRUCTURE_BY_ID.get(id)!.layer;
    if (hidden.has(layer)) setHidden((h) => new Set([...h].filter((l) => l !== layer)));
    if (isolated && !isolated.includes(id)) setIsolated(null);
    if (focus) setView({ focus: id, nonce: nonce() });
  };

  const toggleLayer = (layer: AnatomyLayer) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return next;
    });

  const startQuiz = () => {
    const pool = ANATOMY_STRUCTURES.filter((s) => !hidden.has(s.layer)).map((s) => s.id);
    const targets = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(ROUND, pool.length));
    setQuiz({ targets, index: 0, attempts: 0, wrong: null, revealed: false, results: [] });
    setSelected(null);
    setIsolated(null);
    setView({ name: 'hero', nonce: nonce() });
  };

  const record = (id: string, found: boolean, attempts: number) => {
    void api('/anatomy', { body: { structureId: id, found, attempts } }).catch(() => {
      /* the drill keeps working offline; the evidence is simply not saved */
    });
  };

  const next = () =>
    setQuiz((q) => (q ? { ...q, index: q.index + 1, attempts: 0, wrong: null, revealed: false } : q));

  const answer = (id: string | null) => {
    if (!quiz || !id || quiz.revealed) return;
    const target = quiz.targets[quiz.index]!;
    const attempts = quiz.attempts + 1;
    if (id === target) {
      setFlash({ id, tone: 'ok', nonce: nonce() });
      record(target, true, attempts);
      setQuiz({ ...quiz, attempts, wrong: null, revealed: true, results: [...quiz.results, { id: target, found: true, attempts }] });
      window.setTimeout(next, 1100);
      return;
    }
    setFlash({ id, tone: 'critical', nonce: nonce() });
    if (attempts >= 3) {
      record(target, false, attempts);
      setSelected(target);
      setView({ focus: target, nonce: nonce() });
      setQuiz({ ...quiz, attempts, wrong: id, revealed: true, results: [...quiz.results, { id: target, found: false, attempts }] });
    } else {
      setQuiz({ ...quiz, attempts, wrong: id });
    }
  };

  const target = quiz && quiz.index < quiz.targets.length ? quiz.targets[quiz.index]! : null;
  const finished = quiz && quiz.index >= quiz.targets.length;

  return (
    <>
      <PageHeader
        eyebrow="Anatomia 3D"
        title="Il cuore, struttura per struttura."
        description="Camere, valvole e muscoli papillari vengono da un atlante anatomico reale; vasi, coronarie e sistema di conduzione sono schemi dichiarati. Esplora per strati, leggi i rapporti, poi mettiti alla prova."
        actions={
          <>
            <PrototypeBadge>Atlante HRA + schemi</PrototypeBadge>
            <ReviewSummary marks={marks} many="strutture" reviewed="riviste" />
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[290px_minmax(0,1fr)_340px]">
        {/* Structure browser */}
        <section className="panel order-3 flex max-h-[min(72vh,680px)] flex-col overflow-hidden lg:order-1" aria-label="Strutture">
          <div className="border-b border-hairline p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-pearl-3" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cerca in italiano, inglese o latino"
                className={cx(inputClass, 'pl-9')}
                aria-label="Cerca una struttura"
              />
            </label>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {groups.map((g) => {
              const off = hidden.has(g.layer);
              return (
                <div key={g.layer} className="mb-2">
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className={cx('eyebrow', off && 'opacity-50')}>{LAYER_LABELS[g.layer].it}</span>
                    <button
                      type="button"
                      onClick={() => toggleLayer(g.layer)}
                      aria-pressed={!off}
                      aria-label={`${off ? 'Mostra' : 'Nascondi'} ${LAYER_LABELS[g.layer].it.toLowerCase()}`}
                      className="rounded p-1 text-pearl-3 hover:bg-white/5 hover:text-pearl"
                    >
                      {off ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                    </button>
                  </div>
                  <ul>
                    {g.items.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => (quiz && !finished ? undefined : select(s.id))}
                          disabled={!!quiz && !finished}
                          className={cx(
                            'flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                            selected === s.id ? 'bg-ice/10 text-pearl' : 'text-pearl-2 hover:bg-white/[0.04] hover:text-pearl',
                            off && 'opacity-50',
                          )}
                        >
                          <span className="min-w-0 truncate">{s.names.it}</span>
                          {s.schematic ? <span className="shrink-0 text-[10px] text-warn/80">schema</span> : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {groups.length === 0 ? <p className="px-2 py-6 text-center text-sm text-pearl-3">Nessuna struttura con questo nome.</p> : null}
          </div>
        </section>

        {/* Viewer */}
        <section className="panel order-1 overflow-hidden lg:order-2" aria-label="Cuore 3D">
          <div className="relative h-[min(72vh,680px)] min-h-[380px] bg-[radial-gradient(ellipse_at_50%_40%,rgb(88_213_232/0.07),transparent_60%)]">
            <HeartScene
              selected={quiz && !finished ? (quiz.revealed ? selected : null) : selected}
              onSelect={(id) => (quiz && !finished ? answer(id) : select(id, false))}
              hiddenLayers={hidden}
              isolated={isolated}
              ghost={ghost}
              labels={quiz && !finished ? (quiz.revealed ? 'selected' : 'none') : allLabels ? 'all' : 'selected'}
              view={view}
              flash={flash}
              className="absolute inset-0"
            />
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <ToolbarToggle on={ghost} onClick={() => setGhost((g) => !g)} label="Trasparenza" icon={<Eye className="size-3.5" aria-hidden />} />
              <ToolbarToggle
                on={allLabels}
                onClick={() => setAllLabels((l) => !l)}
                label="Tutte le etichette"
                icon={<Tags className="size-3.5" aria-hidden />}
                disabled={!!quiz && !finished}
              />
            </div>
            <div className="absolute right-3 bottom-7 flex flex-wrap justify-end gap-1">
              {(Object.keys(VIEW_LABELS) as Exclude<ViewName, 'hero'>[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  title={VIEW_LABELS[v].label}
                  aria-label={VIEW_LABELS[v].label}
                  onClick={() => setView({ name: v, nonce: nonce() })}
                  className="rounded-[var(--radius-control)] border border-hairline bg-canvas/70 px-2 py-1 text-[11px] text-pearl-2 backdrop-blur hover:border-ice/40 hover:text-pearl"
                >
                  {VIEW_LABELS[v].short}
                </button>
              ))}
              <button
                type="button"
                title="Vista iniziale"
                aria-label="Vista iniziale"
                onClick={() => setView({ name: 'hero', nonce: nonce() })}
                className="rounded-[var(--radius-control)] border border-hairline bg-canvas/70 px-2 py-1 text-pearl-2 backdrop-blur hover:border-ice/40 hover:text-pearl"
              >
                <RotateCcw className="size-3" aria-hidden />
              </button>
            </div>
            {target ? (
              <div className="absolute top-14 left-1/2 w-[min(92%,26rem)] -translate-x-1/2 rounded-[var(--radius-card)] border border-ice/35 bg-canvas/90 px-4 py-3 text-center shadow-xl backdrop-blur" aria-live="polite">
                <div className="eyebrow">
                  Trova la struttura · {quiz!.index + 1}/{quiz!.targets.length}
                </div>
                <div className="mt-1 font-serif text-2xl text-pearl">{STRUCTURE_BY_ID.get(target)!.names.it}</div>
                {quiz!.revealed ? (
                  quiz!.results.at(-1)?.found ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-sm text-ok">
                      <Check className="size-4" aria-hidden /> Trovata
                    </p>
                  ) : (
                    <div className="mt-2 flex items-center justify-center gap-3">
                      <span className="text-sm text-pearl-2">Eccola, evidenziata nel cuore.</span>
                      <Button size="sm" variant="primary" onClick={next}>
                        Avanti
                      </Button>
                    </div>
                  )
                ) : quiz!.wrong ? (
                  <p className="mt-1 text-sm text-pearl-2">
                    Hai indicato <span className="text-pearl">{STRUCTURE_BY_ID.get(quiz!.wrong)?.names.it}</span>. Riprova ({3 - quiz!.attempts}{' '}
                    {3 - quiz!.attempts === 1 ? 'tentativo' : 'tentativi'}).
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-pearl-3">Clicca la struttura nel cuore. Puoi ruotare, avvicinarti e usare la trasparenza.</p>
                )}
              </div>
            ) : null}
            {isolated ? (
              <button
                type="button"
                onClick={() => setIsolated(null)}
                className="absolute top-14 left-1/2 -translate-x-1/2 rounded-full border border-ice/40 bg-canvas/85 px-3 py-1.5 text-xs text-pearl backdrop-blur hover:bg-canvas"
              >
                Mostra tutto il cuore
              </button>
            ) : null}
          </div>
        </section>

        {/* Info / drill */}
        <aside className="order-2 flex flex-col gap-4 lg:order-3 lg:col-span-2 xl:col-span-1">
          {finished && quiz ? (
            <QuizSummary quiz={quiz} onRestart={startQuiz} onClose={() => setQuiz(null)} />
          ) : quiz ? (
            <section className="panel p-5">
              <div className="eyebrow mb-2">Allenamento in corso</div>
              <p className="text-sm text-pearl-2">
                Riconoscere le strutture da sole, senza etichette, è il modo più rapido per fissarle. Ogni risposta aggiorna lo stato degli argomenti
                collegati.
              </p>
              <div className="mt-4 flex gap-1" aria-hidden>
                {quiz.targets.map((t, i) => {
                  const r = quiz.results[i];
                  return <span key={t} className={cx('h-1.5 flex-1 rounded-full', !r ? 'bg-white/10' : r.found && r.attempts === 1 ? 'bg-ok' : r.found ? 'bg-warn' : 'bg-critical')} />;
                })}
              </div>
              <Button size="sm" variant="ghost" className="mt-4" onClick={() => setQuiz(null)}>
                <X className="size-4" aria-hidden /> Interrompi
              </Button>
            </section>
          ) : (
            <>
              <section className="panel p-5">
                {selected ? (
                  <>
                    <StructureInfo id={selected} onClose={() => setSelected(null)} links="heartlab" review={marks[selected] ?? null} />
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => setIsolated([selected])}>
                        <Focus className="size-4" aria-hidden /> Isola
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setView({ focus: selected, nonce: nonce() })}>
                        Centra
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-pearl-2">
                    <div className="eyebrow mb-2">Come si usa</div>
                    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-pearl-3">
                      <li>Trascina per ruotare, rotella o pizzico per lo zoom, tasto destro per spostare.</li>
                      <li>Clic su una struttura per la scheda; doppio clic per avvicinarti.</li>
                      <li>Nascondi gli strati con l’occhio accanto a ciascun gruppo; “Trasparenza” mostra valvole e conduzione all’interno.</li>
                    </ul>
                  </div>
                )}
              </section>
              <section className="panel p-5">
                <div className="flex items-start gap-3">
                  <Target className="mt-0.5 size-5 shrink-0 text-ice" aria-hidden />
                  <div>
                    <h2 className="text-base font-medium text-pearl">Trova la struttura</h2>
                    <p className="mt-1 text-sm text-pearl-3">
                      {ROUND} strutture a caso tra gli strati visibili, senza etichette. Tre tentativi ciascuna; il risultato aggiorna i tuoi progressi.
                    </p>
                    <Button size="sm" variant="primary" className="mt-3" onClick={startQuiz}>
                      Mettiti alla prova
                    </Button>
                  </div>
                </div>
              </section>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

function ToolbarToggle({ on, onClick, label, icon, disabled }: { on: boolean; onClick: () => void; label: string; icon: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      disabled={disabled}
      title={label}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs backdrop-blur transition-colors disabled:opacity-40',
        on ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline bg-canvas/70 text-pearl-3 hover:text-pearl',
      )}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function QuizSummary({ quiz, onRestart, onClose }: { quiz: Quiz; onRestart: () => void; onClose: () => void }) {
  const first = quiz.results.filter((r) => r.found && r.attempts === 1).length;
  const later = quiz.results.filter((r) => r.found && r.attempts > 1).length;
  const missed = quiz.results.filter((r) => !r.found);
  return (
    <section className="panel p-5">
      <div className="flex items-start gap-3">
        <Trophy className="mt-0.5 size-5 shrink-0 text-ice" aria-hidden />
        <div>
          <div className="eyebrow">Risultato</div>
          <p className="mt-1 text-lg text-pearl">
            {first} al primo colpo, {later} dopo qualche tentativo, {missed.length} da rivedere
          </p>
        </div>
      </div>
      {missed.length ? (
        <div className="mt-4">
          <div className="eyebrow mb-2">Da rivedere</div>
          <ul className="flex flex-col gap-1.5 text-sm">
            {missed.map((r) => {
              const s = STRUCTURE_BY_ID.get(r.id)!;
              return (
                <li key={r.id}>
                  <Link href={`/argomenti/${s.topicId}`} className="text-ice hover:underline">
                    {s.names.it}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <div className="mt-5 flex gap-2">
        <Button size="sm" variant="primary" onClick={onRestart}>
          Un altro giro
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Torna a esplorare
        </Button>
      </div>
    </section>
  );
}
