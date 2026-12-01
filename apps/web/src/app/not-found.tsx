import { LinkButton } from '@/components/ui';
import { StatusPage } from '@/components/StatusPage';

export default function NotFound() {
  return (
    <StatusPage
      standalone
      eyebrow="Errore 404"
      title="Questa pagina non esiste."
      actions={
        <>
          <LinkButton href="/oggi" variant="primary">
            Torna a studiare
          </LinkButton>
          <LinkButton href="/">Pagina iniziale</LinkButton>
        </>
      }
    >
      <p>Il link potrebbe essere vecchio o scritto male.</p>
    </StatusPage>
  );
}
