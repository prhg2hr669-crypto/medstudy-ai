import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { OCR_ASSETS, OCR_MAX_PAGE_CHARS, cleanOcrText, isEmptyPageText } from './ocr';
import vendor from './vendor-assets.json';

describe('recognised text', () => {
  it('joins words hyphenated across lines and tidies spaces and blank lines', () => {
    const raw = 'Il volume tele-\ndiastolico  aumenta\u00a0con il pre\u00adcarico.  \n\n\n\nLa gittata sistolica.\r\n';
    expect(cleanOcrText(raw)).toBe('Il volume telediastolico aumenta con il precarico.\n\nLa gittata sistolica.');
  });

  it('keeps hyphens that are not line breaks, and line breaks for the analysis to undo', () => {
    expect(cleanOcrText('legge di Frank-Starling\nnel cuore sano')).toBe('legge di Frank-Starling\nnel cuore sano');
    // A capital after the break starts a new word: the hyphen stays.
    expect(cleanOcrText('ventricolo-\nAorta')).toBe('ventricolo-\nAorta');
  });

  it('caps a page at the stored maximum', () => {
    expect(cleanOcrText('a'.repeat(OCR_MAX_PAGE_CHARS + 500))).toHaveLength(OCR_MAX_PAGE_CHARS);
  });

  it('counts a page as empty under 20 characters, as the document analysis does', () => {
    expect(isEmptyPageText('  12  ')).toBe(true);
    expect(isEmptyPageText('Capitolo 3\n\nIl cuore')).toBe(true);
    expect(isEmptyPageText('Capitolo 3 · Il ciclo cardiaco')).toBe(false);
  });
});

describe('self-hosted OCR assets', () => {
  it('ask for the versions that are installed', () => {
    const require = createRequire(import.meta.url);
    const version = (name: string, from?: string) =>
      (
        JSON.parse(readFileSync(createRequire(from ?? import.meta.url).resolve(`${name}/package.json`), 'utf8')) as {
          version: string;
        }
      ).version;
    expect(version('tesseract.js')).toBe(vendor.tesseract);
    expect(version('tesseract.js-core', require.resolve('tesseract.js/package.json'))).toBe(vendor.tesseractCore);
    expect(version('pdfjs-dist')).toBe(vendor.pdfjs);
    expect(OCR_ASSETS.workerPath).toBe(`/vendor/tesseract-${vendor.tesseract}/worker.min.js`);
    expect(Object.values(OCR_ASSETS).every((p) => p.startsWith('/vendor/'))).toBe(true);
  });
});
