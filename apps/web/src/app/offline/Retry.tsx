'use client';

import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui';

export function Retry() {
  return (
    <Button variant="primary" onClick={() => window.location.reload()}>
      <RotateCw className="size-4" aria-hidden /> Riprova
    </Button>
  );
}
