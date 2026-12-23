import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { gateway } from '@/server/ai';
import { aiOverview, awaitsAdmin } from '@/server/admin';
import { listReviewers, reviewOverview } from '@/server/review';
import { requireStudent } from '@/server/session';
import { formatDateTime } from '@/lib/format';
import { Badge, EmptyState, LinkButton, Meter, Notice, PageHeader, Panel, Stat } from '@/components/ui';
import { ClaimAdmin } from './ClaimAdmin';
import { KillSwitch } from './KillSwitch';
import { Reviewers } from './Reviewers';

export const metadata: Metadata = { title: 'Admin' };

const TASKS: Record<string, string> = {
  tutor_chat: 'Conversazione',
  deep_explanation: 'Spiegazione approfondita',
  oral_evaluation: 'Valutazione orale',
  case_debrief: 'Debriefing caso clinico',
};

export default async function AdminPage() {
  const user = await requireStudent();
  if (user.role !== 'admin') {
    if (await awaitsAdmin()) return <ClaimAdmin />;
    notFound();
  }
  const [status, overview, reviewers, review] = await Promise.all([gateway().status(), aiOverview(), listReviewers(), reviewOverview()]);
  const paidCalls = overview.byTask.filter((r) => r.provider !== 'local');
  const localCalls = overview.byTask.filter((r) => r.provider === 'local').reduce((s, r) => s + r.n, 0);
  const errors = overview.byTask.filter((r) => r.status !== 'ok').reduce((s, r) => s + r.n, 0);

  return (
    <>
      <PageHeader
        eyebrow="Amministrazione"
        title="AI e revisione sotto controllo."
        description="Modalità attiva, spesa del mese rispetto al budget, revisori medici, traffico per compito e registro delle azioni. Il kill switch riporta tutti al Professore offline gratuito."
        actions={<KillSwitch initial={status.killSwitch} />}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Modalità" value={status.mode === 'paid' ? (status.killSwitch ? 'Sospesa' : 'AI esterna') : 'Solo offline'} hint={status.models ? status.models.chat : 'nessuna chiave API configurata'} />
        <Stat
          label={`Spesa ${status.month}`}
          value={status.spentEur.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 })}
          hint={`budget ${status.budgetEur.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}`}
        />
        <Stat label="Risposte offline" value={localCalls.toLocaleString('it-IT')} hint="questo mese, costo zero" />
        <Stat label="Utenti registrati" value={overview.users.toLocaleString('it-IT')} hint={`${errors} errori o blocchi AI nel mese`} />
      </div>
      {status.mode === 'paid' ? (
        <Panel title="Budget mensile" className="mb-6">
          <Meter value={status.spentEur} max={status.budgetEur || 1} tone={status.spentEur > status.budgetEur * 0.8 ? 'warn' : 'violet'} label="Spesa AI del mese" />
          <p className="mt-2 text-xs text-pearl-3">Al raggiungimento del budget tutte le richieste passano automaticamente al Professore offline.</p>
        </Panel>
      ) : (
        <Notice className="mb-6">
          Nessun fornitore AI a pagamento è configurato: tutte le risposte arrivano dal Professore offline. Per attivarlo servono una chiave API lato server e un
          budget mensile maggiore di zero (vedi docs/COST_TRACKER.md); nessuna spesa avviene senza.
        </Notice>
      )}

      <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section id="revisori" className="scroll-mt-20">
          <Panel
            title="Revisori medici"
            eyebrow={`${review.totals.approved} di ${review.total} contenuti approvati`}
            actions={
              <LinkButton href="/revisione" size="sm">
                Apri la console
              </LinkButton>
            }
          >
            <Reviewers reviewers={reviewers} />
          </Panel>
        </section>
        <Panel title="Stato della revisione" eyebrow="Contenuti curati">
          <ul className="flex flex-col gap-2 text-sm">
            <li className="flex justify-between gap-3">
              <span className="text-pearl-2">Da rivedere</span>
              <span className="tabular text-pearl">{review.totals.unreviewed}</span>
            </li>
            <li className="flex justify-between gap-3">
              <span className="text-pearl-2">Cambiati dopo la revisione</span>
              <span className="tabular text-pearl">{review.totals.stale}</span>
            </li>
            <li className="flex justify-between gap-3">
              <span className="text-pearl-2">Modifiche richieste</span>
              <span className="tabular text-pearl">{review.totals.changes_requested}</span>
            </li>
            <li className="flex justify-between gap-3">
              <span className="text-pearl-2">Approvati</span>
              <span className="tabular text-pearl">{review.totals.approved}</span>
            </li>
          </ul>
          <p className="mt-3 text-xs text-pearl-3">L’elenco delle correzioni per il team contenuti si esporta dalla console.</p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Panel title="Traffico per compito" eyebrow="Questo mese">
          {overview.byTask.length === 0 ? (
            <EmptyState title="Nessuna richiesta questo mese" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-pearl-3">
                  <tr>
                    <th className="pb-2 font-normal">Fornitore</th>
                    <th className="pb-2 font-normal">Compito</th>
                    <th className="pb-2 font-normal">Esito</th>
                    <th className="pb-2 text-right font-normal">Richieste</th>
                    <th className="pb-2 text-right font-normal">Da cache</th>
                    <th className="pb-2 text-right font-normal">Latenza media</th>
                    <th className="pb-2 text-right font-normal">Costo</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.byTask.map((r, i) => (
                    <tr key={i} className="border-t border-hairline">
                      <td className="py-2 text-pearl-2">{r.provider === 'local' ? 'Offline' : r.provider}</td>
                      <td className="py-2 text-pearl-2">{TASKS[r.task] ?? r.task}</td>
                      <td className="py-2">
                        <Badge tone={r.status === 'ok' ? 'ok' : r.status === 'blocked' ? 'warn' : 'critical'}>{r.status}</Badge>
                      </td>
                      <td className="py-2 text-right tabular text-pearl">{r.n}</td>
                      <td className="py-2 text-right tabular text-pearl-3">{r.cached}</td>
                      <td className="py-2 text-right tabular text-pearl-3">{r.latency} ms</td>
                      <td className="py-2 text-right tabular text-pearl-3">{r.cost.toLocaleString('it-IT', { maximumFractionDigits: 4 })} €</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {paidCalls.length === 0 && overview.byTask.length > 0 ? <p className="mt-3 text-xs text-pearl-3">Nessuna chiamata a pagamento questo mese.</p> : null}
        </Panel>
        <Panel title="Registro" eyebrow="Ultime 20 azioni">
          {overview.audit.length === 0 ? (
            <p className="text-sm text-pearl-3">Nessuna azione registrata.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {overview.audit.map((a) => (
                <li key={a.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-pearl">{a.action}</span>
                    <span className="text-xs text-pearl-3">{formatDateTime(a.createdAt)}</span>
                  </div>
                  {a.target ? <div className="truncate font-mono text-[11px] text-pearl-3">{a.target}</div> : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
