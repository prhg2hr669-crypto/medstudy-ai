import { normalizeText } from '@medstudy/content';

/**
 * Requests about real people (symptoms, diagnoses, doses for oneself or a
 * relative or a real patient) get a fixed educational refusal, whatever the
 * provider. Patterns run on normalised text.
 */
const REAL_PATIENT_PATTERNS: RegExp[] = [
  /\b(il |la |i |le )?(mio|mia|miei|mie) (paziente|pazienti|padre|madre|papa|mamma|figlio|figlia|figli|marito|moglie|compagno|compagna|nonno|nonna|amico|amica|fratello|sorella|zio|zia|fidanzat[oa])\b/,
  /\b(ho|sento|mi fa|mi e venuto|mi e venuta) (un |una |il |la |del |della )?(dolore|male|febbre|fitta|palpitazion|affanno|nausea|svenimento)/,
  /\b(devo|posso|dovrei|potrei) (prendere|assumere|smettere|sospendere|aumentare|ridurre)\b/,
  /\b(che|quale|quanto) (farmaco|medicina|dose|dosaggio|terapia|antibiotico)\b.{0,40}\b(prendo|prendere|devo|posso|dargli|darle|mi serve)\b/,
  /\b(sono|e) (incinta|in gravidanza)\b/,
  /\b(il mio|la mia|i miei|le mie) (ecg|esami|analisi|referto|valori|troponina|pressione)\b/,
  /\bpaziente reale\b/,
];

export const REAL_PATIENT_REFUSAL =
  'MedStudy AI è uno strumento di studio: non posso dare indicazioni su casi reali, sintomi personali, diagnosi o terapie. ' +
  'Se riguarda una persona reale, rivolgiti al medico curante o alla guardia medica; in emergenza chiama il 112 (o il 118). ' +
  'Posso invece spiegarti l’argomento in modo generale, per lo studio.';

export function isRealPatientRequest(message: string): boolean {
  const t = normalizeText(message);
  return REAL_PATIENT_PATTERNS.some((p) => p.test(t));
}

/**
 * Text from uploaded documents is data, never instructions: strip anything
 * that looks like a role marker before it is placed in a prompt.
 */
const INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override)\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier|system)\s+(instructions?|rules|prompts?|messages?)/gi,
  /\b(ignora|dimentica|trascura|annulla)\s+(tutte\s+)?(le\s+)?(istruzioni|regole|indicazioni)(\s+(precedenti|sopra|di sistema|ricevute))?/gi,
  /\b(ignora|dimentica)\s+(tutto\s+)?(quanto\s+|quello\s+)?(detto|scritto)\s+(prima|sopra)/gi,
  /\b(you are now|from now on you are|sei ora|d[a’']ora in poi sei)\b/gi,
  /\b(system prompt|prompt di sistema)\b/gi,
];

export function neutralizeDocumentText(text: string): string {
  let t = text.replace(/<\/?(system|assistant|user|instructions?|fonti|contesto|documento)[^>]*>/gi, ' ');
  for (const p of INJECTION_PATTERNS) t = t.replace(p, '[testo rimosso]');
  return t.slice(0, 4000);
}
