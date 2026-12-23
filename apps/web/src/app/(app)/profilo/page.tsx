import type { Metadata } from 'next';
import Link from 'next/link';
import { DEGREE_PROGRAMS, UNIVERSITIES } from '@medstudy/content';
import { PLANS, STRATEGY_INFO, TEACHING_STRATEGIES } from '@medstudy/ai';
import { gateway } from '@/server/ai';
import { requireStudent } from '@/server/session';
import { Badge, PageHeader, Panel } from '@/components/ui';
import { AiConsent, DangerZone, ProfileForm } from './ProfileForms';

export const metadata: Metadata = { title: 'Profilo' };

export default async function ProfilePage() {
  const user = await requireStudent();
  const status = await gateway().status();
  const p = user.profile;
  return (
    <>
      <PageHeader
        eyebrow="Profilo"
        title={user.displayName}
        description="Il tuo percorso, il modo in cui preferisci imparare e il controllo completo sui tuoi dati."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          <ProfileForm
            universities={UNIVERSITIES.map((u) => ({ id: u.id, label: `${u.name} (${u.city})` }))}
            programs={DEGREE_PROGRAMS.map((d) => ({ id: d.id, label: d.name }))}
            strategies={TEACHING_STRATEGIES.map((id) => ({ id, label: STRATEGY_INFO[id].label, description: STRATEGY_INFO[id].description }))}
            initial={{
              universityId: p?.universityId ?? (p?.universityName ? 'other' : ''),
              universityName: p?.universityName ?? '',
              degreeProgramId: p?.degreeProgramId ?? 'lm41',
              academicYear: p?.academicYear ?? 2,
              teachingStrategy: p?.teachingStrategy ?? 'patient',
              dailyMinutes: p?.dailyMinutes ?? 90,
            }}
          />
          <section id="privacy" className="scroll-mt-24">
            <AiConsent initial={user.aiProcessing} paidAvailable={status.mode === 'paid'} />
          </section>
          <DangerZone />
        </div>
        <aside className="flex flex-col gap-4">
          <Panel title="Account">
            <dl className="flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-xs text-pearl-3">Email</dt>
                <dd className="break-all text-pearl">{user.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-pearl-3">Piano</dt>
                <dd className="flex items-center gap-2 text-pearl">
                  {PLANS[user.plan].name}
                  <Link href="/abbonamento" className="text-xs text-ice hover:underline">
                    Gestisci
                  </Link>
                </dd>
              </div>
              {user.role === 'admin' ? (
                <div>
                  <dt className="text-xs text-pearl-3">Ruolo</dt>
                  <dd>
                    <Badge tone="violet">Amministratore</Badge>
                  </dd>
                </div>
              ) : null}
            </dl>
          </Panel>
          <Panel title="I tuoi dati" eyebrow="GDPR">
            <p className="text-sm leading-relaxed text-pearl-2">
              Puoi scaricare in qualsiasi momento tutto ciò che conserviamo su di te: profilo, esami, risposte, flashcard, documenti (testo estratto),
              interrogazioni e simulazioni.
            </p>
            <a href="/api/v1/profile/export" className="mt-4 inline-flex text-sm text-ice hover:underline" download>
              Scarica i miei dati (JSON)
            </a>
            <p className="mt-4 text-xs text-pearl-3">
              Dettagli nell’<Link href="/privacy" className="underline">informativa privacy</Link>.
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}
