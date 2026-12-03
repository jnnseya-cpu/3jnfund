'use client';

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { AuthShell } from '@/components/landing/auth-shell';
import { useT } from '@/lib/i18n';

function Confirm() {
  const t = useT();
  const token = useSearchParams().get('token') ?? '';
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState<'busy' | 'done' | 'error'>(token ? 'busy' : 'error');
  const [error, setError] = useState<string | null>(token ? null : t('This page needs the link from your email.'));
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    apiRequest('/auth/verify-email', { method: 'POST', body: { token } })
      .then(async () => {
        setState('done');
        await refreshUser();
      })
      .catch((e) => {
        setError(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'));
        setState('error');
      });
  }, [token, refreshUser, t]);

  if (state === 'busy') return <p className="flex items-center gap-2"><Loader2 className="animate-spin" size={16} /> {t('Confirming your email…')}</p>;
  if (state === 'done') {
    return (
      <div className="space-y-6">
        <p className="flex items-center gap-2 text-lg font-semibold"><CheckCircle2 className="text-[#0aac23]" size={20} /> {t('Your email is confirmed.')}</p>
        <Link href={user ? '/dashboard' : '/login?next=/dashboard'} className="btn-gold w-full justify-center">{user ? t('Go to my dashboard') : t('Sign in')} <ArrowRight size={16} /></Link>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <p role="alert" className="border-l-2 border-[hsl(var(--lux-danger))] pl-4 text-sm text-[hsl(var(--lux-danger))]">{error}</p>
      <Link href={user ? '/dashboard' : '/login?next=/dashboard'} className="btn-gold w-full justify-center">{t('Send a new link from my dashboard')} <ArrowRight size={16} /></Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  const t = useT();
  return (
    <AuthShell title={t('Confirm your email.')} subtitle={t('One click keeps your account and your raise safe.')} image="/images/landing/hero-towers.jpg" quote={<>{t('Patient capital,')} <span className="italic text-[hsl(var(--lux-gold-soft))]">{t('well placed.')}</span></>}>
      <Suspense>
        <Confirm />
      </Suspense>
    </AuthShell>
  );
}
