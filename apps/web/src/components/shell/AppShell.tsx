import Link from 'next/link';
import { Sparkles, WifiOff } from 'lucide-react';
import { TOPICS } from '@medstudy/content';
import { PLANS } from '@medstudy/ai';
import { gateway } from '@/server/ai';
import { examsFor } from '@/server/learning';
import type { CurrentUser } from '@/server/session';
import { daysUntilIso, inDays } from '@/lib/format';
import { Dock } from './Dock';
import { CommandPalette, PaletteButton } from './CommandPalette';
import { UserMenu } from './UserMenu';

/**
 * The frame around every environment: the dock on the left (tab bar on
 * phones), the context strip on top with the next exam and the professor's
 * mode, and the command palette.
 */
export async function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const [exams, ai] = await Promise.all([examsFor(user.id), gateway().status()]);
  const next = exams[0];
  const days = next ? daysUntilIso(next.date) : null;
  const paid = ai.mode === 'paid' && !ai.killSwitch && user.aiProcessing;
  return (
    <div className="flex min-h-dvh">
      <div className="sticky top-0 hidden h-dvh lg:flex lg:flex-col">
        <Link href="/oggi" className="flex h-14 items-center gap-2.5 border-r border-b border-hairline px-6">
          <Logo />
          <span className="wordmark text-[11px] text-pearl">MedStudy AI</span>
        </Link>
        <Dock isAdmin={user.role === 'admin'} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-hairline bg-canvas/80 px-4 backdrop-blur-xl md:px-6">
          <Link href="/oggi" className="flex items-center gap-2 lg:hidden" aria-label="Oggi">
            <Logo />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-3 text-sm">
            {next && days !== null ? (
              <Link href="/esami" className="hidden min-w-0 items-center gap-2 truncate text-pearl-2 hover:text-pearl sm:flex">
                <span className="size-1.5 shrink-0 rounded-full bg-warn" aria-hidden />
                <span className="truncate">
                  {next.name} <span className="text-pearl-3">· {inDays(days)}</span>
                </span>
              </Link>
            ) : (
              <Link href="/esami" className="hidden text-pearl-3 hover:text-pearl-2 sm:inline">
                Aggiungi la data del prossimo esame
              </Link>
            )}
          </div>
          <PaletteButton />
          <Link
            href="/profilo#privacy"
            title={paid ? 'Professore AI attivo' : 'Professore offline: risposte dalle schede curate, gratis e senza invio di dati'}
            className="hidden items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-xs text-pearl-3 md:flex"
          >
            {paid ? <Sparkles className="size-3.5 text-violet" /> : <WifiOff className="size-3.5" />}
            {paid ? 'AI attiva' : 'Professore offline'}
          </Link>
          <UserMenu name={user.displayName} plan={PLANS[user.plan].name} />
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-6 md:px-8 lg:pb-12">{children}</main>
      </div>
      <CommandPalette topics={TOPICS.map((t) => ({ id: t.id, title: t.titleIt }))} />
    </div>
  );
}

export function Logo({ className = 'size-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id="lg-logo" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#58d5e8" />
          <stop offset="1" stopColor="#9d8cff" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="29" height="29" rx="9" fill="none" stroke="url(#lg-logo)" strokeOpacity="0.55" />
      <path d="M5 17h5l2.2-6 3.6 12 2.6-9 1.6 3H27" fill="none" stroke="url(#lg-logo)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
