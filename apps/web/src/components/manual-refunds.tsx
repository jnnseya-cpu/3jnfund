'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';
import { formatMinor } from '@3jn/shared/format';
import { apiRequest } from '@/lib/api-client';
import { useT } from '@/lib/i18n';

type Refund = { id: string; provider: string; intentId: string; kind: string; amountMinor: number; currency: string; payer: { name: string | null; email: string | null; phone: string | null }; since: string };

/**
 * KODA payments only verify money sent to the platform's own mobile-money
 * number, so refunds of failed raises are made by a person. They are listed
 * here until marked refunded; the investor is told when that happens.
 */
export function ManualRefunds() {
  const t = useT();
  const [rows, setRows] = useState<Refund[] | null>(null);
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => apiRequest<{ refunds: Refund[] }>('/admin/payments/manual-refunds').then((r) => setRows(r.refunds)).catch(() => setRows([])), []);
  useEffect(() => void load(), [load]);

  async function done(id: string) {
    setBusy(id);
    setError(null);
    try {
      await apiRequest(`/admin/payments/${id}/refunded`, { method: 'POST', body: { reference: refs[id] ?? '' } });
      await load();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Could not save.'));
    } finally {
      setBusy(null);
    }
  }

  if (!rows?.length) return null;
  return (
    <section className="lux panel mb-8 p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Smartphone size={18} className="text-[#f2b84b]" /> {t('Mobile-money refunds to make by hand ({n})', { n: rows.length })}</h2>
      <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{t("These investors paid through KODA into the platform's mobile-money account and their raise failed. Send each one the full amount, then enter the transaction reference. The investor is notified.")}</p>
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border hairline p-3 text-sm">
            <div className="min-w-[14rem] flex-1">
              <p className="font-semibold">{t('{amount} to {name}', { amount: formatMinor(r.amountMinor, r.currency), name: r.payer.name ?? t('investor') })}</p>
              <p className="text-xs text-[hsl(var(--lux-muted))]">{r.payer.phone ?? t('no phone on file')} · {r.payer.email} · {r.provider.toUpperCase()} {r.intentId}</p>
            </div>
            <input value={refs[r.id] ?? ''} onChange={(e) => setRefs({ ...refs, [r.id]: e.target.value })} placeholder={t('Refund transaction reference')} className="field !h-10 w-56" aria-label={t('Refund reference for {name}', { name: r.payer.name ?? r.intentId })} />
            <button type="button" onClick={() => done(r.id)} disabled={busy === r.id || (refs[r.id] ?? '').trim().length < 3} className="btn-gold !h-10 disabled:opacity-40">
              {busy === r.id ? <Loader2 size={14} className="animate-spin" /> : t('Mark refunded')}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="mt-3 text-sm text-[#ff8a8a]">{error}</p>}
    </section>
  );
}
