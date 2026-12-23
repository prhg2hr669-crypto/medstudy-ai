import type { Metadata } from 'next';
import { Check } from 'lucide-react';
import { PLANS, PLAN_IDS } from '@medstudy/ai';
import { gateway } from '@/server/ai';
import { documentsThisMonth } from '@/server/documents';
import { planSwitchAllowed } from '@/server/profile';
import { requireStudent } from '@/server/session';
import { Badge, Meter, Notice, PageHeader, Panel, cx } from '@/components/ui';
import { SwitchPlan } from './SwitchPlan';

export const metadata: Metadata = { title: 'Abbonamento' };

/** Features that need the paid language model, which is not active by default. */
const NEEDS_AI = /Professore AI|voce/i;

function eur(n: number): string {
  return n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0 });
}

export default async function SubscriptionPage() {
  const user = await requireStudent();
  const [status, usage, docs] = await Promise.all([gateway().status(), gateway().usageFor(user.id, user.plan), documentsThisMonth(user.id)]);
  const current = PLANS[user.plan];
  const paid = status.mode === 'paid';
  const canSwitch = planSwitchAllowed(user.role);

  return (
    <>
      <PageHeader
        eyebrow="Abbonamento"
        title="Lo studio è gratis. Paghi solo l’AI che usi di più."
        description="HeartLab, ospedale virtuale, quiz, flashcard, piano, orale con griglia e Professore offline sono inclusi in ogni piano, senza limiti. I piani a pagamento aggiungono il Professore AI e più documenti."
      />
      <Notice tone="warn" className="mb-6">
        I pagamenti non sono attivi: nessun addebito è possibile e i prezzi sono ipotesi in fase di test.
        {paid ? '' : ' Anche il Professore AI non è ancora attivo, quindi le funzioni che lo richiedono sono indicate come «in arrivo».'}
      </Notice>

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <Panel title={`Piano attuale: ${current.name}`} eyebrow="Utilizzo di questo mese">
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="text-pearl-2">Documenti caricati</span>
                <span className="tabular text-pearl-3">
                  {docs} di {current.quotas.documentsPerMonth}
                </span>
              </div>
              <Meter value={docs} max={current.quotas.documentsPerMonth} tone={docs >= current.quotas.documentsPerMonth ? 'warn' : 'ice'} label="Documenti caricati" />
            </div>
            <div>
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="text-pearl-2">Messaggi al Professore AI</span>
                <span className="tabular text-pearl-3">{paid ? `${usage.messagesUsed} di ${usage.messagesQuota}` : 'non attivo'}</span>
              </div>
              <Meter value={paid ? usage.messagesUsed : 0} max={usage.messagesQuota || 1} tone="violet" label="Messaggi AI usati" />
            </div>
          </div>
        </Panel>
        <Panel title="Cosa resta gratuito, sempre" eyebrow="Incluso">
          <ul className="grid grid-cols-1 gap-2 text-sm text-pearl-2 sm:grid-cols-2">
            {['Professore offline', 'HeartLab e BioLab', 'Ospedale virtuale', 'Quiz e flashcard', 'Orale con griglia', 'Piano e progressi'].map((f) => (
              <li key={f} className="flex items-center gap-2">
                <Check className="size-4 text-ok" aria-hidden /> {f}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {PLAN_IDS.map((id) => {
          const plan = PLANS[id];
          const isCurrent = id === user.plan;
          return (
            <section
              key={id}
              className={cx('panel relative flex flex-col gap-4 p-6', id === 'premium' && 'border-ice/40', isCurrent && 'shadow-[0_0_0_1px_rgb(88_213_232/0.35)]')}
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-serif text-3xl text-pearl">{plan.name}</h2>
                {isCurrent ? <Badge tone="ice">Il tuo piano</Badge> : id === 'premium' ? <Badge>Pensato per un esame</Badge> : null}
              </div>
              <p className="text-sm leading-relaxed text-pearl-2">{plan.tagline}</p>
              <div>
                <span className="text-3xl font-medium text-pearl">{plan.priceMonthlyEur ? eur(plan.priceMonthlyEur) : 'Gratis'}</span>
                {plan.priceMonthlyEur ? <span className="text-sm text-pearl-3"> /mese</span> : null}
                {plan.priceAnnualEur ? <p className="mt-1 text-xs text-pearl-3">oppure {eur(plan.priceAnnualEur)} all’anno</p> : null}
              </div>
              <ul className="flex flex-1 flex-col gap-2 text-sm">
                {plan.features.map((f) => {
                  const pending = !paid && NEEDS_AI.test(f);
                  return (
                    <li key={f} className={cx('flex gap-2', pending ? 'text-pearl-3' : 'text-pearl-2')}>
                      <Check className={cx('mt-0.5 size-4 shrink-0', pending ? 'text-pearl-3' : 'text-ice')} aria-hidden />
                      <span>
                        {f}
                        {pending ? <span className="ml-1.5 text-xs">(in arrivo)</span> : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <SwitchPlan plan={id} name={plan.name} current={isCurrent} allowed={canSwitch} />
            </section>
          );
        })}
      </div>
      {canSwitch ? (
        <p className="mt-4 text-xs text-pearl-3">
          Cambio di piano abilitato solo per sviluppo e amministrazione, senza pagamento: serve a provare quote e funzioni dei diversi piani.
        </p>
      ) : null}
    </>
  );
}
