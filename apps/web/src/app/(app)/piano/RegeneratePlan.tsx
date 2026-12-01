'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button } from '@/components/ui';

export function RegeneratePlan() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1.5">
      <Button
        variant="secondary"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setMessage(null);
          try {
            const r = await api<{ overflow: unknown[]; items: number }>('/plan', { method: 'POST' });
            setMessage(
              r.overflow.length
                ? `${r.overflow.length === 1 ? 'Un’attività non entra' : `${r.overflow.length} attività non entrano`} nel tempo disponibile: aumenta i minuti giornalieri dal profilo.`
                : 'Piano aggiornato sui tuoi progressi.',
            );
            router.refresh();
          } catch (e) {
            setMessage(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <RefreshCw className="size-4" aria-hidden /> Rigenera il piano
      </Button>
      {message ? (
        <p role="status" className="max-w-xs text-right text-xs text-pearl-3">
          {message}
        </p>
      ) : null}
    </div>
  );
}
