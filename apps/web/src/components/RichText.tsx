import { Fragment, type ReactNode } from 'react';
import { cx } from '@/components/ui';

/** Inline: **bold**, *italic*, `code`. Built as React nodes, never as HTML. */
function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${keyBase}-${i++}`;
    if (tok.startsWith('**')) out.push(<strong key={k} className="font-medium text-pearl">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`')) out.push(<code key={k} className="rounded bg-white/5 px-1 font-mono text-[0.9em]">{tok.slice(1, -1)}</code>);
    else out.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const BULLET = /^\s*(?:[•\-*]|\d+[.)])\s+/;

/** Minimal, safe rendering of the professor's text: paragraphs, bullet lists, emphasis. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className={cx('prose-lumen text-[15px] leading-relaxed text-pearl-2', className)}>
      {blocks.map((block, bi) => {
        const lines = block.split('\n');
        const first = lines[0] ?? '';
        const bullets = lines.filter((l) => BULLET.test(l));
        if (bullets.length && bullets.length >= lines.length - 1) {
          const heading = BULLET.test(first) ? null : first;
          return (
            <Fragment key={bi}>
              {heading ? <p className={bi ? 'mt-3' : ''}>{inline(heading, `h${bi}`)}</p> : null}
              <ul className={cx('space-y-1', heading ? 'mt-1.5' : bi ? 'mt-3' : '')}>
                {lines
                  .filter((l) => BULLET.test(l))
                  .map((l, li) => (
                    <li key={li}>{inline(l.replace(BULLET, ''), `b${bi}-${li}`)}</li>
                  ))}
              </ul>
            </Fragment>
          );
        }
        return (
          <p key={bi} className={bi ? 'mt-3' : ''}>
            {lines.map((l, li) => (
              <Fragment key={li}>
                {li ? <br /> : null}
                {inline(l, `p${bi}-${li}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
