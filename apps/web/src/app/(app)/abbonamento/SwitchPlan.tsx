'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import { Button } from '@/components/ui';

export function SwitchPlan({ plan, name, current, allowed }: { plan: string; name: string; current: boolean; allowed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (current)
    return (
      <Button disabled className="w-full">
        Piano attivo
      </Button>
    );
  if (!allowed)
    return (
      <Button disabled className="w-full" title="I pagamenti non sono ancora attivi">
        Pagamenti non ancora attivi
      </Button>
    );
  return (
    <div className="flex flex-col gap-1.5">
      <Button
        variant="secondary"
        className="w-full"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await api('/subscription', { body: { plan } });
            router.refresh();
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        Prova {name} (sviluppo, senza pagamento)
      </Button>
      {error ? <span className="text-xs text-critical">{error}</span> : null}
    </div>
  );
}
