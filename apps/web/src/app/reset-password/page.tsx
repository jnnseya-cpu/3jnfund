'use client';

import { PasswordInput } from '@/components/password-input';
import Link from 'next/link';
import { Suspense, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { AuthShell, luxInput, luxLabel } from '@/components/landing/auth-shell';
import { useT } from '@/lib/i18n';

function ResetForm() {
  const t = useT();
  // The link carries the token after "#" (never sent to servers or analytics); older links had it in "?token=".
  const fromQuery = useSearchParams().get('token');
  const fromHash = useSyncExternalStore(
    () => () => undefined,
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '',
    () => null
  );
  const token = fromQuery ?? fromHash ?? '';
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (fromHash === null && !fromQuery) return <Loader2 className="animate-spin" size={20} aria-hidden />;
  if (!token) {
    return <p>{t('This page needs the link from your email.')} <Link href="/forgot-password" className="text-[hsl(var(--lux-gold))] underline">{t('Ask for a new link')}</Link>.</p>;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError(t('The two passwords do not match.'));
    setBusy(true);
    setError(null);
    try {
      const r = await apiRequest<{ user: unknown }>('/auth/reset-password', { method: 'POST', body: { token, password } });
      // With two-step sign-in on, the person signs in again with the new password and a code.
      if (!r.user) {
        router.replace('/login?next=/dashboard');
        return;
      }
      await refreshUser();
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <div>
        <label htmlFor="password" className={luxLabel}>{t('New password')}</label>
        <PasswordInput id="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={luxInput} />
        <p className="mt-2 text-xs text-[hsl(var(--lux-muted))]">{t('At least 8 characters, with a letter and a number.')}</p>
      </div>
      <div>
        <label htmlFor="confirm" className={luxLabel}>{t('Type it again')}</label>
        <PasswordInput id="confirm" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={luxInput} />
      </div>
      {error && (
        <p role="alert" className="border-l-2 border-[hsl(var(--lux-danger))] pl-4 text-sm text-[hsl(var(--lux-danger))]">
          {t(error)} {/expired|already used/.test(error) && <Link href="/forgot-password" className="underline">{t('Ask for a new link')}</Link>}
        </p>
      )}
      <button type="submit" disabled={busy || !password || !confirm} className="btn-gold w-full justify-center disabled:opacity-50">
        {busy ? <Loader2 className="animate-spin" size={16} /> : <>{t('Save and sign in')} <ArrowRight size={16} /></>}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  const t = useT();
  return (
    <AuthShell title={t('Choose a new password.')} subtitle={t('You will be signed out everywhere else.')} image="/images/landing/hero-towers.jpg" quote={<>{t('Patient capital,')} <span className="italic text-[hsl(var(--lux-gold-soft))]">{t('well placed.')}</span></>}>
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
