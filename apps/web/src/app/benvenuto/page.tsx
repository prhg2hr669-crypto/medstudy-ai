import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SUBJECTS, UNIVERSITIES } from '@medstudy/content';
import { STRATEGY_INFO, TEACHING_STRATEGIES } from '@medstudy/ai';
import { requireUser } from '@/server/session';
import { Logo } from '@/components/shell/AppShell';
import { Onboarding } from './Onboarding';

export const metadata: Metadata = { title: 'Benvenuto' };
export const dynamic = 'force-dynamic';

export default async function Welcome() {
  const user = await requireUser();
  if (user.profile?.onboardingCompletedAt) redirect('/oggi');
  return (
    <div className="relative min-h-dvh">
      <div className="hero-aurora pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <div className="mx-auto max-w-2xl px-5 py-10">
        <div className="mb-8 flex items-center gap-2.5">
          <Logo className="size-7" />
          <span className="wordmark text-xs text-pearl">MedStudy AI</span>
        </div>
        <Onboarding
          name={user.displayName}
          universities={UNIVERSITIES.map((u) => ({ id: u.id, label: `${u.name} (${u.city})` }))}
          subjects={SUBJECTS.map((s) => ({ id: s.id, label: s.name, year: s.typicalYear, covered: !!s.rootTopicId }))}
          strategies={TEACHING_STRATEGIES.map((id) => ({ id, label: STRATEGY_INFO[id].label, description: STRATEGY_INFO[id].description }))}
        />
      </div>
    </div>
  );
}
