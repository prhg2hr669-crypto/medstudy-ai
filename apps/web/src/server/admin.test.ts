import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const CODE = vi.hoisted(() => {
  // A fresh in-memory database for this file.
  process.env.MEDSTUDY_DATA_DIR = 'memory://';
  return 'codice-di-prova-lungo-abbastanza';
});

import { awaitsAdmin, claimAdmin } from './admin';
import { getDb, schema as s } from './db';
import { setReviewer } from './review';
import { authenticate, registerUser } from './users';

let people = 0;
const PASSWORD = 'una-password-lunga';
async function account(email = `persona${++people}@example.com`) {
  const r = await registerUser({ email, password: PASSWORD, displayName: 'Prova', acceptTerms: true, acceptEducational: true, aiProcessing: false });
  if (!r.ok) throw new Error(r.error);
  return { id: r.userId, email };
}
const roleOf = async (id: string) => (await (await getDb()).select({ role: s.users.role }).from(s.users).where(eq(s.users.id, id)))[0]!.role;

describe('the administrator', () => {
  beforeEach(async () => {
    process.env.MEDSTUDY_ADMIN_CODE = CODE;
    await (await getDb()).update(s.users).set({ role: 'student' });
  });

  it('is nobody because of the email address, at sign-up or later', async () => {
    process.env.MEDSTUDY_ADMIN_EMAILS = 'direzione@example.com';
    const { id, email } = await account('direzione@example.com');
    expect(await roleOf(id)).toBe('student');
    expect(await authenticate(email, PASSWORD)).toBe(id);
    expect(await roleOf(id)).toBe('student');
    delete process.env.MEDSTUDY_ADMIN_EMAILS;
  });

  it('is whoever knows the code of the server, and leaves a line in the register', async () => {
    const { id } = await account();
    expect(await claimAdmin(id, `${CODE}x`)).toBe(false);
    expect(await claimAdmin(id, '')).toBe(false);
    expect(await roleOf(id)).toBe('student');
    expect(await claimAdmin(id, ` ${CODE} `)).toBe(true);
    expect(await roleOf(id)).toBe('admin');
    const lines = await (await getDb()).select().from(s.auditLog).where(eq(s.auditLog.target, id));
    expect(lines.map((l) => [l.actorUserId, l.action])).toEqual([[id, 'admin.claimed']]);
  });

  it('is one: the code opens nothing once it has been used', async () => {
    const [first, second] = [await account(), await account()];
    expect(await awaitsAdmin()).toBe(true);
    expect(await claimAdmin(first.id, CODE)).toBe(true);
    expect(await awaitsAdmin()).toBe(false);
    expect(await claimAdmin(second.id, CODE)).toBe(false);
    expect(await roleOf(second.id)).toBe('student');
  });

  it('cannot be claimed where the server has no code, or one short enough to guess', async () => {
    const { id } = await account();
    for (const code of [undefined, '', 'admin', 'x'.repeat(23)]) {
      if (code === undefined) delete process.env.MEDSTUDY_ADMIN_CODE;
      else process.env.MEDSTUDY_ADMIN_CODE = code;
      expect(await awaitsAdmin(), `${code}`).toBe(false);
      expect(await claimAdmin(id, code ?? ''), `${code}`).toBe(false);
    }
    expect(await roleOf(id)).toBe('student');
  });

  it('is never a reviewer, whose signature must stay a physician’s', async () => {
    const reviewer = await account();
    await setReviewer(reviewer.email, true, reviewer.id);
    expect(await claimAdmin(reviewer.id, CODE)).toBe(false);
    expect(await roleOf(reviewer.id)).toBe('reviewer');
  });
});
