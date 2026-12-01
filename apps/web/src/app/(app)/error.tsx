'use client';

import { useEffect } from 'react';
import { RotateCw } from 'lucide-react';
import { Button, LinkButton } from '@/components/ui';
import { StatusPage } from '@/components/StatusPage';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatusPage
      eyebrow="Qualcosa non ha funzionato"
      title="Questa pagina si è bloccata."
      actions={
        <>
          <Button variant="primary" onClick={reset}>
            <RotateCw className="size-4" aria-hidden /> Riprova
          </Button>
          <LinkButton href="/oggi">Vai a Oggi</LinkButton>
        </>
      }
      detail={error.digest ? `Codice da citare se scrivi al supporto: ${error.digest}` : null}
    >
      <p>I progressi già salvati restano al sicuro. Riprova; se succede ancora, ricarica la pagina o torna più tardi.</p>
    </StatusPage>
  );
}
