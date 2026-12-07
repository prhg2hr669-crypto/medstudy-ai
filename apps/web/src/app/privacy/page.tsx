import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Informativa privacy' };

export default function Privacy() {
  return (
    <LegalPage title="Informativa privacy">
      <h2>Quali dati trattiamo</h2>
      <ul>
        <li>Account: nome, email, password (conservata solo come hash scrypt, mai in chiaro).</li>
        <li>Profilo di studio: ateneo, anno, strategia di insegnamento preferita, minuti giornalieri, esami e date.</li>
        <li>Attività di apprendimento: risposte a quiz e interrogazioni, ripassi delle flashcard, decisioni nei casi simulati, esperimenti.</li>
        <li>
          Documenti che carichi: testo estratto, pagine e analisi, usati solo per il tuo studio. Il testo delle pagine scansionate è riconosciuto (OCR) nel tuo
          browser, senza servizi esterni; del file caricato conserviamo solo il testo, non il file.
        </li>
        <li>Consensi, con data e versione.</li>
        <li>
          Solo per i medici revisori: le decisioni di revisione dei contenuti, con il nome scelto per la firma, la data, le verifiche spuntate e le
          note. Il nome compare agli studenti sui contenuti approvati.
        </li>
      </ul>
      <h2>Cosa non facciamo</h2>
      <ul>
        <li>Nessuna pubblicità e nessuna vendita di dati.</li>
        <li>Nessun dato di pazienti reali: la piattaforma è solo didattica e ti chiediamo di non inserirne.</li>
        <li>Nessun invio dei tuoi testi a fornitori di intelligenza artificiale senza il tuo consenso esplicito (Profilo › Privacy).</li>
      </ul>
      <h2>Professore AI</h2>
      <p>
        Per default risponde il professore offline, che lavora sulle schede curate dentro la piattaforma: i tuoi messaggi non lasciano il server. Se
        il servizio AI a pagamento è attivo e tu dai il consenso, i messaggi e i brani pertinenti dei tuoi documenti vengono inviati al fornitore del
        modello (Anthropic) per generare la risposta. Puoi revocare il consenso in qualsiasi momento.
      </p>
      <h2>Riconoscimento vocale</h2>
      <p>
        Nell’esame orale puoi dettare le risposte usando il riconoscimento vocale del tuo browser. È una funzione del browser, non di MedStudy AI: in
        alcuni browser (per esempio Chrome) l’audio viene elaborato dai server del produttore del browser. Puoi sempre rispondere per iscritto.
      </p>
      <h2>I tuoi diritti</h2>
      <p>
        Da Profilo › Dati puoi scaricare in qualsiasi momento tutti i dati che ti riguardano in formato JSON (portabilità) ed eliminare l’account con
        tutti i dati collegati (cancellazione). I conteggi di utilizzo dell’AI restano solo in forma anonima, senza collegamento al tuo account. Per i
        medici revisori, le decisioni già firmate restano nello storico della revisione con il nome della firma, scollegate dall’account: documentano
        chi ha validato quale versione di un contenuto didattico.
      </p>
      <h2>Conservazione e sicurezza</h2>
      <p>
        I dati restano finché mantieni l’account. Le sessioni scadono dopo 30 giorni; i cookie di sessione sono httpOnly e non accessibili da script.
      </p>
    </LegalPage>
  );
}
