import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self), xr-spatial-tracking=(self)' },
];

const config: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@medstudy/ai', '@medstudy/content', '@medstudy/db', '@medstudy/learning', '@medstudy/physio', '@medstudy/sim'],
  // Native/WASM packages stay in node_modules on the server.
  serverExternalPackages: ['@electric-sql/pglite', 'pdfjs-dist'],
  poweredByHeader: false,
  agentRules: false,
  // Browser console forwarding writes .next/dev/logs on every page load; in this
  // monorepo the dev watcher picked those writes up and reloaded pages in a loop.
  logging: { browserToTerminal: false },
  // The Content Security Policy is set per request with a nonce in src/proxy.ts.
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // OCR engine, model and pdf.js worker (scripts/vendor-assets.mjs): versioned paths, never changed in place.
      { source: '/vendor/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ];
  },
};

export default config;
