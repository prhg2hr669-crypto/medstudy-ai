import { Component, type ReactNode } from 'react';
import { MonitorX } from 'lucide-react';

/** What the student sees when the 3D cannot be drawn, or fails while drawing. */

export class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function hasWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

export function Fallback({ reason }: { reason: 'webgl' | 'error' }) {
  return (
    <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
      <MonitorX className="size-8 text-pearl-3" aria-hidden />
      <p className="max-w-sm text-sm text-pearl-2">
        {reason === 'webgl'
          ? 'Questo browser non può mostrare la grafica 3D (WebGL non disponibile o disattivato).'
          : 'Il modello 3D non si è caricato. Ricarica la pagina; se il problema resta, prova un altro browser.'}
      </p>
      <p className="max-w-sm text-xs text-pearl-3">
        Diagrammi, parametri e Professore funzionano anche senza la scena 3D.
      </p>
    </div>
  );
}
