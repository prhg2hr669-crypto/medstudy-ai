/**
 * The Content Security Policy sent with every page (src/proxy.ts).
 *
 * Scripts run only with the nonce of the request: Next.js puts it on its own
 * scripts, and 'strict-dynamic' lets those load the chunks they need, so an
 * injected <script> or inline handler never runs. Everything else comes from
 * our own origin; there are no third-party scripts, fonts or frames.
 *
 * Two deliberate allowances:
 * - 'wasm-unsafe-eval': the 3D heart is meshopt-compressed and its decoder
 *   compiles a WebAssembly module. It allows WebAssembly compilation only,
 *   not JavaScript eval.
 * - style-src 'unsafe-inline': React renders style attributes (positions of
 *   labels, chart geometry). Styles cannot run code; scripts stay strict.
 */
export interface CspOptions {
  nonce: string;
  /** next dev: React needs eval for debugging and the dev server talks over a websocket. */
  dev?: boolean;
  /** The page was requested over HTTPS: upgrade any stray http:// subresource. */
  https?: boolean;
}

export function contentSecurityPolicy({ nonce, dev = false, https = false }: CspOptions): string {
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    [
      'script-src',
      ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", "'wasm-unsafe-eval'", ...(dev ? ["'unsafe-eval'"] : [])],
    ],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'data:', 'blob:']],
    ['font-src', ["'self'"]],
    ['connect-src', ["'self'", ...(dev ? ['ws:', 'wss:'] : [])]],
    ['media-src', ["'self'", 'data:', 'blob:']],
    ['worker-src', ["'self'", 'blob:']],
    ['manifest-src', ["'self'"]],
    ['frame-src', ["'none'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
  ];
  const policy = directives.map(([name, values]) => `${name} ${values.join(' ')}`);
  if (https) policy.push('upgrade-insecure-requests');
  return policy.join('; ');
}

/** A fresh, unguessable nonce (128 bits, base64). */
export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
