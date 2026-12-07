import type * as PdfJsModule from 'pdfjs-dist';
import { OCR_ASSETS, OCR_ENGINE, cleanOcrText, isEmptyPageText, type OcrPage, type OcrResult } from './ocr';

/**
 * Text recognition of scanned PDF pages, in the student's browser: pdf.js
 * renders each page to a canvas, Tesseract (WebAssembly, in a web worker)
 * reads it with the Italian model. Free and without any external service:
 * only the recognised text goes to our server, with the file. Import it
 * dynamically: it pulls in pdf.js and tesseract.js, which the rest of the app
 * does not need.
 */

export class OcrCancelled extends Error {
  constructor() {
    super('Riconoscimento del testo annullato.');
    this.name = 'OcrCancelled';
  }
}

type PdfJs = typeof PdfJsModule;
let pdfjs: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  pdfjs ??= import('pdfjs-dist').then((m) => {
    m.GlobalWorkerOptions.workerSrc = OCR_ASSETS.pdfWorker;
    return m;
  });
  return pdfjs;
}

async function openPdf(file: File) {
  const lib = await loadPdfJs();
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // Decoders for scanned images (JBIG2, JPEG 2000), colour profiles, fonts and character maps, all self-hosted.
    wasmUrl: `${OCR_ASSETS.pdfData}wasm/`,
    iccUrl: `${OCR_ASSETS.pdfData}iccs/`,
    standardFontDataUrl: `${OCR_ASSETS.pdfData}standard_fonts/`,
    cMapUrl: `${OCR_ASSETS.pdfData}cmaps/`,
    enableXfa: false,
    verbosity: 0,
  });
  try {
    return { task, doc: await task.promise };
  } catch (e) {
    await task.destroy();
    throw e;
  }
}

export interface PdfScan {
  pageCount: number;
  /** Pages without a text layer: scans or photos of pages. */
  emptyPages: number[];
}

/**
 * Finds the pages that have no text of their own, reading only the text layer
 * (fast). Pages past the plan's limit are not read: the server refuses the
 * file anyway and says why.
 */
export async function scanPdf(file: File, maxPages: number): Promise<PdfScan> {
  const { task, doc } = await openPdf(file);
  try {
    const emptyPages: number[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
      if (isEmptyPageText(text)) emptyPages.push(n);
      page.cleanup();
    }
    return { pageCount: doc.numPages, emptyPages };
  } finally {
    await task.destroy();
  }
}

export interface OcrProgress {
  /** Page being read, and its position among the pages to read (1-based). */
  pageNumber: number;
  index: number;
  total: number;
  /** 0–1: loading the engine and the model, then the current page. */
  progress: number;
  stage: 'engine' | 'page';
}

/** About 300 dpi, capped at 9 megapixels so a large page does not exhaust memory on a phone. */
const TARGET_SCALE = 300 / 72;
const MAX_PIXELS = 9_000_000;

/** Settles with `promise`, or rejects with OcrCancelled as soon as `signal` aborts (a terminated worker never answers). */
function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new OcrCancelled());
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

/**
 * Recognises the given pages in Italian. Calls `onProgress` as it goes and
 * stops (throwing OcrCancelled) as soon as `signal` aborts.
 */
export async function recognizePdfPages(
  file: File,
  pageNumbers: number[],
  { onProgress, signal }: { onProgress?: (p: OcrProgress) => void; signal?: AbortSignal } = {},
): Promise<OcrResult> {
  if (signal?.aborted) throw new OcrCancelled();
  const { createWorker, OEM } = await import('tesseract.js');
  let current: Omit<OcrProgress, 'total' | 'progress'> = { pageNumber: pageNumbers[0] ?? 0, index: 1, stage: 'engine' };
  const report = (progress: number) => onProgress?.({ ...current, total: pageNumbers.length, progress });
  report(0);

  // Tesseract looks for an optional word list (ita.special-words) and logs an error without it: tell it not to.
  const init = { user_words_suffix: '' } as unknown as Parameters<typeof createWorker>[3];
  const starting = createWorker(
    'ita',
    OEM.LSTM_ONLY,
    {
      workerPath: OCR_ASSETS.workerPath,
      corePath: OCR_ASSETS.corePath,
      langPath: OCR_ASSETS.langPath,
      // Load the worker from our origin, not from a blob: URL.
      workerBlobURL: false,
      gzip: true,
      // The model (1.6 MB) is kept in IndexedDB for the next document.
      cacheMethod: 'write',
      logger: (m) => {
        if (current.stage === 'page' && m.status === 'recognizing text') report(m.progress);
        else if (current.stage === 'engine') report(Math.min(0.99, m.progress));
      },
    },
    init,
  );
  const worker = await untilAborted(starting, signal).catch((e: unknown) => {
    // Cancelled while the engine was loading: stop it once it is up.
    void starting.then((w) => w.terminate()).catch(() => undefined);
    throw e;
  });

  let opened: Awaited<ReturnType<typeof openPdf>> | null = null;
  const pages: OcrPage[] = [];
  try {
    const opening = openPdf(file);
    opened = await untilAborted(opening, signal).catch((e: unknown) => {
      // Cancelled while the PDF was opening: close it once it is open.
      void opening.then((o) => o.task.destroy()).catch(() => undefined);
      throw e;
    });
    for (const [i, pageNumber] of pageNumbers.entries()) {
      if (signal?.aborted) throw new OcrCancelled();
      current = { pageNumber, index: i + 1, stage: 'page' };
      report(0);
      const page = await opened.doc.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(TARGET_SCALE, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const rendering = page.render({ canvas, viewport, background: 'white' });
      try {
        await untilAborted(rendering.promise, signal).catch((e: unknown) => {
          rendering.cancel();
          throw e;
        });
        const { data } = await untilAborted(worker.recognize(canvas), signal);
        pages.push({ pageNumber, text: cleanOcrText(data.text ?? ''), confidence: Math.round(data.confidence ?? 0) });
      } finally {
        // Free the bitmap right away: a 9-megapixel canvas holds about 36 MB.
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
      report(1);
    }
    return { engine: OCR_ENGINE, pages };
  } finally {
    await worker.terminate();
    await opened?.task.destroy();
  }
}
