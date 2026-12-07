import vendor from './vendor-assets.json';

/**
 * Text recognition (OCR) of scanned PDF pages, shared by the browser, which
 * runs it, and the server, which only accepts it for pages that have no text
 * of their own. Pure functions and constants only.
 */

/** Same rule as the document analysis (@medstudy/ai): under 20 characters a page counts as empty. */
export const MIN_PAGE_CHARS = 20;

/** Below this mean confidence, a page's sentences are not turned into flashcards or quiz questions. */
export const OCR_MIN_CARD_CONFIDENCE = 80;

/** At most this much recognised text per page is kept (a dense A4 page holds about 5,000 characters). */
export const OCR_MAX_PAGE_CHARS = 20_000;

export const OCR_ENGINE = `Tesseract ${vendor.tesseract} (italiano)`;

/** Self-hosted assets, copied by scripts/vendor-assets.mjs. */
export const OCR_ASSETS = {
  workerPath: `/vendor/tesseract-${vendor.tesseract}/worker.min.js`,
  corePath: `/vendor/tesseract-core-${vendor.tesseractCore}`,
  langPath: `/vendor/tessdata-${vendor.tessdataIta}`,
  pdfWorker: `/vendor/pdfjs-${vendor.pdfjs}/pdf.worker.min.mjs`,
  pdfData: `/vendor/pdfjs-${vendor.pdfjs}/`,
} as const;

export function isEmptyPageText(text: string): boolean {
  return text.replace(/\s+/g, ' ').trim().length < MIN_PAGE_CHARS;
}

/**
 * Tidy recognised text: join words hyphenated across lines, drop the empty
 * lines OCR leaves around paragraphs beyond one, trim each line. Line breaks
 * stay, so the document analysis can still undo the page's hard wraps.
 */
export function cleanOcrText(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/[\u00ad]/g, '')
    .replace(/(\p{L})[-\u2010]\n(\p{Ll})/gu, '$1$2')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, OCR_MAX_PAGE_CHARS);
}

export interface OcrPage {
  pageNumber: number;
  text: string;
  /** Mean word confidence reported by the engine, 0–100. */
  confidence: number;
}

export interface OcrResult {
  engine: string;
  pages: OcrPage[];
}
