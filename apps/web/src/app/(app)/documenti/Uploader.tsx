'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileUp, LoaderCircle, ScanText } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { OcrResult } from '@/lib/ocr';
import type { OcrProgress, PdfScan } from '@/lib/ocr-browser';
import { Button, Meter, cx } from '@/components/ui';

const ACCEPT = '.pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown';
const MAX_BYTES = 20 * 1024 * 1024;

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const pages = (n: number) => (n === 1 ? '1 pagina' : `${n} pagine`);

type Phase = 'idle' | 'scanning' | 'ocr' | 'uploading';

export function Uploader({ used, limit, maxPages, planName }: { used: number; limit: number; maxPages: number; planName: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [scan, setScan] = useState<PdfScan | null>(null);
  const [useOcr, setUseOcr] = useState(true);
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const full = used >= limit;
  const busy = phase !== 'idle';
  const scanned = scan?.emptyPages.length ?? 0;

  // Leaving the page stops a recognition in progress.
  useEffect(() => () => abort.current?.abort(), []);

  const pick = async (f: File | null | undefined) => {
    setError(null);
    setScan(null);
    if (!f) return;
    if (f.size > MAX_BYTES) {
      setError('Il file supera i 20 MB.');
      return;
    }
    if (!/\.(pdf|txt|md|markdown)$/i.test(f.name) && !['application/pdf', 'text/plain', 'text/markdown'].includes(f.type)) {
      setError('Formato non supportato: carica un PDF, un file di testo o Markdown.');
      return;
    }
    setFile(f);
    if (!isPdf(f)) return;
    // Which pages are scans: read the text layer here, before anything is uploaded.
    setPhase('scanning');
    try {
      const { scanPdf } = await import('@/lib/ocr-browser');
      setScan(await scanPdf(f, maxPages));
    } catch {
      // Password-protected or damaged: the server explains what is wrong when the file is uploaded.
      setScan(null);
    } finally {
      setPhase('idle');
    }
  };

  const recognise = async (f: File, pageNumbers: number[]): Promise<OcrResult | null> => {
    const controller = new AbortController();
    abort.current = controller;
    setPhase('ocr');
    try {
      const { recognizePdfPages } = await import('@/lib/ocr-browser');
      return await recognizePdfPages(f, pageNumbers, { onProgress: setProgress, signal: controller.signal });
    } catch (e) {
      if (controller.signal.aborted) setError('Riconoscimento del testo annullato.');
      else
        setError(
          `Il riconoscimento del testo non è riuscito (${e instanceof Error ? e.message : 'errore sconosciuto'}). Puoi caricare il file senza: togli la spunta e riprova.`,
        );
      return null;
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };

  const upload = async () => {
    if (!file) return;
    setError(null);
    let ocr: OcrResult | null = null;
    if (scan && scanned > 0 && useOcr) {
      ocr = await recognise(file, scan.emptyPages);
      if (!ocr) {
        setPhase('idle');
        return;
      }
    }
    setPhase('uploading');
    try {
      const form = new FormData();
      form.append('file', file);
      if (ocr) form.append('ocr', JSON.stringify(ocr));
      const { id } = await api<{ id: string }>('/documents', { body: form });
      router.push(`/documenti/${id}`);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setPhase('idle');
    }
  };

  const reset = () => {
    setFile(null);
    setScan(null);
    setError(null);
    if (input.current) input.current.value = '';
  };

  const overall = progress ? (progress.index - 1 + (progress.stage === 'page' ? progress.progress : 0)) / progress.total : 0;

  return (
    <section className="panel p-5">
      <div
        role="button"
        tabIndex={0}
        aria-disabled={full || busy}
        onClick={() => !full && !busy && input.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !full && !busy) {
            e.preventDefault();
            input.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!full) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!full && !busy) void pick(e.dataTransfer.files[0]);
        }}
        className={cx(
          'relative flex cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-[var(--radius-card)] border border-dashed px-6 py-10 text-center transition-colors',
          over ? 'border-ice bg-ice/5' : 'border-hairline-strong hover:border-ice/50',
          (full || busy) && 'cursor-not-allowed opacity-60',
          phase === 'ocr' && 'opacity-100',
        )}
      >
        <div className="grid-field pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        {phase === 'ocr' ? (
          <ScanText className="relative size-8 animate-pulse text-ice" aria-hidden />
        ) : busy ? (
          <LoaderCircle className="relative size-8 animate-spin text-ice" aria-hidden />
        ) : (
          <FileUp className="relative size-8 text-ice" aria-hidden />
        )}
        <div className="relative" role="status" aria-live="polite">
          <p className="text-base text-pearl">
            {phase === 'ocr' && progress
              ? progress.stage === 'engine'
                ? 'Preparo il riconoscimento del testo…'
                : `Riconosco il testo · pagina ${progress.index} di ${progress.total}`
              : phase === 'scanning'
                ? 'Controllo le pagine…'
                : phase === 'uploading'
                  ? 'Estraggo il testo e analizzo il documento…'
                  : file
                    ? file.name
                    : 'Trascina qui un PDF o un file di testo'}
          </p>
          <p className="mt-1 text-sm text-pearl-3">
            {phase === 'ocr'
              ? progress?.stage === 'engine'
                ? 'La prima volta scarico il motore e il modello italiano (circa 3 MB); poi restano nel browser.'
                : 'Avviene qui nel tuo browser, senza servizi esterni.'
              : phase === 'uploading'
                ? 'Di solito bastano pochi secondi; i documenti lunghi richiedono più tempo.'
                : file
                  ? `${(file.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB · pronto da caricare`
                  : `oppure clicca per sceglierlo · fino a ${maxPages} pagine e 20 MB`}
          </p>
        </div>
        {phase === 'ocr' ? (
          <div className="relative w-full max-w-sm">
            <Meter value={Math.round(overall * 100)} max={100} label="Avanzamento del riconoscimento del testo" />
          </div>
        ) : null}
        <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      </div>

      {file && scan && scanned > 0 && phase !== 'ocr' ? (
        <div className="mt-4 flex flex-col gap-2 rounded-[var(--radius-card)] border border-ice/25 bg-ice/[0.04] px-4 py-3">
          <p className="flex items-start gap-2 text-sm text-pearl-2">
            <ScanText className="mt-0.5 size-4 shrink-0 text-ice" aria-hidden />
            <span>
              {scanned === scan.pageCount
                ? `Il PDF è una scansione: ${pages(scanned)} senza testo selezionabile.`
                : `${pages(scanned)} su ${scan.pageCount} sono immagini, senza testo selezionabile.`}{' '}
              Ne riconosco il testo qui nel tuo browser prima di caricarlo: gratis, senza servizi esterni, pochi secondi a pagina.
            </span>
          </p>
          <label className="flex items-center gap-2 pl-6 text-sm text-pearl">
            <input type="checkbox" checked={useOcr} onChange={(e) => setUseOcr(e.target.checked)} disabled={busy} className="size-4 accent-[#58d5e8]" />
            Riconosci il testo delle pagine scansionate (OCR)
          </label>
          <p className="pl-6 text-xs text-pearl-3">
            Il testo riconosciuto può contenere errori e viene segnalato come tale. Motore Tesseract (licenza Apache 2.0) con il modello italiano.
          </p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <div className="min-w-48 flex-1">
          <div className="mb-1.5 flex justify-between text-xs text-pearl-3">
            <span>Documenti questo mese · piano {planName}</span>
            <span className="tabular shrink-0 whitespace-nowrap">
              {used} di {limit}
            </span>
          </div>
          <Meter value={used} max={limit} tone={full ? 'warn' : 'ice'} label="Documenti caricati questo mese" />
        </div>
        {phase === 'ocr' ? (
          <Button variant="ghost" size="sm" onClick={() => abort.current?.abort()}>
            Annulla
          </Button>
        ) : file && !busy ? (
          <Button variant="ghost" size="sm" onClick={reset}>
            Annulla
          </Button>
        ) : null}
        <Button variant="primary" disabled={!file || full || phase === 'scanning'} loading={phase === 'ocr' || phase === 'uploading'} onClick={() => void upload()}>
          {scan && scanned > 0 && useOcr ? 'Riconosci il testo e carica' : 'Carica e analizza'}
        </Button>
      </div>
      {full ? <p className="mt-3 text-sm text-warn">Hai raggiunto il limite mensile del piano: il conteggio riparte il primo del mese.</p> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-critical">
          {error}
        </p>
      ) : null}
    </section>
  );
}
