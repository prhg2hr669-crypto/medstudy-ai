'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Power } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button } from '@/components/ui';

export function KillSwitch({ initial }: { initial: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant={on ? 'primary' : 'danger'}
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await api('/admin/ai', { body: { killSwitch: !on } });
            setOn(!on);
            router.refresh();
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Power className="size-4" aria-hidden /> {on ? 'Riattiva l’AI esterna' : 'Kill switch: solo offline'}
      </Button>
      {error ? <span className="text-xs text-critical">{error}</span> : null}
    </div>
  );
}
