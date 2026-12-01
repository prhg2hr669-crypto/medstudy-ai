import { LoaderCircle } from 'lucide-react';

/** Shown inside the shell while the next page renders on the server. */
export default function Loading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <span className="inline-flex items-center gap-2 text-sm text-pearl-3">
        <LoaderCircle className="size-4 animate-spin" aria-hidden /> Un attimo…
      </span>
    </div>
  );
}
