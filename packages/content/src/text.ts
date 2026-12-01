/**
 * Text normalisation shared by every matcher (completion answers, oral-exam
 * key points, retrieval): lower case, no accents, typographic punctuation
 * folded to ASCII, single spaces.
 */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/æ/g, 'ae')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** True when every group has at least one variant contained in the text. */
export function matchesKeywordGroups(normalizedText: string, groups: string[][]): boolean {
  return groups.every((group) => group.some((variant) => containsTerm(normalizedText, normalizeText(variant))));
}

/**
 * Stem match: the variant must start at a word boundary. Short variants
 * (up to 3 characters, e.g. "s1", "pr", "na") must also end at a word
 * boundary, so "pr" does not match "prima".
 */
export function containsTerm(normalizedText: string, variant: string): boolean {
  if (!variant) return false;
  const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tail = variant.length <= 3 ? '(?![a-z0-9])' : '';
  return new RegExp(`(?<![a-z0-9])${escaped}${tail}`).test(normalizedText);
}
