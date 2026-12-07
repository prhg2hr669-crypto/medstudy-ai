'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ALL_NAV, MOBILE_TABS, NAV_GROUPS, staffItems, type NavItem } from '@/lib/nav';
import { cx } from '@/components/ui';

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The dock entry of a page: the most specific match, so the ECG lab does not light HeartLab up as well. */
function activeHref(pathname: string, items: NavItem[]): string | undefined {
  return items.filter((i) => isActive(pathname, i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

function DockLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={item.hint}
      className={cx(
        'group relative flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors',
        active ? 'bg-white/[0.06] text-pearl' : 'text-pearl-3 hover:bg-white/[0.04] hover:text-pearl',
      )}
    >
      {active ? <span className="absolute inset-y-1.5 -left-3 w-[2px] rounded-full bg-ice shadow-[0_0_12px_var(--color-ice)]" aria-hidden /> : null}
      <Icon className={cx('size-[18px] shrink-0', active ? (item.ai ? 'text-violet' : 'text-ice') : item.ai ? 'text-violet/70' : '')} aria-hidden />
      <span>{item.label}</span>
    </Link>
  );
}

/** Desktop dock (left) and mobile tab bar with a full menu sheet. */
export function Dock({ role }: { role: 'student' | 'reviewer' | 'admin' }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const staff = staffItems(role);
  const groups = staff.length ? [...NAV_GROUPS, { label: 'Gestione', items: staff }] : NAV_GROUPS;
  const current = activeHref(pathname, groups.flatMap((g) => g.items));
  return (
    <>
      <nav aria-label="Ambienti" className="scrollbar-thin hidden w-56 shrink-0 flex-col gap-5 overflow-y-auto border-r border-hairline px-3 py-5 lg:flex">
        {groups.map((g) => (
          <div key={g.label}>
            <div className="eyebrow mb-1.5 px-3">{g.label}</div>
            <div className="flex flex-col gap-0.5">
              {g.items.map((item) => (
                <DockLink key={item.href} item={item} active={item.href === current} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <nav
        aria-label="Navigazione principale"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-hairline bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        {MOBILE_TABS.map((href) => {
          const item = ALL_NAV.find((i) => i.href === href)!;
          const Icon = item.icon;
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href} className={cx('flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px]', active ? 'text-pearl' : 'text-pearl-3')}>
              <Icon className={cx('size-5', active && (item.ai ? 'text-violet' : 'text-ice'))} aria-hidden />
              {item.label}
            </Link>
          );
        })}
        <button type="button" onClick={() => setOpen(true)} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] text-pearl-3" aria-expanded={open}>
          <Menu className="size-5" aria-hidden />
          Altro
        </button>
      </nav>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Tutti gli ambienti">
          <button type="button" className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" aria-label="Chiudi" onClick={() => setOpen(false)} />
          <div className="scrollbar-thin absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[var(--radius-panel)] border-t border-hairline-strong bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] animate-rise">
            <div className="mb-4 flex items-center justify-between">
              <span className="wordmark text-xs text-pearl-2">MedStudy AI</span>
              <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-pearl-3 hover:text-pearl" aria-label="Chiudi">
                <X className="size-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
              {groups.map((g) => (
                <div key={g.label}>
                  <div className="eyebrow mb-1.5 px-3">{g.label}</div>
                  {g.items.map((item) => (
                    <DockLink key={item.href} item={item} active={item.href === current} onNavigate={() => setOpen(false)} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
