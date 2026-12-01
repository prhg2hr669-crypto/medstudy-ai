import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self), xr-spatial-tracking=(self)' },
];

const config: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@medstudy/ai', '@medstudy/content', '@medstudy/db', '@medstudy/learning', '@medstudy/physio', '@medstudy/sim'],
  // Native/WASM packages stay in node_modules on the server.
  serverExternalPackages: ['@electric-sql/pglite', 'pdfjs-dist'],
  poweredByHeader: false,
  agentRules: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default config;
