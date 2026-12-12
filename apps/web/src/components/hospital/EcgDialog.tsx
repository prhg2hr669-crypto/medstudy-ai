'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Rhythm } from '@medstudy/sim';
import { caseEcgSpec } from '@medstudy/sim/case-ecg';
import { Ecg12Paper } from '@/components/ecg/Ecg12Paper';

/** The 12-lead tracing in a modal (native <dialog>: focus trap, Esc and backdrop for free). */
export function EcgDialog({
  open,
  onClose,
  title,
  subtitle,
  profile,
  hr,
  rhythm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  profile: string;
  hr: number;
  rhythm: Rhythm;
  /** Shown under the tracing (e.g. the reviewed report in the debrief). */
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(72rem,calc(100vw-1.5rem))] overflow-y-auto rounded-[var(--radius-panel)] border border-hairline-strong bg-surface p-0 text-pearl backdrop:bg-canvas/80 backdrop:backdrop-blur-sm"
    >
      {open ? (
        <div className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="eyebrow">ECG sintetico didattico</div>
              <h2 className="mt-1 font-serif text-2xl text-pearl sm:text-3xl">{title}</h2>
              {subtitle ? <p className="mt-1 text-sm text-pearl-3">{subtitle}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-pearl-3 hover:bg-white/5 hover:text-pearl"
              aria-label="Chiudi il tracciato"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <Ecg12Paper
            spec={caseEcgSpec({ rhythm, profile, hr, seconds: 10, startAt: 0.35 })}
            ariaDetail={`frequenza ${rhythm === 'af' ? 'media ' : ''}${Math.round(hr)} al minuto`}
            caption="Tracciato generato dal modello, non registrato da un paziente"
          />
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
