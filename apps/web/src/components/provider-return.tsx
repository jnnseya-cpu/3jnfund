'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useT } from '@/lib/i18n';

type Status = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED' | 'REFUND_MANUAL';
const WHAT = { investment: 'investment', topup: 'top-up', royalty: 'revenue-share payment' } as Record<string, string>;

/**
 * Shown after mobile-money checkout (URLs carry ?pp=<payment>): asks the
 * provider for the real outcome, retrying for a short while, and says so.
 */
export function ProviderReturn() {
  const t = useT();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Mobile money returns with ?pp=<payment>; card payments (Stripe) with ?cs=<checkout session>.
  const id = params.get('pp');
  const cs = params.get('cs');
  const card = !id && Boolean(cs);
  const [state, setState] = useState<{ status: Status | 'checking'; kind?: string }>({ status: 'checking' });

  useEffect(() => {
    if (!id && !cs) return;
    let stop = false;
    let tries = 0;
    const check = async () => {
      try {
        const r = id
          ? await apiRequest<{ status: Status; kind: string }>(`/payments/provider/${id}/sync`, { method: 'POST', body: {} })
          : await apiRequest<{ status: Status; kind: string }>('/payments/stripe/confirm', { method: 'POST', body: { sessionId: cs } });
        if (stop) return;
        setState(r);
        if (r.status === 'PENDING' && ++tries < 10) setTimeout(check, 3000);
        else if (r.status === 'SUCCEEDED') router.refresh();
      } catch {
        if (!stop) setState({ status: 'PENDING' });
      }
    };
    void check();
    return () => {
      stop = true;
    };
  }, [id, cs, router]);

  if (!id && !cs) return null;
  const what = t(WHAT[state.kind ?? ''] ?? 'payment');
  const close = () => router.replace(pathname);
  const box = 'panel mb-6 flex items-start gap-3 p-4 text-sm';
  if (card) {
    if (state.status === 'checking') return <div className={box}><Loader2 size={18} className="animate-spin" /> {t('Checking your payment…')}</div>;
    if (state.status === 'SUCCEEDED')
      return <div className={box}><CheckCircle2 size={18} className="text-[#5ee6a0]" /><span className="flex-1">{t('Your card {what} is confirmed.', { what })}</span><button onClick={close} className="text-xs underline">{t('Close')}</button></div>;
    return (
      <div className={box}>
        <Clock size={18} className="text-[#f2b84b]" />
        <span className="flex-1">{t('Your card payment is still being confirmed. It usually takes a minute; we will notify you as soon as it is done.')}</span>
        <button onClick={close} className="text-xs underline">{t('Close')}</button>
      </div>
    );
  }
  if (state.status === 'checking') return <div className={box}><Loader2 size={18} className="animate-spin" /> {t('Checking your mobile-money payment…')}</div>;
  if (state.status === 'SUCCEEDED')
    return <div className={box}><CheckCircle2 size={18} className="text-[#5ee6a0]" /><span className="flex-1">{t('Your mobile-money {what} is confirmed.', { what })}</span><button onClick={close} className="text-xs underline">{t('Close')}</button></div>;
  if (state.status === 'FAILED')
    return <div className={box}><XCircle size={18} className="text-[#ff8a8a]" /><span className="flex-1">{t('Your mobile-money {what} did not go through, and nothing was taken. You can try again.', { what })}</span><button onClick={close} className="text-xs underline">{t('Close')}</button></div>;
  return (
    <div className={box}>
      <Clock size={18} className="text-[#f2b84b]" />
      <span className="flex-1">{t('Your mobile-money {what} is still being confirmed by the operator. It usually takes a minute; we will notify you as soon as it is done.', { what })}</span>
      <button onClick={close} className="text-xs underline">{t('Close')}</button>
    </div>
  );
}
