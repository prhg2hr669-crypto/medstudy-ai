'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button, Field, PageHeader, Panel, inputClass } from '@/components/ui';

/** Seen only while the server waits for its administrator: whoever knows the code set on it takes the role. */
export function ClaimAdmin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <PageHeader
        eyebrow="Amministrazione"
        title="Questa app non ha ancora un amministratore."
        description="Lo diventa chi conosce il codice impostato sul server, una volta sola: dopo il primo uso il codice non apre più nulla."
      />
      <Panel title="Codice di amministrazione" className="max-w-xl">
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const code = String(new FormData(e.currentTarget).get('code') ?? '');
            setBusy(true);
            setError(null);
            try {
              await api('/admin/claim', { body: { code } });
              router.refresh();
            } catch (err) {
              setError(errorMessage(err));
              setBusy(false);
            }
          }}
        >
          <Field label="Codice" hint="È il valore di MEDSTUDY_ADMIN_CODE nella configurazione del server." error={error}>
            <input name="code" type="password" required autoComplete="off" className={inputClass} />
          </Field>
          <Button type="submit" variant="primary" loading={busy} className="self-start">
            <KeyRound className="size-4" aria-hidden /> Diventa amministratore
          </Button>
        </form>
      </Panel>
    </>
  );
}
