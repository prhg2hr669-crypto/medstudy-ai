import { NextResponse, type NextRequest } from 'next/server';
import { contentSecurityPolicy, newNonce } from '@/lib/csp';

/**
 * Runs before every page: a fresh nonce and the Content Security Policy that
 * carries it. Next.js reads the nonce from the request's CSP header while
 * rendering and puts it on its scripts, which is why every page is rendered
 * per request (the root layout waits for the connection).
 */
export function proxy(request: NextRequest) {
  const nonce = newNonce();
  const https = request.headers.get('x-forwarded-proto') === 'https' || request.nextUrl.protocol === 'https:';
  const csp = contentSecurityPolicy({ nonce, dev: process.env.NODE_ENV === 'development', https });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not the API (JSON), not build assets, not files in public/ or metadata files.
      // Topic pages have dots in their path (/argomenti/cv.physio.preload), so files are matched by extension.
      source:
        '/((?!api/|_next/static/|_next/image|vendor/|.*\\.(?:js|mjs|map|css|json|webmanifest|txt|xml|png|jpg|jpeg|webp|svg|ico|glb|wasm|woff2?)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
