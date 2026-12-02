'use client';

import { useCallback, useEffect, useState } from 'react';
import { Landmark, Loader2, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';

type Account = { id: string; name: string; email: string; accountId: string | null; status: string };
const STATUS: Record<string, { label: string; cls: string }> = {
  COMPLETED: { label: 'Ready for payouts', cls: 'text-[#5ee6a0]' },
  PENDING: { label: 'Set-up started, not finished', cls: 'text-[#f2b84b]' },
  NOT_STARTED: { label: 'Not connected', cls: 'text-[hsl(var(--lux-muted))]' },
};

/** Founders' Stripe payout accounts: who can receive their raise, and who still has to finish set-up. */
export default function StripeMonitorPage() {
  const [data, setData] = useState<{ stripeConfigured: boolean; accounts: Account[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    apiRequest<{ stripeConfigured: boolean; accounts: Account[] }>('/admin/stripe/monitor')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load.'));
  }, []);
  useEffect(() => load(), [load]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow"><Landmark size={13} /> Stripe payouts</p>
          <h1 className="font-display mt-2 text-4xl">Founders&apos; payout accounts</h1>
          <p className="mt-2 max-w-2xl text-[hsl(var(--lux-muted))]">A founder must finish Stripe set-up before a successful raise can be paid out. Accounts update automatically from Stripe.</p>
        </div>
        <button type="button" onClick={load} className="btn-ghost !h-10"><RefreshCw size={15} /> Refresh</button>
      </header>

      {data && !data.stripeConfigured && <p className="panel p-4 text-sm text-[#f2b84b]">Stripe is not set up: add STRIPE_SECRET_KEY and the webhook secrets in the hosting settings.</p>}
      {error ? (
        <p className="panel p-6 text-[#ff8a8a]">{error}</p>
      ) : !data ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : data.accounts.length === 0 ? (
        <p className="panel p-6 text-[hsl(var(--lux-muted))]">No founders yet.</p>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="stack-sm w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-[hsl(var(--lux-faint))]">
              <tr><th className="px-4 py-3">Founder</th><th className="px-4 py-3">Stripe account</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody>
              {data.accounts.map((a) => {
                const s = STATUS[a.status] ?? { label: a.status, cls: '' };
                return (
                  <tr key={a.id} className="border-t hairline">
                    <td className="px-4 py-3" data-label="Founder"><span className="font-semibold">{a.name}</span><span className="block text-xs text-[hsl(var(--lux-muted))]">{a.email}</span></td>
                    <td className="px-4 py-3 font-mono text-xs" data-label="Stripe account">{a.accountId ?? '—'}</td>
                    <td className={`px-4 py-3 font-semibold ${s.cls}`} data-label="Status">{s.label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
