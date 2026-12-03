'use client';

import { PasswordInput } from '@/components/password-input';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { AuthShell, luxInput, luxLabel } from '@/components/landing/auth-shell';
import { countries } from '@/lib/countries';
import { cn } from '@/lib/utils';
import { gtm } from '@/lib/gtm';
import { useT } from '@/lib/i18n';
import { useHumanCheck } from '@/components/human-check';

type Role = 'INVESTOR' | 'PROJECT_OWNER';

const roles: { value: Role; title: string; body: string }[] = [
  { value: 'INVESTOR', title: 'I want to invest', body: 'Back vetted private businesses and build a portfolio.' },
  { value: 'PROJECT_OWNER', title: 'I want to raise', body: 'List your company and raise from investors.' },
];

function SignupForm() {
  const t = useT();
  const { signup, user, loading } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  // Already signed in (for example after pressing Back from the dashboard): go to the dashboard.
  useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, user, router]);
  const [role, setRole] = useState<Role>(params.get('role') === 'owner' ? 'PROJECT_OWNER' : 'INVESTOR');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const human = useHumanCheck();
  const pwOk = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!accepted) {
      setError(t('Please accept the terms and risk warning to continue.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signup(email, password, { name, role, country, humanToken: human.token });
      try {
        gtm.push({ event: 'signup_complete', role });
      } catch {
        // Analytics is optional.
      }
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Sign up failed. Please try again.'));
      human.reset();
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <fieldset>
        <legend className={luxLabel}>{t('I am joining to')}</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {roles.map((r) => (
            <button
              type="button"
              key={r.value}
              onClick={() => setRole(r.value)}
              aria-pressed={role === r.value}
              className={cn(
                'relative border p-4 text-left transition-colors',
                role === r.value
                  ? 'border-[hsl(var(--lux-gold))] bg-[hsl(var(--lux-gold)/0.06)]'
                  : 'border-[hsl(var(--lux-text)/0.15)] hover:border-[hsl(var(--lux-text)/0.4)]'
              )}
            >
              {role === r.value && <Check size={14} className="absolute right-3 top-3 text-[hsl(var(--lux-gold))]" />}
              <span className="font-display block text-xl">{t(r.title)}</span>
              <span className="mt-1 block text-xs leading-relaxed text-[hsl(var(--lux-muted))]">{t(r.body)}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="name" className={luxLabel}>{t('Full name')}</label>
        <input id="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} className={luxInput} />
      </div>
      <div>
        <label htmlFor="email" className={luxLabel}>{t('Email')}</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={luxInput} placeholder="you@example.com" />
      </div>
      <div>
        <label htmlFor="password" className={luxLabel}>{t('Password')}</label>
        <PasswordInput id="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={luxInput} aria-describedby="pw-hint" />
        <p id="pw-hint" className={cn('mt-2 text-xs', password && !pwOk ? 'text-[hsl(var(--lux-danger))]' : 'text-[hsl(var(--lux-faint))]')}>
          {t('At least 8 characters, with a letter and a number.')}
        </p>
      </div>
      <div>
        <label htmlFor="country" className={luxLabel}>{t('Country of residence')}</label>
        <select id="country" value={country} onChange={(e) => setCountry(e.target.value)} className={cn(luxInput, 'appearance-none [&>option]:bg-[hsl(var(--lux-ink-2))]')}>
          <option value="">{t('Select a country')}</option>
          {countries.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <label className="flex items-start gap-3 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-4 w-4 accent-[hsl(var(--lux-gold))]" />
        <span>
          {t('I agree to the')} <Link href="/terms" className="text-[hsl(var(--lux-gold))] hover:underline">{t('terms')}</Link> {t('and')}{' '}
          <Link href="/privacy" className="text-[hsl(var(--lux-gold))] hover:underline">{t('privacy policy')}</Link>{t(', and I have read the')}{' '}
          <Link href="/risks" className="text-[hsl(var(--lux-gold))] hover:underline">{t('risk warning')}</Link>.
        </span>
      </label>

      {human.element}

      {error && (
        <p role="alert" className="border-l-2 border-[hsl(var(--lux-danger))] pl-4 text-sm text-[hsl(var(--lux-danger))]">
          {error}
        </p>
      )}

      <button type="submit" disabled={busy || !name || !email || !pwOk || !human.ready} className="btn-gold w-full justify-center disabled:opacity-50">
        {busy ? <Loader2 className="animate-spin" size={16} /> : <>{t('Create account')} <ArrowRight size={16} /></>}
      </button>

      <p className="text-sm text-[hsl(var(--lux-muted))]">
        {t('Already have an account?')}{' '}
        <Link href="/login" className="text-[hsl(var(--lux-gold))] hover:underline">{t('Sign in')}</Link>
      </p>
    </form>
  );
}

export default function SignupPage() {
  const t = useT();
  return (
    <AuthShell
      title={t('Create your account.')}
      subtitle={t('It takes a minute. Identity verification comes next, before any money moves.')}
      image="/images/landing/founder.jpg"
      quote={<>{t('Own part of what')} <span className="italic text-[hsl(var(--lux-gold-soft))]">{t('comes next.')}</span></>}
    >
      <Suspense>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}
