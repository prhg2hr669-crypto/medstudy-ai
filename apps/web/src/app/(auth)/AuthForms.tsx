'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { Button, Field, inputClass } from '@/components/ui';

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        try {
          const r = await api<{ next: string }>('/auth/login', { body: { email: f.get('email'), password: f.get('password') } });
          router.push(r.next);
          router.refresh();
        } catch (err) {
          setError(errorMessage(err));
          setBusy(false);
        }
      }}
    >
      <Field label="Email">
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <Field label="Password">
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" loading={busy}>
        Accedi
      </Button>
      <p className="text-center text-sm text-pearl-3">
        Non hai un account?{' '}
        <Link href="/registrati" className="text-ice hover:underline">
          Registrati
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        try {
          const r = await api<{ next: string }>('/auth/register', {
            body: {
              displayName: f.get('displayName'),
              email: f.get('email'),
              password: f.get('password'),
              acceptTerms: f.get('acceptTerms') === 'on',
              acceptEducational: f.get('acceptEducational') === 'on',
              aiProcessing: false,
            },
          });
          router.push(r.next);
          router.refresh();
        } catch (err) {
          setError(errorMessage(err));
          setBusy(false);
        }
      }}
    >
      <Field label="Nome">
        <input name="displayName" autoComplete="given-name" required minLength={2} maxLength={80} className={inputClass} />
      </Field>
      <Field label="Email">
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <Field label="Password" hint="Almeno 10 caratteri.">
        <input name="password" type="password" autoComplete="new-password" required minLength={10} className={inputClass} />
      </Field>
      <label className="flex items-start gap-3 text-sm text-pearl-2">
        <input name="acceptTerms" type="checkbox" required className="mt-1 accent-[#58d5e8]" />
        <span>
          Ho letto i{' '}
          <Link href="/termini" className="text-ice hover:underline" target="_blank">
            termini
          </Link>{' '}
          e l’
          <Link href="/privacy" className="text-ice hover:underline" target="_blank">
            informativa privacy
          </Link>
          .
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm text-pearl-2">
        <input name="acceptEducational" type="checkbox" required className="mt-1 accent-[#58d5e8]" />
        <span>Userò MedStudy AI solo per studio: non è uno strumento per diagnosi o terapia di pazienti reali e non vi inserirò dati di pazienti.</span>
      </label>
      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" loading={busy}>
        Crea l’account
      </Button>
      <p className="text-center text-sm text-pearl-3">
        Hai già un account?{' '}
        <Link href="/accedi" className="text-ice hover:underline">
          Accedi
        </Link>
      </p>
    </form>
  );
}
