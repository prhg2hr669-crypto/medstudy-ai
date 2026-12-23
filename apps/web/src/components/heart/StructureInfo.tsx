import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { LAYER_LABELS, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import type { ReviewMark } from '@/lib/review';
import { SourceList } from '@/components/SourceList';
import { Badge, ReviewBadge } from '@/components/ui';

/** What the student sees about a selected structure, in HeartLab and in Anatomy. */
export function StructureInfo({
  id,
  onClose,
  links = true,
  compact,
  review,
}: {
  id: string;
  onClose?: () => void;
  /** The structure's medical review (description, names, relations). */
  review?: ReviewMark | null;
  /** Show links to the topic card and the other 3D environment. */
  links?: 'anatomy' | 'heartlab' | boolean;
  compact?: boolean;
}) {
  const s = STRUCTURE_BY_ID.get(id);
  if (!s) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow">{LAYER_LABELS[s.layer].it}</div>
          <h3 className="mt-1 font-serif text-2xl leading-tight text-pearl">{s.names.it}</h3>
          <p className="mt-0.5 text-xs text-pearl-3">
            <span lang="en">{s.names.en}</span> · <span lang="la" className="italic">{s.names.la}</span>
          </p>
        </div>
        {onClose ? (
          <button type="button" onClick={onClose} className="rounded p-1 text-pearl-3 hover:bg-white/5 hover:text-pearl" aria-label="Chiudi la scheda">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {s.schematic ? (
          <Badge tone="warn" title="Disegnata sul cuore dell’atlante con le regole dell’anatomia: insegna decorso e rapporti, non la morfologia esatta">
            Schematica
          </Badge>
        ) : (
          <Badge tone="ice" title="Superficie segmentata dall’atlante HuBMAP (dati del Visible Human Project)">
            Segmentata · atlante HRA
          </Badge>
        )}
        {review !== undefined ? <ReviewBadge mark={review} short /> : null}
      </div>
      <p className="text-sm leading-relaxed text-pearl-2">{s.description}</p>
      {s.modelNote ? (
        <p className="border-l border-warn/40 pl-3 text-xs leading-relaxed text-pearl-3">
          <span className="text-pearl-2">Nel modello 3D.</span> {s.modelNote}
        </p>
      ) : null}
      {!compact ? (
        <>
          <div>
            <div className="eyebrow mb-1.5">Rapporti</div>
            <ul className="flex flex-col gap-1">
              {s.relations.map((r) => (
                <li key={r} className="flex gap-2 text-sm leading-relaxed text-pearl-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-ice" aria-hidden />
                  {r}
                </li>
              ))}
            </ul>
          </div>
          {s.clinical ? (
            <div className="rounded-[var(--radius-card)] border border-hairline-strong bg-white/[0.03] px-3 py-2">
              <div className="eyebrow mb-1">Collegamento clinico</div>
              <p className="text-sm leading-relaxed text-pearl-2">{s.clinical}</p>
            </div>
          ) : null}
          <SourceList sources={s.sources} />
        </>
      ) : null}
      {links ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link href={`/argomenti/${s.topicId}`} className="inline-flex items-center gap-1 text-ice hover:underline">
            Scheda dell’argomento <ArrowRight className="size-3.5" aria-hidden />
          </Link>
          {links === 'heartlab' ? (
            <Link href={`/heartlab?structure=${s.id}`} className="inline-flex items-center gap-1 text-ice hover:underline">
              Guardala battere in HeartLab <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ) : links === 'anatomy' ? (
            <Link href={`/anatomia?structure=${s.id}`} className="inline-flex items-center gap-1 text-ice hover:underline">
              Rapporti in Anatomia 3D <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
