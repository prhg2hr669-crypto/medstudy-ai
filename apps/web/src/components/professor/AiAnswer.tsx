'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BookOpen, FileText, Layers, ListChecks, ShieldAlert, Sparkles, WifiOff, HeartPulse } from 'lucide-react';
import type { SceneAction, TutorReply } from '@medstudy/ai';
import { api, errorMessage } from '@/lib/api';
import { RichText } from '@/components/RichText';
import { Badge, Button, cx } from '@/components/ui';

const UNCERTAINTY: Record<string, { label: string; tone: 'ok' | 'warn' | 'critical' }> = {
  low: { label: 'Incertezza bassa', tone: 'ok' },
  medium: { label: 'Incertezza media', tone: 'warn' },
  high: { label: 'Incertezza alta', tone: 'critical' },
};

export function citationHref(id: string, topicOf?: (cardId: string) => string | undefined): string | null {
  if (id.startsWith('doc:')) {
    const [doc, page] = id.slice(4).split('#p');
    return `/documenti/${doc}${page ? `?p=${page}` : ''}`;
  }
  if (id.startsWith('topic:')) return `/argomenti/${id.slice(6)}`;
  if (id.startsWith('card:')) {
    const t = topicOf?.(id.slice(5));
    return t ? `/argomenti/${t}` : null;
  }
  return null;
}

/** One professor answer: who answered, text, sources, uncertainty, and the actions it proposes. */
export function AiAnswer({
  reply,
  onAction,
  cardTopics,
}: {
  reply: TutorReply;
  onAction?: (a: SceneAction) => boolean;
  cardTopics?: Record<string, string>;
}) {
  const paid = reply.provider.id === 'anthropic';
  const u = UNCERTAINTY[reply.uncertainty];
  return (
    <div className={cx('px-4 py-3.5', paid ? 'ai-block' : 'reviewed-block bg-white/[0.02]')}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className={cx('flex items-center gap-1.5 text-xs font-medium', paid ? 'text-violet' : 'text-pearl-2')}>
          {paid ? <Sparkles className="size-3.5" /> : <WifiOff className="size-3.5" />}
          {reply.provider.label}
        </span>
        {reply.refused ? (
          <Badge tone="critical">
            <ShieldAlert className="size-3" /> Richiesta non didattica
          </Badge>
        ) : u ? (
          <Badge tone={u.tone}>{u.label}</Badge>
        ) : null}
        {reply.evaluation ? (
          <Badge tone={reply.evaluation.outcome === 'correct' ? 'ok' : reply.evaluation.outcome === 'partial' ? 'warn' : 'critical'}>
            {reply.evaluation.outcome === 'correct' ? 'Risposta corretta' : reply.evaluation.outcome === 'partial' ? 'Risposta parziale' : 'Risposta da rivedere'}
          </Badge>
        ) : null}
      </div>
      {reply.notice ? <p className="mb-2 rounded bg-white/[0.03] px-2.5 py-1.5 text-xs text-pearl-3">{reply.notice}</p> : null}
      <RichText text={reply.text} />
      {reply.citations.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {reply.citations.map((c) => {
            const href = citationHref(c.id, (id) => cardTopics?.[id]);
            const Icon = c.id.startsWith('doc:') ? FileText : BookOpen;
            const body = (
              <>
                <Icon className="size-3 shrink-0" />
                <span className="truncate">{c.title}</span>
              </>
            );
            return href ? (
              <Link key={c.id} href={href} title={c.source} className="flex max-w-full items-center gap-1 rounded-full border border-hairline px-2 py-0.5 text-[11px] text-pearl-3 hover:border-ice/40 hover:text-ice">
                {body}
              </Link>
            ) : (
              <span key={c.id} title={c.source} className="flex max-w-full items-center gap-1 rounded-full border border-hairline px-2 py-0.5 text-[11px] text-pearl-3">
                {body}
              </span>
            );
          })}
        </div>
      ) : null}
      {reply.actions.length ? <ActionRow actions={reply.actions} onAction={onAction} /> : null}
    </div>
  );
}

const DIAGRAM_LABEL: Record<string, string> = { wiggers: 'diagramma di Wiggers', pv_loop: 'loop pressione-volume', ecg: 'ECG' };

function ActionRow({ actions, onAction }: { actions: SceneAction[]; onAction?: (a: SceneAction) => boolean }) {
  const [added, setAdded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {actions.map((a, i) => {
        if (a.type === 'quiz_me')
          return (
            <Link key={i} href={`/quiz?topic=${a.topicId}&count=${a.count}`} className="flex items-center gap-1.5 rounded-[var(--radius-control)] border border-hairline px-2.5 py-1 text-xs text-pearl-2 hover:border-ice/40 hover:text-ice">
              <ListChecks className="size-3.5" /> Mettimi alla prova ({a.count})
            </Link>
          );
        if (a.type === 'create_flashcards')
          return (
            <Button
              key={i}
              size="sm"
              variant="ai"
              loading={busy}
              disabled={!!added}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api<{ created: number }>('/flashcards', { body: { origin: 'professor', cards: a.cards.map((c) => ({ ...c, topicId: a.topicId })) } });
                  setAdded(`${r.created} flashcard aggiunte`);
                } catch (e) {
                  setAdded(errorMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Layers className="size-3.5" /> {added ?? `Aggiungi ${a.cards.length} flashcard`}
            </Button>
          );
        const handled = onAction ? true : false;
        const label =
          a.type === 'highlight'
            ? 'Mostra nel cuore 3D'
            : a.type === 'isolate'
              ? 'Isola le strutture in 3D'
              : a.type === 'set_view'
                ? 'Cambia vista'
                : a.type === 'play_phase'
                  ? 'Mostra la fase nel ciclo'
                  : a.type === 'set_param'
                    ? 'Prova l’esperimento'
                    : `Apri il ${DIAGRAM_LABEL[a.diagram] ?? 'diagramma'}`;
        const href =
          a.type === 'highlight'
            ? `/anatomia?structure=${a.structureId}`
            : a.type === 'isolate'
              ? `/anatomia?structure=${a.structureIds[0]}`
              : a.type === 'set_param'
                ? `/biolab?experiment=${a.experimentId}`
                : a.type === 'open_diagram'
                  ? `/heartlab?diagram=${a.diagram}`
                  : a.type === 'play_phase'
                    ? `/heartlab?phase=${a.phase}`
                    : '/heartlab';
        return handled ? (
          <button
            key={i}
            type="button"
            onClick={() => {
              if (!onAction?.(a)) window.location.assign(href);
            }}
            className="flex items-center gap-1.5 rounded-[var(--radius-control)] border border-hairline px-2.5 py-1 text-xs text-pearl-2 hover:border-ice/40 hover:text-ice"
          >
            <HeartPulse className="size-3.5" /> {label}
          </button>
        ) : (
          <Link key={i} href={href} className="flex items-center gap-1.5 rounded-[var(--radius-control)] border border-hairline px-2.5 py-1 text-xs text-pearl-2 hover:border-ice/40 hover:text-ice">
            <HeartPulse className="size-3.5" /> {label}
          </Link>
        );
      })}
    </div>
  );
}
