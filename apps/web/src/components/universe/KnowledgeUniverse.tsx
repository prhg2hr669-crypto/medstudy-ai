'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowDown,
  BookOpen,
  Bone,
  ChevronRight,
  FlaskConical,
  HeartPulse,
  List,
  ListChecks,
  LoaderCircle,
  Mic,
  MonitorX,
  Pause,
  Play,
  Route,
  Search,
  Stethoscope,
  Telescope,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { TopicEdge } from '@medstudy/content';
import type { TopicLink } from '@/server/catalog';
import type { UniverseTopic } from '@/server/universe';
import type { ReviewMark } from '@/lib/review';
import { Button, LinkButton, PageHeader, ReviewBadge, ReviewSummary, STATE_LABELS, cx, inlineLink, inputClass } from '@/components/ui';
import { ATTENTION_STATES, PROGRESS_STATES, STATE_STYLE } from './palette';
import type { LabelItem, UniverseEdge, UniverseNode } from './UniverseScene';

const UniverseScene = dynamic(() => import('./UniverseScene'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-pearl-3">
      <LoaderCircle className="size-4 animate-spin" aria-hidden /> Accendo le stelle…
    </div>
  ),
});

const ROOT = 'cv';
const KIND_LABELS: Record<string, string> = {
  system: 'Sistema',
  organ: 'Organo',
  area: 'Area',
  structure: 'Struttura',
  process: 'Processo',
  concept: 'Concetto',
  pathology: 'Patologia',
  drug_class: 'Classe di farmaci',
  skill: 'Abilità clinica',
};
const RADIUS: Record<string, number> = { structure: 0.7, process: 0.8, concept: 0.7, pathology: 0.85, drug_class: 0.75, skill: 0.75 };
const radiusOf = (t: UniverseTopic) => (t.id === ROOT ? 2.4 : t.parentId === ROOT ? 1.5 : (RADIUS[t.kind] ?? 0.9));
/** States that count as "already practised" when deciding what is ready to study next. */
const LEARNED = new Set(['practised', 'developing', 'consolidated', 'needs_review']);
const ENV_ICON: Record<TopicLink['environment'], LucideIcon> = {
  anatomy: Bone,
  heartlab: HeartPulse,
  biolab: FlaskConical,
  hospital: Stethoscope,
  oral: Mic,
  quiz: ListChecks,
};

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Writes the address bar without a navigation, so a star can be shared or bookmarked. */
function syncUrl(id: string | null) {
  window.history.replaceState(null, '', id ? `/universo?topic=${encodeURIComponent(id)}` : '/universo');
}

interface Graph {
  prereqs: Map<string, string[]>;
  dependents: Map<string, string[]>;
  related: Map<string, { id: string; clinical: boolean }[]>;
}

function buildGraph(edges: TopicEdge[]): Graph {
  const g: Graph = { prereqs: new Map(), dependents: new Map(), related: new Map() };
  const push = <T,>(m: Map<string, T[]>, k: string, v: T) => m.set(k, [...(m.get(k) ?? []), v]);
  for (const e of edges) {
    if (e.kind === 'prerequisite') {
      push(g.prereqs, e.to, e.from);
      push(g.dependents, e.from, e.to);
    } else {
      push(g.related, e.from, { id: e.to, clinical: e.kind === 'clinical_link' });
      push(g.related, e.to, { id: e.from, clinical: e.kind === 'clinical_link' });
    }
  }
  return g;
}

/** Everything that should be understood before `id`, and the prerequisite edges between them. */
function prerequisitePath(g: Graph, id: string): { ids: Set<string>; flow: [string, string][] } {
  const ids = new Set([id]);
  const flow: [string, string][] = [];
  let frontier = [id];
  while (frontier.length) {
    const next: string[] = [];
    for (const t of frontier) {
      for (const p of g.prereqs.get(t) ?? []) {
        flow.push([p, t]);
        if (!ids.has(p)) {
          ids.add(p);
          next.push(p);
        }
      }
    }
    frontier = next;
  }
  return { ids, flow };
}

/* ───────────────────────────── Small pieces ───────────────────────────── */

