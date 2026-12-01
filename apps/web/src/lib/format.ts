const TZ = 'Europe/Rome';

export function formatDate(d: Date | string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }): string {
  const date = typeof d === 'string' ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d;
  return new Intl.DateTimeFormat('it-IT', { timeZone: TZ, ...opts }).format(date);
}

export function formatDateTime(d: Date | string): string {
  return formatDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function daysUntilIso(date: string, now = new Date()): number {
  const a = Date.parse(`${todayIso(now)}T00:00:00Z`);
  const b = Date.parse(`${date}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function inDays(n: number): string {
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  if (n < 0) return `${-n} giorni fa`;
  return `tra ${n} giorni`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function greeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat('it-IT', { timeZone: TZ, hour: 'numeric', hour12: false }).format(now));
  return h < 12 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera';
}
