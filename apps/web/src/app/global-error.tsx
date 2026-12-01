'use client';

import './globals.css';

/** Last resort when the root layout itself fails: no shell, no fonts, just a way out. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="it">
      <body className="flex min-h-dvh items-center justify-center bg-canvas px-6 text-center">
        <div className="max-w-md">
          <h1 className="font-serif text-4xl text-pearl">MedStudy AI non si è avviata.</h1>
          <p className="mt-4 text-pearl-2">Ricarica la pagina tra un momento. I progressi già salvati restano al sicuro.</p>
          <button type="button" onClick={reset} className="mt-6 rounded-[var(--radius-control)] bg-ice px-4 py-2 text-sm font-medium text-canvas">
            Riprova
          </button>
          {error.digest ? <p className="mt-4 text-xs text-pearl-3">Codice: {error.digest}</p> : null}
        </div>
      </body>
    </html>
  );
}
