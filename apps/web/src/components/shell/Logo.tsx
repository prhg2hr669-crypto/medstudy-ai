import { useId } from 'react';

export function Logo({ className = 'size-6' }: { className?: string }) {
  // One gradient for each logo: a browser does not paint with a gradient that
  // belongs to a hidden drawing, and the shell always hides one of its two.
  const id = useId();
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#58d5e8" />
          <stop offset="1" stopColor="#9d8cff" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="29" height="29" rx="9" fill="none" stroke={`url(#${id})`} strokeOpacity="0.55" />
      <path d="M5 17h5l2.2-6 3.6 12 2.6-9 1.6 3H27" fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
