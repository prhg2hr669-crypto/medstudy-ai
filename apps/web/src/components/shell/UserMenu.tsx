'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LogOut, User, CreditCard } from 'lucide-react';
import { api } from '@/lib/api';

/** `appLinks` hides the study-profile links for a reviewer who has no study profile. */
export function UserMenu({ name, subtitle, appLinks = true }: { name: string; subtitle: string; appLinks?: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Menu utente"
        className="flex size-9 items-center justify-center rounded-full border border-hairline-strong bg-surface-2 text-xs font-medium text-pearl hover:border-ice/50"
      >
        {initials || '·'}
      </button>
      {open ? (
        <div className="glass absolute right-0 top-11 z-50 w-56 p-1.5 animate-fade-in">
          <div className="px-3 py-2">
            <div className="truncate text-sm text-pearl">{name}</div>
            <div className="eyebrow mt-0.5">{subtitle}</div>
          </div>
          {appLinks ? (
            <>
              <Link href="/profilo" className="flex items-center gap-2 rounded px-3 py-2 text-sm text-pearl-2 hover:bg-white/5 hover:text-pearl" onClick={() => setOpen(false)}>
                <User className="size-4" /> Profilo e privacy
              </Link>
              <Link href="/abbonamento" className="flex items-center gap-2 rounded px-3 py-2 text-sm text-pearl-2 hover:bg-white/5 hover:text-pearl" onClick={() => setOpen(false)}>
                <CreditCard className="size-4" /> Piano e quote
              </Link>
            </>
          ) : null}
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm text-pearl-2 hover:bg-white/5 hover:text-pearl"
            onClick={async () => {
              await api('/auth/logout', { method: 'POST' }).catch(() => {});
              router.push('/');
              router.refresh();
            }}
          >
            <LogOut className="size-4" /> Esci
          </button>
        </div>
      ) : null}
    </div>
  );
}
