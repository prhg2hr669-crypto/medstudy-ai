import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/session';
import { RegisterForm } from '../AuthForms';

export const metadata: Metadata = { title: 'Registrati' };
export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect('/oggi');
  return (
    <div className="glass w-full max-w-md p-7 animate-rise">
      <div className="eyebrow mb-2">Gratis, senza carta</div>
      <h1 className="mb-6 font-serif text-4xl text-pearl">Crea il tuo account</h1>
      <RegisterForm />
    </div>
  );
}
