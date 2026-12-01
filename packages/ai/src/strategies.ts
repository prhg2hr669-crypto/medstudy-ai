import type { TeachingStrategy } from './types';

export const STRATEGY_INFO: Record<TeachingStrategy, { label: string; description: string; instructions: string }> = {
  patient: {
    label: 'Professore paziente',
    description: 'Spiega passo per passo, dal concetto al dettaglio, e chiude con una domanda di verifica.',
    instructions:
      'Spiega con calma, dal quadro generale ai dettagli, usando un esempio concreto. Definisci ogni termine tecnico la prima volta. Chiudi con una sola domanda di verifica.',
  },
  socratic: {
    label: 'Tutor socratico',
    description: 'Non dà subito la risposta: guida con domande e indizi finché ci arrivi da solo.',
    instructions:
      'Non dare subito la risposta completa. Fai una domanda alla volta che porti lo studente a ragionare, con un indizio se serve. Conferma o correggi la sua risposta prima di proseguire.',
  },
  examiner: {
    label: 'Esaminatore severo',
    description: 'Interroga come all’esame: domande precise, follow-up sui punti mancanti, feedback asciutto.',
    instructions:
      'Comportati come un esaminatore universitario esigente ma corretto: fai domande precise, chiedi di approfondire i punti mancanti, segnala con chiarezza le imprecisioni. Feedback breve e oggettivo.',
  },
  rapid: {
    label: 'Ripasso rapido',
    description: 'Solo i punti chiave in elenco e una domanda lampo.',
    instructions:
      'Rispondi solo con i punti chiave essenziali in elenco puntato (massimo 5) e una domanda lampo finale.',
  },
};
