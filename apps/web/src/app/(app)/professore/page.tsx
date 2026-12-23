import type { Metadata } from 'next';
import { STRATEGY_INFO, TEACHING_STRATEGIES } from '@medstudy/ai';
import { TOPIC_BY_ID } from '@medstudy/content';
import { gateway } from '@/server/ai';
import { requireStudent } from '@/server/session';
import { cardTopics } from '@/server/content';
import { ProfessorChat } from '@/components/professor/ProfessorChat';
import { Badge, Meter, PageHeader, Panel } from '@/components/ui';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Professore' };

export default async function ProfessorPage({ searchParams }: { searchParams: Promise<{ q?: string; topic?: string }> }) {
  const user = await requireStudent();
  const { q, topic } = await searchParams;
  const topicId = topic && TOPIC_BY_ID.has(topic) ? topic : undefined;
  const [status, usage] = await Promise.all([gateway().status(), gateway().usageFor(user.id, user.plan)]);
  const paidReady = status.mode === 'paid' && !status.killSwitch;
  return (
    <>
      <PageHeader
        eyebrow="Professore"
        title={topicId ? TOPIC_BY_ID.get(topicId)!.titleIt : 'Chiedi, ragiona, fatti interrogare.'}
        description="Ogni risposta indica da dove viene e quanto è sicura. Se non ha materiale su una domanda, il professore lo dice invece di improvvisare."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="panel flex h-[calc(100dvh-260px)] min-h-[520px] flex-col p-4 md:p-5">
          <ProfessorChat
            environment="professor"
            topicId={topicId}
            defaultStrategy={user.profile?.teachingStrategy ?? 'patient'}
            initialQuestion={q}
            cardTopics={cardTopics()}
            className="h-full"
            suggestions={[
              'Spiegami il ciclo cardiaco partendo dalle valvole',
              'Perché nello STEMI anteriore si sopraslivella il tratto ST in V1–V4?',
              'Interrogami sulla legge di Frank–Starling',
              'Che differenza c’è tra precarico e postcarico?',
            ]}
          />
        </div>
        <aside className="flex flex-col gap-4">
          <Panel eyebrow="Chi ti risponde">
            {paidReady && user.aiProcessing ? (
              <>
                <Badge tone="violet">Professore AI attivo</Badge>
                <p className="mt-2 text-sm text-pearl-2">
                  Messaggi usati questo mese: {usage.messagesUsed} di {usage.messagesQuota}.
                </p>
                <div className="mt-2">
                  <Meter value={usage.messagesUsed} max={usage.messagesQuota} tone="violet" label="Messaggi AI usati" />
                </div>
              </>
            ) : (
              <>
                <Badge>Professore offline</Badge>
                <p className="mt-2 text-sm leading-relaxed text-pearl-2">
                  Risponde dalle schede curate della piattaforma e dai tuoi documenti, senza inviare i tuoi testi all’esterno. È gratuito e senza limiti.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-pearl-3">
                  {status.mode === 'paid'
                    ? user.aiProcessing
                      ? 'Il Professore AI è sospeso in questo momento.'
                      : 'Per usare il Professore AI serve il tuo consenso in Profilo › Privacy.'
                    : 'Il Professore AI (modello linguistico) non è attivo su questa installazione.'}
                </p>
              </>
            )}
          </Panel>
          <Panel eyebrow="Strategie">
            <ul className="flex flex-col gap-3">
              {TEACHING_STRATEGIES.map((s) => (
                <li key={s}>
                  <div className="text-sm font-medium text-pearl">{STRATEGY_INFO[s].label}</div>
                  <div className="text-xs leading-relaxed text-pearl-3">{STRATEGY_INFO[s].description}</div>
                </li>
              ))}
            </ul>
          </Panel>
          <p className="px-1 text-xs leading-relaxed text-pearl-3">
            Solo per lo studio: il professore rifiuta richieste su pazienti reali. Le schede sono bozze in attesa di revisione medica.{' '}
            <Link href="/privacy" className="underline hover:text-pearl-2">
              Privacy
            </Link>
          </p>
        </aside>
      </div>
    </>
  );
}
