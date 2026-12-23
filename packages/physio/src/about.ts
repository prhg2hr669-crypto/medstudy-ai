/**
 * "About this model" — shown to students wherever the model drives a view.
 * Facts about the implementation, not marketing.
 */
export const MODEL_ABOUT = {
  title: 'Il modello fisiologico',
  version: '0.2.0',
  status: 'Bozza didattica in attesa di revisione medica',
  summary:
    'Modello a parametri concentrati (0D) della circolazione a circuito chiuso: quattro camere a elastanza tempo-variante, quattro valvole come diodi con resistenza, circolazione sistemica con radice aortica, inertanza e arterie distali, circolazione polmonare e venosa. Integrato con Runge–Kutta del 4° ordine a passo 0,5 ms.',
  assumptions: [
    'Le camere seguono P = E(t)·(V − V0); la curva E(t) ventricolare è la "doppia Hill" di Stergiopulos et al. (1996).',
    'I tempi sistolici scalano con la radice dell’intervallo RR (come il QT nella formula di Bazett): ad alta frequenza si accorcia soprattutto la diastole.',
    'Le valvole sono ideali (diodi con resistenza); il rigurgito è una conduttanza inversa costante.',
    'La radice aortica, l’inertanza della colonna di sangue e la compliance distale formano una rete C–L–C che produce l’incisura dicrota. L’impedenza caratteristica dell’aorta è il 6% delle resistenze periferiche (nei mammiferi è circa il 5–7%, Westerhof et al. 2009).',
    'Il ventricolo destro usa la stessa curva di attivazione del sinistro.',
  ],
  limits: [
    'Nessuna regolazione nervosa o ormonale (baroriflesso, simpatico, RAAS).',
    'Nessun modello cellulare (calcio, potenziale d’azione) e nessuna interazione tra i ventricoli attraverso il setto o il pericardio.',
    'Nessuna onda riflessa dalle arterie periferiche: la spalla tardiva della pressione aortica, che negli adulti cresce con l’età, non compare.',
    'L’ECG è sintetico (somma di gaussiane, McSharry et al. 2003), allineato ai tempi del modello: non è un tracciato registrato.',
    'I valori sono di un adulto sano generico, non di un paziente; servono a capire meccanismi, non a fare diagnosi.',
  ],
  references: [
    'Stergiopulos N, Meister JJ, Westerhof N. Determinants of stroke volume and systolic and diastolic aortic pressure. Am J Physiol 1996;270:H2050–H2059.',
    'Westerhof N, Lankhaar JW, Westerhof BE. The arterial Windkessel. Med Biol Eng Comput 2009;47:131–141.',
    'Mynard JP, Davidson MR, Penny DJ, Smolich JJ. A simple, versatile valve model for use in lumped parameter and one-dimensional cardiovascular models. Int J Numer Method Biomed Eng 2012;28:626–641.',
    'McSharry PE, Clifford GD, Tarassenko L, Smith LA. A dynamical model for generating synthetic electrocardiogram signals. IEEE Trans Biomed Eng 2003;50:289–294.',
    'Suga H, Sagawa K. Instantaneous pressure-volume relationships and their ratio in the excised, supported canine left ventricle. Circ Res 1974;35:117–126.',
  ],
  referencesNote: 'Riferimenti da verificare dal revisore medico prima della pubblicazione.',
} as const;