function Swatch({ state, className }: { state: string; className?: string }) {
  const s = STATE_STYLE[state] ?? STATE_STYLE.not_studied!;
  return (
    <span
      aria-hidden
      className={cx('inline-block size-2.5 shrink-0 rounded-full', s.pulse && 'motion-safe:animate-pulse', className)}
      style={
        s.hollow
          ? { boxShadow: `inset 0 0 0 1.5px ${s.color}` }
          : { background: s.color, boxShadow: s.glow ? `0 0 ${Math.round(6 * s.glow)}px ${s.color}` : undefined }
      }
    />
  );
}

function TopicButton({ topic, onSelect, meta }: { topic: UniverseTopic; onSelect: (id: string) => void; meta?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(topic.id)}
      className="group flex w-full items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-left hover:bg-white/[0.04]"
    >
      <Swatch state={topic.state} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-pearl-2 group-hover:text-ice">{topic.title}</span>
        <span className="block truncate text-[11px] text-pearl-3">{meta ?? STATE_LABELS[topic.state]}</span>
      </span>
      <ChevronRight className="size-3.5 shrink-0 text-pearl-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
    </button>
  );
}

function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <div className="mt-5">
      <div className="mb-1.5 flex items-baseline justify-between gap-2 px-2">
        <span className="eyebrow">{title}</span>
        {hint ? <span className="text-[11px] text-pearl-3">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

function LegendChip({ state, count, on, onClick }: { state: string; count: number; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      title={on ? 'Togli il filtro' : `Mostra solo: ${STATE_LABELS[state]}`}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
        on ? 'border-pearl/30 bg-white/[0.08] text-pearl' : 'border-hairline text-pearl-2 hover:border-hairline-strong hover:text-pearl',
      )}
    >
      <Swatch state={state} />
      {STATE_LABELS[state]}
      <span className="tabular-nums text-pearl-3">{count}</span>
    </button>
  );
}

function Fallback() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <MonitorX className="size-8 text-pearl-3" aria-hidden />
      <p className="max-w-sm text-sm text-pearl-2">Questo browser non può mostrare l’universo 3D (WebGL non disponibile o disattivato).</p>
      <p className="max-w-sm text-xs text-pearl-3">
        Ricerca, elenchi e schede qui accanto funzionano lo stesso; il programma completo è anche nella{' '}
        <Link href="/argomenti" className={inlineLink}>
          vista elenco
        </Link>
        .
      </p>
    </div>
  );
}

/* ─────────────────────────────── Panels ─────────────────────────────── */

