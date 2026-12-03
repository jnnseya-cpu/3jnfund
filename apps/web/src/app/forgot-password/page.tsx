'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { contactEmail } from '@3jn/shared/site';
import { apiRequest } from '@/lib/api-client';
import { AuthShell, luxInput, luxLabel } from '@/components/landing/auth-shell';
import { useT } from '@/lib/i18n';
import { useHumanCheck } from '@/components/human-check';

export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | { emailEnabled: boolean }>(null);
  const [error, setError] = useState<string | null>(null);
  const human = useHumanCheck();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setSent(await apiRequest<{ ok: boolean; emailEnabled: boolean }>('/auth/forgot-password', { method: 'POST', body: { email, humanToken: human.token } }));
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
      human.reset();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={t('Forgot your password?')} subtitle={t('We will email you a link to choose a new one.')} image="/images/landing/hero-towers.jpg" quote={<>{t('Patient capital,')} <span className="italic text-[hsl(var(--lux-gold-soft))]">{t('well placed.')}</span></>}>
      {sent ? (
        <div className="space-y-6">
          {sent.emailEnabled ? (
            <p className="leading-relaxed">{t('If {email} has an account, a reset link is on its way. It works once, for 60 minutes. Check your spam folder if it does not arrive.', { email })}</p>
          ) : (
            <p className="leading-relaxed">{t('Email is not switched on for this site yet, so no link could be sent. Please contact')} <a className="text-[hsl(var(--lux-gold))] underline" href={`mailto:${contactEmail('support')}`}>{contactEmail('support')}</a>.</p>
          )}
          <Link href="/login" className="text-sm text-[hsl(var(--lux-gold))] hover:underline">{t('Back to sign in')}</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-8" noValidate>
          <div>
            <label htmlFor="email" className={luxLabel}>{t('Email')}</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={luxInput} placeholder="you@example.com" />
          </div>
          {human.element}
          {error && <p role="alert" className="border-l-2 border-[hsl(var(--lux-danger))] pl-4 text-sm text-[hsl(var(--lux-danger))]">{error}</p>}
          <button type="submit" disabled={busy || !email || !human.ready} className="btn-gold w-full justify-center disabled:opacity-50">
            {busy ? <Loader2 className="animate-spin" size={16} /> : <>{t('Email me a link')} <ArrowRight size={16} /></>}
          </button>
          <p className="text-sm text-[hsl(var(--lux-muted))]">{t('Remembered it?')} <Link href="/login" className="text-[hsl(var(--lux-gold))] hover:underline">{t('Sign in')}</Link></p>
        </form>
      )}
    </AuthShell>
  );
}
