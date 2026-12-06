import type { Metadata } from 'next';
import { requireStudent } from '@/server/session';
import { diagnosticQuestions } from '@/server/diagnostic';
import { Logo } from '@/components/shell/AppShell';
import { Diagnostic } from './Diagnostic';

export const metadata: Metadata = { title: 'Verifica iniziale' };
export const dynamic = 'force-dynamic';

export default async function DiagnosticPage() {
  await requireStudent();
  return (
    <div className="relative min-h-dvh">
      <div className="hero-aurora pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <div className="mx-auto max-w-2xl px-5 py-10">
        <div className="mb-8 flex items-center gap-2.5">
          <Logo className="size-7" />
          <span className="wordmark text-xs text-pearl">MedStudy AI</span>
        </div>
        <Diagnostic questions={await diagnosticQuestions()} />
      </div>
    </div>
  );
}
