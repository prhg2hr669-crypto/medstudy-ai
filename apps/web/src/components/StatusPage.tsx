import type { ReactNode } from 'react';
import { Logo } from '@/components/shell/Logo';

/** Full-height message for 404, errors and offline: what happened, then a way back. */
export function StatusPage({
  eyebrow,
  title,
  children,
  actions,
  detail,
  standalone = false,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  /** Small print under the actions, e.g. an error code to quote. */
  detail?: ReactNode;
  /** Outside the app shell: centred on the whole screen, with the logo. */
  standalone?: boolean;
}) {
  return (
    <div className={standalone ? 'relative flex min-h-dvh items-center justify-center px-6 py-16' : 'flex min-h-[60vh] items-center justify-center py-10'}>
      {standalone ? <div className="hero-aurora pointer-events-none absolute inset-0 -z-10" aria-hidden /> : null}
      <div className="flex max-w-lg flex-col items-center text-center animate-rise">
        {standalone ? <Logo className="mb-6 size-10" /> : null}
        <div className="eyebrow mb-3">{eyebrow}</div>
        <h1 className="font-serif text-4xl text-pearl md:text-5xl">{title}</h1>
        <div className="mt-4 text-[15px] leading-relaxed text-pearl-2">{children}</div>
        <div className="mt-7 flex flex-wrap justify-center gap-2">{actions}</div>
        {detail ? <p className="mt-5 text-xs text-pearl-3">{detail}</p> : null}
      </div>
    </div>
  );
}
