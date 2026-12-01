import { SOURCES } from '@medstudy/content/sources';

const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));
import { cx } from '@/components/ui';

/** Source references → citations. `doc:<id>` sources point to the student's own document page. */
export function SourceList({ sources, className }: { sources: { sourceId: string; locator?: string }[]; className?: string }) {
  if (!sources.length) return null;
  return (
    <div className={cx('text-xs leading-relaxed text-pearl-3', className)}>
      <span className="eyebrow mr-2">Fonti</span>
      {sources.map((s, i) => {
        if (s.sourceId.startsWith('doc:'))
          return (
            <span key={i} className="mr-3">
              <a href={`/documenti/${s.sourceId.slice(4)}${s.locator ? `?p=${s.locator.replace(/\D/g, '')}` : ''}`} className="text-ice hover:underline">
                Il tuo documento{s.locator ? `, ${s.locator}` : ''}
              </a>
            </span>
          );
        const src = SOURCE_BY_ID.get(s.sourceId);
        return (
          <span key={i} className="mr-3">
            {src ? src.citation.replace(/\.$/, '') : s.sourceId}
            {s.locator ? `, ${s.locator}` : ''}.
          </span>
        );
      })}
    </div>
  );
}
