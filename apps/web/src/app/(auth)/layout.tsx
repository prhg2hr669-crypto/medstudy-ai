import Link from 'next/link';
import { Logo } from '@/components/shell/AppShell';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <div className="hero-aurora pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo className="size-7" />
          <span className="wordmark text-xs text-pearl">MedStudy AI</span>
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pb-16 pt-6 md:items-center md:pt-0">{children}</main>
    </div>
  );
}
