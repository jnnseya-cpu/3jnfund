'use client';

import { PasswordInput } from '@/components/password-input';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { AuthShell, luxInput, luxLabel } from '@/components/landing/auth-shell';
import { useT } from '@/lib/i18n';
import { useHumanCheck } from '@/components/human-check';

function safeNext(next: string | null) {
  // Only allow same-site relative paths to avoid open redirects.
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

function LoginForm() {
  const t = useT();
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const human = useHumanCheck();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password, human.token);
      router.replace(safeNext(params.get('next')));
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Sign in failed. Please try again.'));
      human.reset();
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <div>
        <label htmlFor="email" className={luxLabel}>{t('Email')}</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={luxInput} placeholder="you@example.com" />
      </div>
      <div>
        <label htmlFor="password" className={luxLabel}>{t('Password')}</label>
        <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={luxInput} />
        <Link href="/forgot-password" className="mt-2 inline-block text-xs text-[hsl(var(--lux-muted))] hover:text-white hover:underline">{t('Forgot your password?')}</Link>
      </div>

      {human.element}

      {error && (
        <p role="alert" className="border-l-2 border-[hsl(var(--lux-danger))] pl-4 text-sm text-[hsl(var(--lux-danger))]">
          {error}
        </p>
      )}

      <button type="submit" disabled={busy || !email || !password || !human.ready} className="btn-gold w-full justify-center disabled:opacity-50">
        {busy ? <Loader2 className="animate-spin" size={16} /> : <>{t('Sign in')} <ArrowRight size={16} /></>}
      </button>

      <p className="text-sm text-[hsl(var(--lux-muted))]">
        {t('New to 3JN Fund?')}{' '}
        <Link href="/signup" className="text-[hsl(var(--lux-gold))] hover:underline">{t('Create an account')}</Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  const t = useT();
  return (
    <AuthShell
      title={t('Welcome back.')}
      subtitle={t('Sign in to your portfolio and your raises.')}
      image="/images/landing/hero-towers.jpg"
      quote={<>{t('Patient capital,')} <span className="italic text-[hsl(var(--lux-gold-soft))]">{t('well placed.')}</span></>}
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
