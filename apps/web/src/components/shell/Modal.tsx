'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from '@/components/ui';

/**
 * A dialog over the whole page, open for as long as it is mounted. The native
 * element keeps the keyboard inside, closes on Esc and gives the focus back to
 * the button that opened it.
 */
export function Modal({ label, onClose, className, children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Before the browser paints, and closed before React takes the element away:
  // a dialog removed while still open would not give the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      // React mounts effects twice while developing: that close comes when the dialog is open again.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cx('max-w-none p-0 text-pearl animate-rise backdrop:bg-canvas/75 backdrop:backdrop-blur-sm', className)}
    >
      {children}
    </dialog>
  );
}
