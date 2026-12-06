import Link from 'next/link';
import { ArrowLeft, ClipboardCheck } from 'lucide-react';
import { requireStaff } from '@/server/session';
import { Logo } from '@/components/shell/Logo';
import { UserMenu } from '@/components/shell/UserMenu';

export const dynamic = 'force-dynamic';

/**
 * The review console has its own frame: a physician reviewer is not a
 * student and may have no study profile, so the student dock and exam strip
 * are left out. Staff who also study get a way back to the app.
 */
export default async function ReviewLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const studies = Boolean(user.profile?.onboardingCompletedAt);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-hairline bg-canvas/80 px-4 backdrop-blur-xl md:px-6">
        <Link href="/revisione" className="flex min-w-0 items-center gap-2.5">
          <Logo />
          <span className="wordmark hidden text-[11px] text-pearl sm:inline">MedStudy AI</span>
          <span className="hidden h-4 w-px bg-hairline-strong sm:block" aria-hidden />
          <span className="flex items-center gap-1.5 truncate text-sm text-pearl-2">
            <ClipboardCheck className="size-4 shrink-0 text-ice" aria-hidden /> Revisione medica
          </span>
        </Link>
        <div className="flex-1" />
        {studies ? (
          <Link href="/oggi" className="hidden items-center gap-1.5 text-sm text-pearl-3 hover:text-pearl sm:flex">
            <ArrowLeft className="size-4" aria-hidden /> Torna all’app
          </Link>
        ) : null}
        <UserMenu
          name={user.displayName}
          subtitle={user.role === 'admin' ? 'Amministratore' : 'Revisore medico'}
          appLinks={studies}
        />
      </header>
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-16 pt-6 md:px-8">{children}</main>
    </div>
  );
}
