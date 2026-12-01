import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/session';
import { LoginForm } from '../AuthForms';

export const metadata: Metadata = { title: 'Accedi' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getCurrentUser()) redirect('/oggi');
  return (
    <div className="glass w-full max-w-md p-7 animate-rise">
      <div className="eyebrow mb-2">Bentornato</div>
      <h1 className="mb-6 font-serif text-4xl text-pearl">Accedi</h1>
      <LoginForm />
    </div>
  );
}
