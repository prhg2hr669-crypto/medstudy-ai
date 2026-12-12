import { SOURCE_BY_ID } from '@medstudy/content/sources';
import { cx } from '@/components/ui';

/** "Author year, locator" for a source of the bibliography, with the full citation on hover. */
export function shortRef(sourceId: string, locator?: string): { label: string; title: string; url?: string } {
  const s = SOURCE_BY_ID.get(sourceId);
  if (!s) return { label: sourceId, title: sourceId };
  const author = s.citation.includes('Guyton')
    ? 'Guyton e Hall'
    : s.citation
        .split(',')[0]!
        .replace(/ [A-Z]{1,3}$/, '')
        .trim();
  const year = s.citation.match(/\b(19|20)\d{2}\b/)?.[0];
  return { label: `${author}${year ? ` ${year}` : ''}${locator ? `, ${locator}` : ''}`, title: s.citation, url: s.url };
}

/** A citation chip that links to the source when it has a URL. */
export function Cite({ sourceId, locator }: { sourceId: string; locator?: string }) {
  const r = shortRef(sourceId, locator);
  const cls =
    'inline-flex items-center rounded-full border border-ice/25 bg-ice/[0.06] px-2 py-0.5 text-[11px] text-ice';
  return r.url ? (
    <a href={r.url} target="_blank" rel="noreferrer" title={r.title} className={cx(cls, 'hover:border-ice/50')}>
      {r.label}
    </a>
  ) : (
    <span title={r.title} className={cls}>
      {r.label}
    </span>
  );
}