function Overview({
  topics,
  attention,
  ready,
  onSelect,
}: {
  topics: UniverseTopic[];
  attention: UniverseTopic[];
  ready: UniverseTopic[];
  onSelect: (id: string) => void;
}) {
  const lit = topics.filter((t) => t.state !== 'not_studied').length;
  return (
    <>
      <div className="eyebrow mb-1">Il tuo cielo</div>
      <h2 className="text-lg font-medium text-pearl">
        {lit} di {topics.length} stelle accese
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-pearl-2">
        Una stella si accende quando inizi a studiare l’argomento e diventa più luminosa man mano che lo consolidi. Rosso e ambra
        segnano dove tornare.
      </p>
      <Section title="Da curare" hint={attention.length ? undefined : 'nessuno'}>
        {attention.length ? (
          <ul>
            {attention.map((t) => (
              <li key={t.id}>
                <TopicButton topic={t} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 text-xs text-pearl-3">Nessun argomento debole o da ripassare per ora.</p>
        )}
      </Section>
      <Section title="Pronti da studiare" hint="prerequisiti già esercitati">
        <ul>
          {ready.map((t) => (
            <li key={t.id}>
              <TopicButton topic={t} onSelect={onSelect} meta={t.state === 'introduced' ? 'Introdotto: ora esercitalo' : 'Da iniziare'} />
            </li>
          ))}
        </ul>
      </Section>
      <p className="mt-5 px-2 text-xs leading-relaxed text-pearl-3">
        Trascina per ruotare, usa la rotella o due dita per avvicinarti, tocca una stella per aprirla.
      </p>
    </>
  );
}

function TopicDetail({
  topic,
  review,
  areaTitle,
  graph,
  byId,
  pathSize,
  path,
  onTogglePath,
  onSelect,
  onClose,
}: {
  topic: UniverseTopic;
  review: ReviewMark | null;
  areaTitle: string | null;
  graph: Graph;
  byId: Map<string, UniverseTopic>;
  pathSize: number;
  path: boolean;
  onTogglePath: () => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const list = (ids: string[]) => ids.map((id) => byId.get(id)).filter((t): t is UniverseTopic => !!t);
  const prereqs = list(graph.prereqs.get(topic.id) ?? []);
  const dependents = list(graph.dependents.get(topic.id) ?? []);
  const related = (graph.related.get(topic.id) ?? []).flatMap((r) => (byId.has(r.id) ? [{ t: byId.get(r.id)!, clinical: r.clinical }] : []));
  const children = [...byId.values()].filter((t) => t.parentId === topic.id);
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="eyebrow">
          {areaTitle && topic.id !== topic.area ? `${areaTitle} · ` : ''}
          {KIND_LABELS[topic.kind] ?? topic.kind}
        </div>
        <button type="button" onClick={onClose} className="-mt-1 -mr-1 rounded p-1 text-pearl-3 hover:bg-white/5 hover:text-pearl" aria-label="Chiudi e torna al cielo intero">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <h2 id="universe-topic-title" className="mt-1 font-serif text-2xl leading-tight text-pearl">
        {topic.title}
      </h2>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-pearl">
        <Swatch state={topic.state} />
        {STATE_LABELS[topic.state]}
        <ReviewBadge mark={review} short className="ml-auto" />
      </div>
      {topic.explanation ? <p className="mt-1 text-xs leading-relaxed text-pearl-3">{topic.explanation}</p> : null}
      <p className="mt-3 text-sm leading-relaxed text-pearl-2">{topic.summary}</p>

      {pathSize > 0 ? (
        <Button variant={path ? 'secondary' : 'ghost'} size="sm" className="mt-4 -ml-1" onClick={onTogglePath} aria-pressed={path}>
          <Route className="size-4" aria-hidden />
          {path ? 'Nascondi il percorso' : `Mostra il percorso: ${pathSize} ${pathSize === 1 ? 'argomento' : 'argomenti'} prima`}
        </Button>
      ) : null}

      <Section title="Prima di questo">
        {prereqs.length ? (
          <ul>
            {prereqs.map((t) => (
              <li key={t.id}>
                <TopicButton topic={t} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 text-xs text-pearl-3">Nessun prerequisito: è un buon punto di partenza.</p>
        )}
      </Section>
      {dependents.length ? (
        <Section title="Apre la strada a">
          <ul>
            {dependents.map((t) => (
              <li key={t.id}>
                <TopicButton topic={t} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {children.length ? (
        <Section title="Contiene" hint={`${children.length}`}>
          <ul className="max-h-56 overflow-y-auto">
            {children.map((t) => (
              <li key={t.id}>
                <TopicButton topic={t} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {related.length ? (
        <Section title="Collegati">
          <ul>
            {related.map(({ t, clinical }) => (
              <li key={t.id}>
                <TopicButton topic={t} onSelect={onSelect} meta={`${clinical ? 'Legame clinico · ' : ''}${STATE_LABELS[t.state]}`} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Dove esercitarlo">
        <ul className="flex flex-col">
          {topic.links.map((l) => {
            const Icon = ENV_ICON[l.environment];
            return (
              <li key={l.href}>
                <Link href={l.href} className="group flex items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-sm text-pearl-2 hover:bg-white/[0.04] hover:text-ice">
                  <Icon className="size-4 shrink-0 text-pearl-3 group-hover:text-ice" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{l.label}</span>
                </Link>
              </li>
            );
          })}
          {topic.quiz ? (
            <li>
              <Link
                href={`/quiz?topic=${encodeURIComponent(topic.id)}`}
                className="group flex items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-sm text-pearl-2 hover:bg-white/[0.04] hover:text-ice"
              >
                <ListChecks className="size-4 shrink-0 text-pearl-3 group-hover:text-ice" aria-hidden />
                Quiz su questo argomento
              </Link>
            </li>
          ) : null}
        </ul>
        {!topic.links.length && !topic.quiz ? <p className="px-2 text-xs text-pearl-3">Per ora si studia dalla scheda e con il Professore.</p> : null}
      </Section>
      <LinkButton href={`/argomenti/${topic.id}`} variant="primary" className="mt-5 w-full">
        <BookOpen className="size-4" aria-hidden /> Apri la scheda
      </LinkButton>
    </>
  );
}

/* ─────────────────────────────── Page ─────────────────────────────── */

export function KnowledgeUniverse({
  topics,
  edges,
  areaTitles,
  initialTopic,
  marks,
}: {
  topics: UniverseTopic[];
  edges: TopicEdge[];
  areaTitles: Record<string, string>;
  initialTopic: string | null;
  /** Medical review of each topic's summary. */
  marks: Record<string, ReviewMark>;
}) {
  const [selected, setSelected] = useState<string | null>(initialTopic);
  const [hovered, setHovered] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReadonlySet<string>>(() => new Set());
  const [path, setPath] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [focusNonce, setFocusNonce] = useState(0);
  const labelEls = useRef(new Map<string, HTMLElement>());
  const panelRef = useRef<HTMLElement>(null);

  const byId = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);
  const graph = useMemo(() => buildGraph(edges), [edges]);
  const nodes = useMemo<UniverseNode[]>(
    () => topics.map((t) => ({ id: t.id, title: t.title, kind: t.kind, state: t.state, area: t.area, p: t.p, r: radiusOf(t) })),
    [topics],
  );
  const sceneEdges = useMemo<UniverseEdge[]>(
    () => [...topics.flatMap((t) => (t.parentId ? [{ from: t.parentId, to: t.id, kind: 'hierarchy' as const }] : [])), ...edges],
    [topics, edges],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of topics) c[t.state] = (c[t.state] ?? 0) + 1;
    return c;
  }, [topics]);

  const attention = useMemo(
    () => [...topics.filter((t) => t.state === 'weak'), ...topics.filter((t) => t.state === 'needs_review')].slice(0, 6),
    [topics],
  );
  const ready = useMemo(
    () =>
      topics
        .filter((t) => t.kind !== 'system' && t.kind !== 'area' && (t.state === 'not_studied' || t.state === 'introduced'))
        .filter((t) => (graph.prereqs.get(t.id) ?? []).every((p) => LEARNED.has(byId.get(p)?.state ?? '')))
        .sort(
          (a, b) =>
            (graph.prereqs.get(b.id)?.length ?? 0) - (graph.prereqs.get(a.id)?.length ?? 0) ||
            (graph.dependents.get(b.id)?.length ?? 0) - (graph.dependents.get(a.id)?.length ?? 0),
        )
        .slice(0, 6),
    [topics, graph, byId],
  );

  const results = useMemo(() => {
    const q = norm(query.trim());
    if (q.length < 2) return [];
    return topics
      .filter((t) => norm(t.title).includes(q))
      .sort((a, b) => Number(!norm(a.title).startsWith(q)) - Number(!norm(b.title).startsWith(q)) || a.title.localeCompare(b.title, 'it'))
      .slice(0, 8);
  }, [query, topics]);

  const pathInfo = useMemo(() => (selected ? prerequisitePath(graph, selected) : null), [selected, graph]);

  const emphasis = useMemo<Set<string> | null>(() => {
    if (path && pathInfo) return pathInfo.ids;
    if (results.length) return new Set(results.map((r) => r.id));
    if (filter.size) return new Set(topics.filter((t) => filter.has(t.state)).map((t) => t.id));
    return null;
  }, [path, pathInfo, results, filter, topics]);
  const flow = useMemo(() => (path && pathInfo ? pathInfo.flow : []), [path, pathInfo]);
  const frame = useMemo(() => (path && pathInfo ? [...pathInfo.ids] : null), [path, pathInfo]);

  /** Labels in priority order: the selection and what the pointer is on win over neighbours and constellation names. */
  const labelIds = useMemo(() => {
    const ids: string[] = [];
    const add = (id: string) => {
      if (byId.has(id) && !ids.includes(id)) ids.push(id);
    };
    if (selected) add(selected);
    if (hovered) add(hovered);
    for (const r of results.slice(0, 5)) add(r.id);
    if (selected) {
      for (const id of graph.prereqs.get(selected) ?? []) add(id);
      for (const id of graph.dependents.get(selected) ?? []) add(id);
      if (path && pathInfo) for (const id of pathInfo.ids) add(id);
    } else for (const id of Object.keys(areaTitles)) add(id);
    return ids;
  }, [areaTitles, selected, graph, path, pathInfo, results, hovered, byId]);
  const labelItems = useMemo<LabelItem[]>(() => labelIds.map((id) => ({ id, p: byId.get(id)!.p })), [labelIds, byId]);

  const select = useCallback((id: string | null) => {
    setSelected(id);
    setPath(false);
    syncUrl(id);
  }, []);
  const choose = (id: string) => {
    select(id);
    setQuery('');
  };
  const overview = () => {
    select(null);
    setFocusNonce((n) => n + 1);
  };
  const toggleFilter = (state: string) =>
    setFilter((f) => {
      const next = new Set(f);
      if (next.has(state)) next.delete(state);
      else next.add(state);
      return next;
    });
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault();
      choose(results[active]!.id);
    } else if (e.key === 'Escape') setQuery('');
  };

  const sel = selected ? (byId.get(selected) ?? null) : null;

  return (
    <>
      <PageHeader
        eyebrow="Universo della conoscenza"
        title="Il programma, come un cielo."
        description="Ogni stella è un argomento, ogni costellazione un’area del cardiovascolare. Più conosci un argomento, più la sua stella brilla; le linee mostrano cosa serve sapere prima. Tocca una stella per vedere da dove partire e dove esercitarti."
        actions={
          <>
            <LinkButton href="/argomenti" variant="secondary">
              <List className="size-4" aria-hidden /> Vista elenco
            </LinkButton>
            <ReviewSummary marks={marks} many="argomenti" reviewed="rivisti" />
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="panel overflow-hidden" aria-label="Mappa 3D degli argomenti">
          <div className="relative h-[min(68vh,700px)] min-h-[380px] bg-[radial-gradient(ellipse_at_50%_45%,rgb(88_213_232/0.08),transparent_65%)]">
            <UniverseScene
              nodes={nodes}
              edges={sceneEdges}
              selected={selected}
              frame={frame}
              emphasis={emphasis}
              flow={flow}
              focusNonce={focusNonce}
              autoRotate={autoRotate}
              labels={labelItems}
              labelEls={labelEls}
              onHover={setHovered}
              onSelect={select}
              fallback={<Fallback />}
            />

            {/* Labels, positioned every frame by the scene. */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
              {labelIds.map((id) => {
                const t = byId.get(id)!;
                const area = id in areaTitles && id !== selected && id !== hovered;
                return (
                  <div
                    key={id}
                    ref={(el) => {
                      if (el) labelEls.current.set(id, el);
                      else labelEls.current.delete(id);
                    }}
                    style={{ opacity: 0 }}
                    className={cx(
                      'absolute top-0 left-0 whitespace-nowrap transition-opacity duration-150',
                      area
                        ? 'text-[10px] font-medium tracking-[0.16em] text-pearl-2 uppercase [text-shadow:0_1px_6px_rgb(8_13_22)]'
                        : 'rounded-full border bg-canvas/85 px-2 py-0.5 text-[11px] text-pearl backdrop-blur',
                      !area && (id === selected ? 'border-pearl/40' : 'border-hairline'),
                    )}
                  >
                    {area ? (
                      areaTitles[id]
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <Swatch state={t.state} className="size-2" />
                        {t.title}
                        {id === hovered && id !== selected ? <span className="text-pearl-3">· {STATE_LABELS[t.state]}</span> : null}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Search */}
            <div className="absolute top-3 left-3 w-[min(320px,calc(100%-7.5rem))]">
              <label className="relative block">
                <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-pearl-3" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onSearchKey}
                  placeholder="Cerca un argomento"
                  aria-label="Cerca un argomento nell’universo"
                  role="combobox"
                  aria-expanded={results.length > 0}
                  aria-controls="universe-search-results"
                  aria-activedescendant={results[active] ? `universe-result-${active}` : undefined}
                  className={cx(inputClass, 'bg-canvas/80 pl-9 backdrop-blur')}
                />
              </label>
              {results.length ? (
                <ul id="universe-search-results" role="listbox" className="mt-1 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface/95 p-1 backdrop-blur">
                  {results.map((t, i) => (
                    <li key={t.id} id={`universe-result-${i}`} role="option" aria-selected={i === active}>
                      <button
                        type="button"
                        onMouseEnter={() => setActive(i)}
                        onClick={() => choose(t.id)}
                        className={cx('flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm', i === active ? 'bg-white/[0.06] text-pearl' : 'text-pearl-2')}
                      >
                        <Swatch state={t.state} />
                        <span className="min-w-0 flex-1 truncate">{t.title}</span>
                        <span className="shrink-0 text-[11px] text-pearl-3">{areaTitles[t.area] ?? ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : query.trim().length >= 2 ? (
                <p className="mt-1 rounded-[var(--radius-control)] border border-hairline bg-surface/95 px-3 py-2 text-xs text-pearl-3">Nessun argomento con questo nome.</p>
              ) : null}
            </div>

            {/* View controls */}
            <div className="absolute top-3 right-3 flex gap-1.5">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                aria-pressed={autoRotate}
                title={autoRotate ? 'Ferma la rotazione' : 'Fai ruotare il cielo'}
                aria-label={autoRotate ? 'Ferma la rotazione' : 'Fai ruotare il cielo'}
                className="grid size-9 place-items-center rounded-full border border-hairline bg-canvas/70 text-pearl-2 backdrop-blur hover:text-pearl"
              >
                {autoRotate ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              </button>
              <button
                type="button"
                onClick={overview}
                title="Torna alla vista d’insieme"
                aria-label="Torna alla vista d’insieme"
                className="grid size-9 place-items-center rounded-full border border-hairline bg-canvas/70 text-pearl-2 backdrop-blur hover:text-pearl"
              >
                <Telescope className="size-4" aria-hidden />
              </button>
            </div>

            {/* Selected star on small screens: the full card is below the map. */}
            {sel ? (
              <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-[var(--radius-card)] border border-hairline bg-surface/90 px-3 py-2 backdrop-blur lg:hidden">
                <Swatch state={sel.state} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-pearl">{sel.title}</span>
                  <span className="block text-[11px] text-pearl-3">{STATE_LABELS[sel.state]}</span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                  Dettagli <ArrowDown className="size-3.5" aria-hidden />
                </Button>
              </div>
            ) : null}
          </div>

          {/* Legend: brightness is progress, red and amber need attention. Each chip filters the sky. */}
          <div className="flex flex-col gap-2 border-t border-hairline px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow mr-1">Progresso, dal più tenue</span>
              {PROGRESS_STATES.map((s) => (
                <LegendChip key={s} state={s} count={counts[s] ?? 0} on={filter.has(s)} onClick={() => toggleFilter(s)} />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow mr-1">Da curare</span>
              {ATTENTION_STATES.map((s) => (
                <LegendChip key={s} state={s} count={counts[s] ?? 0} on={filter.has(s)} onClick={() => toggleFilter(s)} />
              ))}
              {filter.size ? (
                <button type="button" onClick={() => setFilter(new Set())} className="ml-1 text-xs text-ice hover:underline">
                  Mostra tutte
                </button>
              ) : null}
            </div>
          </div>
        </section>

        <aside ref={panelRef} className="panel scroll-mt-20 self-start p-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto" aria-live="polite">
          {sel ? (
            <TopicDetail
              topic={sel}
              review={marks[sel.id] ?? null}
              areaTitle={areaTitles[sel.area] ?? null}
              graph={graph}
              byId={byId}
              pathSize={pathInfo ? pathInfo.ids.size - 1 : 0}
              path={path}
              onTogglePath={() => setPath((p) => !p)}
              onSelect={choose}
              onClose={() => select(null)}
            />
          ) : (
            <Overview topics={topics} attention={attention} ready={ready} onSelect={choose} />
          )}
        </aside>
      </div>
    </>
  );
}
