'use client';

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** JSON call to /api/v1 with Italian error messages from the server. */
export async function api<T>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
      headers: opts.body === undefined || opts.body instanceof FormData ? undefined : { 'content-type': 'application/json' },
      body: opts.body === undefined ? undefined : opts.body instanceof FormData ? opts.body : JSON.stringify(opts.body),
      signal: opts.signal,
      cache: 'no-store',
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiFailure(0, 'Connessione assente: controlla la rete e riprova.');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ApiFailure(res.status, typeof data.error === 'string' ? data.error : 'Qualcosa non ha funzionato.', data);
  return data as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Qualcosa non ha funzionato.');
