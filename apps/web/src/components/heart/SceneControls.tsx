'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import { cx } from '@/components/ui';
import { chooseLevel, chosenLevel, watchLevel, type Level } from './scene/quality';
import type { Margins } from './scene/camera';
import { VIEW_LABELS, type ViewName } from './views';

/** The controls laid over the 3D heart, the same in HeartLab and in Anatomy. */

const GLASS = 'rounded-[var(--radius-control)] border border-hairline bg-canvas/70 text-pearl-2 backdrop-blur hover:border-ice/40 hover:text-pearl';
const pill = (on: boolean) =>
  cx(
    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs backdrop-blur transition-colors disabled:opacity-40',
    on ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline bg-canvas/70 text-pearl-3 hover:text-pearl',
  );

export function SceneToggle({
  on,
  onClick,
  icon,
  label,
  title = label,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label} disabled={disabled} title={title} className={pill(on)}>
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

/** The buttons of the views lie beside the others, or over the credit of the atlas; on a phone always there, over a credit of two lines. */
const PLACES = {
  above: { className: 'bottom-11 sm:top-3 sm:bottom-auto', wide: { top: 48, bottom: 28 } },
  below: { className: 'bottom-11 sm:bottom-7', wide: { top: 48, bottom: 64 } },
} as const;
const PHONE: Margins = { top: 48, bottom: 78 };
type Place = keyof typeof PLACES;

const onScreen = (then: () => void) => {
  const wide = matchMedia('(min-width: 40rem)');
  wide.addEventListener('change', then);
  return () => wide.removeEventListener('change', then);
};

/** What the buttons over a scene cover, for the scene to frame the heart between them. */
export function useMargins(place: Place): Margins {
  const wide = useSyncExternalStore(onScreen, () => matchMedia('(min-width: 40rem)').matches, () => true);
  return wide ? PLACES[place].wide : PHONE;
}

/** The sides from which one can look at the heart, and the way back. */
export function ViewButtons({ onView, place }: { onView: (name: ViewName) => void; place: Place }) {
  return (
    <div className={cx('absolute right-3 flex flex-wrap justify-end gap-1', PLACES[place].className)}>
      {(Object.keys(VIEW_LABELS) as Exclude<ViewName, 'hero'>[]).map((v) => (
        <button
          key={v}
          type="button"
          title={VIEW_LABELS[v].label}
          aria-label={VIEW_LABELS[v].label}
          onClick={() => onView(v)}
          className={cx(GLASS, 'px-2 py-1 text-[11px]')}
        >
          {VIEW_LABELS[v].short}
        </button>
      ))}
      <button type="button" title="Vista iniziale" aria-label="Vista iniziale" onClick={() => onView('hero')} className={cx(GLASS, 'px-2 py-1')}>
        <RotateCcw className="size-3" aria-hidden />
      </button>
    </div>
  );
}

const QUALITY: { level: Level | null; label: string }[] = [
  { level: null, label: 'Automatico' },
  { level: 'alta', label: 'Alto' },
  { level: 'media', label: 'Medio' },
  { level: 'leggera', label: 'Leggero' },
];

/** How the heart is drawn: its own colours or those of the lesson, and in how much detail. */
export function LookMenu({ colours, onColours, quality, onQuality }: {
  colours: boolean;
  onColours: (on: boolean) => void;
  quality: Level | null;
  onQuality: (level: Level | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!place.current!.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div ref={place} className="relative">
      <button type="button" aria-expanded={open} aria-label="Aspetto" title="Colori e dettaglio del cuore 3D" onClick={() => setOpen((o) => !o)} className={pill(open || colours)}>
        <Palette className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Aspetto</span>
      </button>
      {open ? (
        <div role="group" aria-label="Aspetto del cuore 3D" className="absolute top-full left-0 z-10 mt-1.5 w-64 rounded-[var(--radius-card)] border border-hairline-strong bg-canvas/95 p-3 text-xs text-pearl-2 shadow-xl backdrop-blur">
          <Choice
            title="Colori"
            options={[
              { value: false, label: 'Naturali' },
              { value: true, label: 'Didattici' },
            ]}
            value={colours}
            onChange={onColours}
          />
          <p className="mt-1.5 mb-3 text-[11px] text-pearl-3">Didattici: cuore sinistro rosso, cuore destro blu.</p>
          <Choice title="Dettaglio" options={QUALITY.map((q) => ({ value: q.level, label: q.label }))} value={quality} onChange={onQuality} />
          <p className="mt-1.5 text-[11px] text-pearl-3">Automatico si adatta al dispositivo. Alto aggiunge ombre e riflessi.</p>
        </div>
      ) : null}
    </div>
  );
}

function Choice<T extends string | boolean | null>({ title, options, value, onChange }: {
  title: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="eyebrow mb-1.5">{title}</legend>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button key={o.label} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={pill(o.value === value)}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The look a page draws the heart with. The detail is remembered on this device. */
export function useLook() {
  const [colours, setColours] = useState(false);
  const quality = useSyncExternalStore(watchLevel, chosenLevel, () => null);
  return { colours, menu: { colours, onColours: setColours, quality, onQuality: chooseLevel } };
}
