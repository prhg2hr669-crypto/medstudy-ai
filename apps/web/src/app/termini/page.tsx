import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Termini di servizio' };

export default function Terms() {
  return (
    <LegalPage title="Termini di servizio">
      <h2>Scopo del servizio</h2>
      <p>
        MedStudy AI è una piattaforma educativa per studenti di Medicina e Chirurgia. Simulazioni, modelli fisiologici, casi clinici e risposte del
        professore servono a studiare: non sono strumenti per la diagnosi, la prognosi o la terapia di pazienti reali e non sostituiscono i testi
        adottati dal tuo corso né il giudizio dei docenti.
      </p>
      <h2>Contenuti</h2>
      <ul>
        <li>Le schede curate sono scritte a partire da testi e linee guida di riferimento indicati in ogni scheda e restano in stato di “bozza” finché un medico revisore non le valida.</li>
        <li>Le risposte generate dall’AI sono marcate in viola, riportano le fonti e il livello di incertezza; possono contenere errori.</li>
        <li>I contenuti generati dai tuoi documenti (riassunti, flashcard, domande) derivano dal tuo testo e non sono verificati dalla piattaforma.</li>
      </ul>
      <h2>Piani</h2>
      <p>
        Oggi è disponibile solo il piano Free e nessun pagamento viene richiesto. I prezzi indicati per Premium e Pro sono ipotesi in fase di test.
      </p>
      <h2>Uso corretto</h2>
      <p>Non caricare materiale protetto che non hai diritto di usare, né dati personali di terzi o di pazienti.</p>
      <h2>Attribuzioni</h2>
      <p>
        Il modello 3D del cuore deriva dalla 3D Reference Object Library dello Human Reference Atlas (HuBMAP), distribuita con licenza Creative
        Commons Attribution 4.0 (CC BY 4.0). L’abbiamo modificato: camere e vasi sono uniti in un solo tessuto, semplificati e compressi per il
        web, corretti dove le misure pubblicate lo richiedono e completati con parti schematiche, segnalate nelle schede delle strutture.
      </p>
    </LegalPage>
  );
}
