'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileUp, LoaderCircle } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button, Meter, cx } from '@/components/ui';

const ACCEPT = '.pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown';
const MAX_BYTES = 20 * 1024 * 1024;

export function Uploader({ used, limit, maxPages, planName }: { used: number; limit: number; maxPages: number; planName: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = used >= limit;

  const pick = (f: File | null | undefined) => {
    setError(null);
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
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const { id } = await api<{ id: string }>('/documents', { body: form });
      router.push(`/documenti/${id}`);
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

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
          if (!full && !busy) pick(e.dataTransfer.files[0]);
        }}
        className={cx(
          'relative flex cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-[var(--radius-card)] border border-dashed px-6 py-10 text-center transition-colors',
          over ? 'border-ice bg-ice/5' : 'border-hairline-strong hover:border-ice/50',
          (full || busy) && 'cursor-not-allowed opacity-60',
        )}
      >
        <div className="grid-field pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        {busy ? <LoaderCircle className="relative size-8 animate-spin text-ice" aria-hidden /> : <FileUp className="relative size-8 text-ice" aria-hidden />}
        <div className="relative">
          <p className="text-base text-pearl">
            {busy ? 'Estraggo il testo e analizzo il documento…' : file ? file.name : 'Trascina qui un PDF o un file di testo'}
          </p>
          <p className="mt-1 text-sm text-pearl-3">
            {busy
              ? 'Di solito bastano pochi secondi; i documenti lunghi richiedono più tempo.'
              : file
                ? `${(file.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB · pronto da caricare`
                : `oppure clicca per sceglierlo · fino a ${maxPages} pagine e 20 MB`}
          </p>
        </div>
        <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <div className="min-w-48 flex-1">
          <div className="mb-1.5 flex justify-between text-xs text-pearl-3">
            <span>Documenti questo mese · piano {planName}</span>
            <span className="tabular">
              {used} di {limit}
            </span>
          </div>
          <Meter value={used} max={limit} tone={full ? 'warn' : 'ice'} label="Documenti caricati questo mese" />
        </div>
        {file && !busy ? (
          <Button variant="ghost" size="sm" onClick={() => setFile(null)}>
            Annulla
          </Button>
        ) : null}
        <Button variant="primary" disabled={!file || full} loading={busy} onClick={() => void upload()}>
          Carica e analizza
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
