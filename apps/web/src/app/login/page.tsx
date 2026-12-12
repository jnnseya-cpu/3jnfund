'use client';

import { PasswordInput } from '@/components/password-input';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { AuthShell, luxInput, luxLabel } from '@/components/landing/auth-shell';
import { useT } from '@/lib/i18n';
import { useHumanCheck } from '@/components/human-check';

function safeNext(next: string | null) {
  // Only a path on this site: "/\\evil.com", "/\t/evil.com" and the like resolve to other sites, so the result is
  // checked as the browser itself reads it.
  if (!next || !next.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(next)) return '/dashboard';
  try {
    const u = new URL(next, window.location.origin);
    return u.origin === window.location.origin ? u.pathname + u.search + u.hash : '/dashboard';
  } catch {
    return '/dashboard';
  }
}

function LoginForm() {
  const t = useT();
  const { login, verifySecondStep, user, loading } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const human = useHumanCheck();
  // Set when the password was right and the account also needs a code from its authenticator app.
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');

  // Already signed in (for example after pressing Back from the dashboard): go straight on.
  useEffect(() => {
    if (!loading && user && !busy) router.replace(safeNext(params.get('next')));
  }, [loading, user, busy, router, params]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await login(email, password, human.token);
      if ('challenge' in r) {
        setChallenge(r.challenge);
        setBusy(false);
        return;
      }
      router.replace(safeNext(params.get('next')));
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Sign in failed. Please try again.'));
      human.reset();
      setBusy(false);
    }
  }

  async function onCode(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setError(null);
    try {
      await verifySecondStep(challenge, code);
      router.replace(safeNext(params.get('next')));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // The five-minute window passed: start again from the password.
      if (/expired/i.test(msg)) setChallenge(null);
      setError(msg ? t(msg) : t('Sign in failed. Please try again.'));
      setBusy(false);
    }
  }

  if (challenge) {
    return (
      <form onSubmit={onCode} className="space-y-8" noValidate>
        <div>
          <label htmlFor="code" className={luxLabel}>{t('Code from your authenticator app')}</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" autoFocus required maxLength={12} value={code} onChange={(e) => setCode(e.target.value.trim())} className={`${luxInput} tracking-[0.3em]`} placeholder="123456" />
          <p className="mt-2 text-xs text-[hsl(var(--lux-muted))]">{t('Lost your phone? Enter one of your recovery codes instead.')}</p>
        </div>
        {error && (
          <p role="alert" className="border-l-2 border-[hsl(var(--lux-danger))] pl-4 text-sm text-[hsl(var(--lux-danger))]">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || code.length < 6} className="btn-gold w-full justify-center disabled:opacity-50">
          {busy ? <Loader2 className="animate-spin" size={16} /> : <>{t('Confirm and sign in')} <ArrowRight size={16} /></>}
        </button>
        <button type="button" onClick={() => { setChallenge(null); setCode(''); setError(null); human.reset(); }} className="text-sm text-[hsl(var(--lux-muted))] hover:text-white hover:underline">
          {t('Back')}
        </button>
      </form>
    );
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
