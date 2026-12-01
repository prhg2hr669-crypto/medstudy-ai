import Link from 'next/link';
import { Logo } from '@/components/shell/AppShell';
import { Notice } from '@/components/ui';

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <Link href="/" className="mb-10 flex items-center gap-2.5">
        <Logo className="size-7" />
        <span className="wordmark text-xs text-pearl">MedStudy AI</span>
      </Link>
      <h1 className="font-serif text-5xl text-pearl">{title}</h1>
      <Notice tone="warn" className="mt-6">
        Bozza preparata dal team di prodotto: va verificata da un consulente legale prima del lancio pubblico. Descrive con precisione cosa fa oggi
        l’applicazione.
      </Notice>
      <div className="prose-lumen mt-8 space-y-6 text-[15px] leading-relaxed text-pearl-2 [&_h2]:mt-8 [&_h2]:font-medium [&_h2]:text-pearl">{children}</div>
    </div>
  );
}
