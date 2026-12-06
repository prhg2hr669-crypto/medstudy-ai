import { NextResponse, type NextRequest } from 'next/server';
import { z, type ZodType } from 'zod';
import { AiRateLimitError } from '@medstudy/ai';
import { getCurrentUser, type CurrentUser } from './session';

/**
 * Shared plumbing for the /api/v1 route handlers: JSON errors in Italian,
 * session check, same-origin check on every state-changing request
 * (defence in depth on top of SameSite cookies) and input validation.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const ok = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init);
/** JSON error; a numeric `retryAfter` (seconds) is also sent as the Retry-After header. */
export const fail = (status: number, message: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json(
    { error: message, ...extra },
    { status, headers: typeof extra.retryAfter === 'number' ? { 'Retry-After': String(extra.retryAfter) } : undefined },
  );

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return req.headers.get('sec-fetch-site') !== 'cross-site';
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, 'Richiesta non valida: corpo JSON mancante o malformato.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(400, first?.message && !first.message.startsWith('Invalid') ? first.message : 'Dati non validi.', {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return parsed.data;
}

export const uuid = z.uuid();

export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

type Params = Record<string, string>;
interface Ctx {
  params: Promise<Params>;
}

interface Args {
  req: NextRequest;
  params: Params;
}

async function run(req: NextRequest, fn: () => Promise<Response>): Promise<Response> {
  if (MUTATING.has(req.method) && !sameOrigin(req)) return fail(403, 'Richiesta da un’origine non consentita.');
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) return fail(e.status, e.message, e.extra);
    if (e instanceof AiRateLimitError)
      return fail(429, e.message, { retryAfter: e.retryAfterSec });
    console.error('[api]', req.method, req.nextUrl.pathname, e);
    return fail(500, 'Errore inatteso del server. Riprova tra poco.');
  }
}

/** A handler for signed-in students. */
export function authed(fn: (a: Args & { user: CurrentUser }) => Promise<Response>) {
  return (req: NextRequest, ctx: Ctx) =>
    run(req, async () => {
      const user = await getCurrentUser();
      if (!user) return fail(401, 'Accedi per continuare.');
      return fn({ req, user, params: await ctx.params });
    });
}

export function admin(fn: (a: Args & { user: CurrentUser }) => Promise<Response>) {
  return authed(async (a) => (a.user.role === 'admin' ? fn(a) : fail(403, 'Solo per amministratori.')));
}

/**
 * Medical review. Reviewers and admins can read the console; only reviewers
 * sign decisions (`sign: true`), so an approval always carries a physician's name.
 */
export function reviewer(fn: (a: Args & { user: CurrentUser }) => Promise<Response>, opts: { sign?: boolean } = {}) {
  return authed(async (a) => {
    if (a.user.role === 'reviewer') return fn(a);
    if (a.user.role === 'admin' && !opts.sign) return fn(a);
    return fail(403, opts.sign ? 'Solo i revisori medici possono firmare una decisione.' : 'Solo per revisori medici e amministratori.');
  });
}

export function open(fn: (a: Args) => Promise<Response>) {
  return (req: NextRequest, ctx: Ctx) => run(req, async () => fn({ req, params: await ctx.params }));
}

export function idParam(params: Params, key = 'id'): string {
  const v = params[key];
  if (!v || !uuid.safeParse(v).success) throw new ApiError(404, 'Elemento non trovato.');
  return v;
}

export function notFound(what = 'Elemento'): never {
  throw new ApiError(404, `${what} non trovato.`);
}
