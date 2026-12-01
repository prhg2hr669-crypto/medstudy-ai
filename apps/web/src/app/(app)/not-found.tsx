import { LinkButton } from '@/components/ui';
import { StatusPage } from '@/components/StatusPage';

/** Unknown case, topic or session inside the app: stay in the shell, offer the way back. */
export default function AppNotFound() {
  return (
    <StatusPage
      eyebrow="Errore 404"
      title="Qui non c’è niente da studiare."
      actions={
        <>
          <LinkButton href="/oggi" variant="primary">
            Vai a Oggi
          </LinkButton>
          <LinkButton href="/argomenti">Tutti gli argomenti</LinkButton>
        </>
      }
    >
      <p>L’argomento, il caso o la sessione che cerchi non esiste, oppure il link è incompleto.</p>
    </StatusPage>
  );
}
