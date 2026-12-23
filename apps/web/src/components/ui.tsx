import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { BadgeCheck, LoaderCircle, TriangleAlert, Info, Sparkles, FlaskConical } from 'lucide-react';
import { formatDate } from '@/lib/format';
import type { ReviewMark } from '@/lib/review';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ice text-canvas hover:bg-[#7fe2f0] font-medium shadow-[0_0_0_1px_rgb(88_213_232/0.4),0_8px_24px_-12px_rgb(88_213_232/0.6)]',
  secondary: 'bg-surface-2 text-pearl hover:bg-surface-3 border border-hairline',
  ghost: 'text-pearl-2 hover:text-pearl hover:bg-white/5',
  danger: 'bg-critical/10 text-critical hover:bg-critical/20 hover:text-pearl border border-critical/30',
  ai: 'bg-violet/10 text-violet hover:bg-violet/20 hover:text-pearl border border-violet/35',
};
const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
};

export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', extra?: string) {
  return cx(
    'inline-flex items-center justify-center rounded-[var(--radius-control)] transition-colors duration-150 select-none whitespace-nowrap disabled:opacity-45',
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  className,
  children,
  ...rest
}: ComponentProps<'button'> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button {...rest} disabled={rest.disabled || loading} className={buttonClass(variant, size, className)}>
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function LinkButton({
  variant = 'secondary',
  size = 'md',
  className,
  ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link {...rest} className={buttonClass(variant, size, className)} />;
}

type Tone = 'neutral' | 'ice' | 'violet' | 'ok' | 'warn' | 'critical';
const TONES: Record<Tone, string> = {
  neutral: 'bg-white/5 text-pearl-2 border-hairline',
  ice: 'bg-ice/10 text-ice border-ice/25',
  violet: 'bg-violet/10 text-violet border-violet/30',
  ok: 'bg-ok/10 text-ok border-ok/25',
  warn: 'bg-warn/10 text-warn border-warn/25',
  critical: 'bg-critical/10 text-critical border-critical/30',
};

export function Badge({ tone = 'neutral', children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4', TONES[tone], className)}>
      {children}
    </span>
  );
}

export const STATE_COLORS: Record<string, string> = {
  not_studied: 'var(--color-state-not-studied)',
  introduced: 'var(--color-state-introduced)',
  practised: 'var(--color-state-practised)',
  weak: 'var(--color-state-weak)',
  developing: 'var(--color-state-developing)',
  consolidated: 'var(--color-state-consolidated)',
  needs_review: 'var(--color-state-needs-review)',
};

export const STATE_LABELS: Record<string, string> = {
  not_studied: 'Non ancora studiato',
  introduced: 'Introdotto',
  practised: 'Esercitato',
  weak: 'Debole',
  developing: 'In consolidamento',
  consolidated: 'Consolidato',
  needs_review: 'Da ripassare',
};

export function StateChip({ state, className }: { state: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-xs text-pearl-2', className)}>
      <span className="size-2 rounded-full" style={{ background: STATE_COLORS[state] ?? STATE_COLORS.not_studied }} aria-hidden />
      {STATE_LABELS[state] ?? state}
    </span>
  );
}

/** Every piece of curated content is a draft until a physician signs it off. */
export function DraftBadge({ className, short }: { className?: string; short?: boolean }) {
  return (
    <Badge tone="warn" className={className} title="Contenuto scritto da fonti di riferimento, non ancora validato da un medico revisore">
      {short ? 'Bozza' : 'Bozza · in attesa di revisione medica'}
    </Badge>
  );
}

/**
 * Where a piece of curated content stands with the medical reviewers. Only
 * an approval of this exact version counts: anything else is still a draft,
 * and a request for changes is said out loud. `signed` writes the reviewer's
 * name and the date in the badge (single-item pages); otherwise they are in
 * the tooltip.
 */
export function ReviewBadge({ mark, className, short, signed }: { mark?: ReviewMark | null; className?: string; short?: boolean; signed?: boolean }) {
  if (mark?.state === 'approved') {
    const when = mark.at ? formatDate(mark.at, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    return (
      <Badge
        tone="ok"
        className={className}
        title={`Questa versione è stata controllata e approvata da ${mark.reviewerName ?? 'un medico revisore'}${when ? ` il ${when}` : ''}. Resta materiale didattico, non indicazione clinica.`}
      >
        <BadgeCheck className="size-3" aria-hidden />
        {signed ? `Rivisto da ${mark.reviewerName ?? 'un medico'}${when ? ` · ${when}` : ''}` : short ? 'Rivisto' : 'Rivisto da un medico'}
      </Badge>
    );
  }
  if (mark?.state === 'changes_requested')
    return (
      <Badge tone="warn" className={className} title="Un medico revisore ha chiesto delle correzioni a questo contenuto: usalo con cautela finché non viene aggiornato e riapprovato.">
        {short ? 'Bozza · in correzione' : 'Bozza · correzioni richieste dal revisore'}
      </Badge>
    );
  return <DraftBadge className={className} short={short} />;
}

/** For a screen made of many items: how many a physician has approved, or the draft badge while none is. */
export function ReviewSummary({ marks, many, reviewed }: { marks: Record<string, ReviewMark>; many: string; reviewed: string }) {
  const all = Object.values(marks);
  const approved = all.filter((m) => m.state === 'approved').length;
  if (!approved) return <DraftBadge />;
  return (
    <Badge tone={approved === all.length ? 'ok' : 'neutral'} title={approved === all.length ? undefined : 'I contenuti non ancora approvati sono bozze in attesa di revisione medica'}>
      <BadgeCheck className="size-3 text-ok" aria-hidden />
      {approved} di {all.length} {many} {reviewed} da un medico
    </Badge>
  );
}

export function PrototypeBadge({ children = 'Prototipo didattico' }: { children?: ReactNode }) {
  return (
    <Badge tone="ice">
      <FlaskConical className="size-3" aria-hidden />
      {children}
    </Badge>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between animate-rise">
      <div className="max-w-3xl">
        {eyebrow ? <div className="eyebrow mb-2">{eyebrow}</div> : null}
        <h1 className="font-serif text-4xl text-pearl md:text-5xl">{title}</h1>
        {description ? <p className="mt-3 text-pearl-2 text-[15px] leading-relaxed">{description}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  title,
  eyebrow,
  actions,
  children,
  className,
  padded = true,
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={cx('panel', padded && 'p-5', className)}>
      {title || eyebrow || actions ? (
        <div className={cx('mb-4 flex items-start justify-between gap-3', !padded && 'px-5 pt-5')}>
          <div>
            {eyebrow ? <div className="eyebrow mb-1">{eyebrow}</div> : null}
            {title ? <h2 className="text-lg font-medium text-pearl">{title}</h2> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warn' | 'ai'; children: ReactNode; className?: string }) {
  const Icon = tone === 'warn' ? TriangleAlert : tone === 'ai' ? Sparkles : Info;
  return (
    <div
      className={cx(
        'flex gap-3 rounded-[var(--radius-card)] border px-4 py-3 text-sm leading-relaxed',
        tone === 'warn' && 'border-warn/25 bg-warn/5 text-pearl-2',
        tone === 'info' && 'border-hairline bg-white/[0.03] text-pearl-2',
        tone === 'ai' && 'border-violet/25 bg-violet/5 text-pearl-2',
        className,
      )}
    >
      <Icon className={cx('mt-0.5 size-4 shrink-0', tone === 'warn' ? 'text-warn' : tone === 'ai' ? 'text-violet' : 'text-ice')} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

/** A link inside a sentence: the colour alone does not tell it from the words around it. */
export const inlineLink = 'text-ice underline decoration-ice/50 underline-offset-2 hover:decoration-ice';

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-panel)] border border-dashed border-hairline-strong px-6 py-12 text-center">
      {icon ? <div className="mb-3 text-pearl-3">{icon}</div> : null}
      <h3 className="text-base font-medium text-pearl">{title}</h3>
      {children ? <div className="mt-2 max-w-md text-sm text-pearl-3">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export const inputClass =
  'w-full rounded-[var(--radius-control)] border border-hairline-strong bg-canvas/60 px-3 py-2 text-sm text-pearl placeholder:text-pearl-3 outline-none transition-colors focus:border-ice/60 focus:bg-canvas';

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col gap-1.5', className)}>
      <span className="text-sm font-medium text-pearl-2">{label}</span>
      {children}
      {error ? <span className="text-xs text-critical">{error}</span> : hint ? <span className="text-xs text-pearl-3">{hint}</span> : null}
    </label>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-hairline-strong bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-pearl-3">{children}</kbd>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card px-4 py-3">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 text-2xl font-medium text-pearl">{value}</div>
      {hint ? <div className="mt-0.5 text-xs text-pearl-3">{hint}</div> : null}
    </div>
  );
}

export function Meter({ value, max, tone = 'ice', label }: { value: number; max: number; tone?: 'ice' | 'violet' | 'warn'; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div aria-label={label} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
        <div className={cx('h-full rounded-full', tone === 'ice' ? 'bg-ice' : tone === 'violet' ? 'bg-violet' : 'bg-warn')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** "Solo uso didattico" line for every clinical surface. */
export function EducationalOnly({ className }: { className?: string }) {
  return (
    <p className={cx('text-xs text-pearl-3', className)}>
      Simulazione a scopo esclusivamente didattico: non usare per decisioni su pazienti reali.
    </p>
  );
}
