import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { hashPassword, verifyPassword } from './auth';
import { getDb, schema as s } from './db';

export const CONSENT_VERSION = '2026-12';

export const RegisterInput = z.object({
  email: z.string().trim().toLowerCase().email('Indirizzo email non valido').max(200),
  password: z.string().min(10, 'La password deve avere almeno 10 caratteri').max(200),
  displayName: z.string().trim().min(2, 'Inserisci il tuo nome').max(80),
  acceptTerms: z.literal(true, { message: 'Serve accettare termini e privacy' }),
  acceptEducational: z.literal(true, { message: 'Serve confermare l’uso solo didattico' }),
  aiProcessing: z.boolean().default(false),
});
export type RegisterInput = z.infer<typeof RegisterInput>;

const isAdminEmail = (email: string) =>
  (process.env.MEDSTUDY_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());

export async function registerUser(input: RegisterInput): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const db = await getDb();
  const [existing] = await db.select({ id: s.users.id }).from(s.users).where(sql`lower(${s.users.email}) = ${input.email}`);
  if (existing) return { ok: false, error: 'Esiste già un account con questa email.' };
  const passwordHash = await hashPassword(input.password);
  const userId = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(s.users)
      .values({ email: input.email, passwordHash, displayName: input.displayName, role: isAdminEmail(input.email) ? 'admin' : 'student' })
      .returning({ id: s.users.id });
    await tx.insert(s.profiles).values({ userId: u!.id });
    await tx.insert(s.subscriptions).values({ userId: u!.id, plan: 'free', status: 'active', provider: 'none' });
    const kinds: ('terms' | 'privacy' | 'educational_use' | 'ai_processing')[] = ['terms', 'privacy', 'educational_use'];
    if (input.aiProcessing) kinds.push('ai_processing');
    await tx.insert(s.consents).values(kinds.map((kind) => ({ userId: u!.id, kind, version: CONSENT_VERSION })));
    return u!.id;
  });
  return { ok: true, userId };
}

export async function authenticate(emailRaw: string, password: string): Promise<string | null> {
  const email = emailRaw.trim().toLowerCase();
  const db = await getDb();
  const [u] = await db
    .select()
    .from(s.users)
    .where(and(sql`lower(${s.users.email}) = ${email}`, isNull(s.users.deletedAt)));
  // Hash anyway so timing does not reveal whether the account exists.
  const ok = u ? await verifyPassword(password, u.passwordHash) : (await hashPassword(password), false);
  if (!u || !ok) return null;
  if (u.role !== 'admin' && isAdminEmail(email)) await db.update(s.users).set({ role: 'admin' }).where(eq(s.users.id, u.id));
  return u.id;
}
