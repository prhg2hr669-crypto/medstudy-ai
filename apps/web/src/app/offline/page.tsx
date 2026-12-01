import type { Metadata } from 'next';
import { StatusPage } from '@/components/StatusPage';
import { Retry } from './Retry';

export const metadata: Metadata = { title: 'Sei offline', robots: { index: false } };

/** Served by the service worker when a page is opened without a connection. */
export default function OfflinePage() {
  return (
    <StatusPage standalone eyebrow="Nessuna connessione" title="Sei offline." actions={<Retry />}>
      <p>
        MedStudy AI salva i tuoi progressi e prepara lezioni, quiz e casi sul server, quindi senza rete non può aprire questa pagina.
        Appena torni online riprendi da dove eri: niente di quello che hai già salvato va perso.
      </p>
    </StatusPage>
  );
}
