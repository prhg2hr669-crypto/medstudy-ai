/**
 * Text extraction for uploaded study documents, entirely on the server and
 * free: PDF through pdf.js (no OCR: scanned pages come back empty and are
 * reported as skipped), plain text and Markdown split into ~3,000-character
 * "pages" so citations still point somewhere precise.
 */
export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export class ExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExtractionError';
  }
}

export const ACCEPTED_TYPES = ['application/pdf', 'text/plain', 'text/markdown'] as const;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export function kindOf(filename: string, mime: string): 'pdf' | 'text' | null {
  const lower = filename.toLowerCase();
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('text/') || lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.markdown')) return 'text';
  return null;
}

/** The PDF magic number, so a renamed file is refused before parsing. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

export async function extractPdf(bytes: Uint8Array, maxPages: number): Promise<{ pages: ExtractedPage[]; pageCount: number }> {
  if (!looksLikePdf(bytes)) throw new ExtractionError('Il file non sembra un PDF valido.');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // pdf.js takes ownership of the buffer it is given: pass a copy.
  const task = pdfjs.getDocument({ data: bytes.slice(), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    await task.destroy();
    const msg = e instanceof Error ? e.message : '';
    if (/password/i.test(msg)) throw new ExtractionError('Il PDF è protetto da password: rimuovi la protezione e riprova.');
    throw new ExtractionError('Non riesco a leggere questo PDF. Prova a esportarlo di nuovo.');
  }
  try {
    if (doc.numPages > maxPages)
      throw new ExtractionError(`Il documento ha ${doc.numPages} pagine: il tuo piano ne accetta al massimo ${maxPages} per file.`);
    const pages: ExtractedPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let text = '';
      for (const item of content.items) {
        if (!('str' in item)) continue;
        text += item.str;
        text += item.hasEOL ? '\n' : item.str.endsWith(' ') ? '' : ' ';
      }
      pages.push({ pageNumber: n, text: text.replace(/[ \t]+\n/g, '\n').trim() });
      page.cleanup();
    }
    return { pages, pageCount: doc.numPages };
  } finally {
    await task.destroy();
  }
}

const TEXT_PAGE_CHARS = 3000;

export function extractText(raw: string, maxPages: number): { pages: ExtractedPage[]; pageCount: number } {
  const text = raw.replace(/\r\n?/g, '\n').replaceAll(String.fromCharCode(0), '').trim();
  if (!text) throw new ExtractionError('Il file è vuoto.');
  const paragraphs = text.split(/\n{2,}/);
  const pages: ExtractedPage[] = [];
  let current = '';
  for (const p of paragraphs) {
    if (current && current.length + p.length > TEXT_PAGE_CHARS) {
      pages.push({ pageNumber: pages.length + 1, text: current.trim() });
      current = '';
    }
    current += `${p}\n\n`;
  }
  if (current.trim()) pages.push({ pageNumber: pages.length + 1, text: current.trim() });
  if (pages.length > maxPages)
    throw new ExtractionError(`Il testo corrisponde a ${pages.length} pagine: il tuo piano ne accetta al massimo ${maxPages} per file.`);
  return { pages, pageCount: pages.length };
}
