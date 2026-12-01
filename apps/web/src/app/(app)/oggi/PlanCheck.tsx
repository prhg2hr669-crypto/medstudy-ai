'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { cx } from '@/components/ui';

export function PlanCheck({ id, done, title, meta, reason, href }: { id: string; done: boolean; title: string; meta: string; reason: string; href: string }) {
  const [checked, setChecked] = useState(done);
  return (
    <li className={cx('flex items-start gap-3 rounded-[var(--radius-card)] border border-hairline p-3', checked && 'opacity-60')}>
      <button
        type="button"
        aria-pressed={checked}
        aria-label={checked ? 'Segna come da fare' : 'Segna come fatto'}
        onClick={async () => {
          const v = !checked;
          setChecked(v);
          await api(`/plan/${id}`, { method: 'PATCH', body: { done: v } }).catch(() => setChecked(!v));
        }}
        className={cx('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border', checked ? 'border-ok bg-ok/20 text-ok' : 'border-hairline-strong hover:border-ice')}
      >
        {checked ? <Check className="size-3.5" /> : null}
      </button>
      <Link href={href} className="flex-1">
        <span className={cx('block text-sm text-pearl', checked && 'line-through')}>{title}</span>
        <span className="block text-xs leading-relaxed text-pearl-3">{reason}</span>
      </Link>
      <span className="tabular shrink-0 text-xs text-pearl-3">{meta}</span>
    </li>
  );
}
