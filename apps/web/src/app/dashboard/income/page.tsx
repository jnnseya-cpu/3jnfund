'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { formatMinor } from '@3jn/shared/format';
import { ProgressBar, StatTile } from '@/components/charts';
import { PAYMENT_STATUS, fmtDate } from '@/components/royalty/status';
import { cn } from '@/lib/utils';

type Holding = {
  projectId: string; title: string; slug: string; contractStatus: string; currency: string;
  creditedMinor: string; capMinor: string | null; paidMinor: string; pendingMinor: string; carriedMinor: string;
  payments: { period: number; periodEnd: string; amountMinor: string; status: string; paidAt: string | null }[];
};

/** An investor's revenue-share income: actual cash received, kept separate from what is pending or carried forward. */
export default function IncomePage() {
  const [rows, setRows] = useState<Holding[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiRequest<{ royalties: Holding[] }>('/dashboard/investor').then((r) => setRows(r.royalties)).catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="text-[#ff8a8a]">{error}</p>;
  if (!rows) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const cur = rows[0]?.currency ?? 'GBP';
  const sum = (k: 'paidMinor' | 'pendingMinor' | 'carriedMinor') => rows.reduce((s, r) => s + BigInt(r[k]), 0n);
  const waiting = rows.some((r) => r.payments.some((p) => p.status === 'WAITING_FOR_ACCOUNT'));

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Royalty income</p>
        <h1 className="font-display mt-2 text-4xl sm:text-5xl">Revenue-share payments</h1>
        <p className="mt-3 max-w-2xl text-[hsl(var(--lux-muted))]">What you have actually received from revenue-share deals, what is on its way, and how far each one is from its repayment ceiling. Payments depend on the business&apos;s revenue and are not guaranteed.</p>
      </header>

      {waiting && (
        <div className="panel border-[#d28e05]/40 p-5 text-sm">
          <p className="font-bold text-[#f2b84b]">Connect your bank account to receive payments</p>
          <p className="mt-1 text-[hsl(var(--lux-muted))]">Some payments are waiting for you. <Link href="/dashboard/account?tab=payouts" className="text-[#7cc4ff] underline">Connect now</Link>.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatTile label="Received" value={formatMinor(sum('paidMinor'), cur)} note="Cash paid to you" accent="var(--viz-6)" />
        <StatTile label="On its way" value={formatMinor(sum('pendingMinor'), cur)} note="Approved, being sent" accent="var(--viz-1)" />
        <StatTile label="Carried forward" value={formatMinor(sum('carriedMinor'), cur)} note="Under £1, paid with a later payment" accent="var(--viz-7)" />
      </div>

      {rows.length === 0 ? (
        <div className="panel p-10 text-center">
          <p className="font-display text-2xl">No revenue-share payments yet.</p>
          <p className="mx-auto mt-2 max-w-md text-[hsl(var(--lux-muted))]">Once a royalty deal you back closes and its first period is reported, your payments appear here.</p>
          <Link href="/projects?type=Royalty" className="btn-gold mt-6">Browse revenue-share deals</Link>
        </div>
      ) : (
        rows.map((h) => {
          const paid = BigInt(h.paidMinor) + BigInt(h.pendingMinor) + BigInt(h.carriedMinor);
          const pct = h.capMinor ? (Number(paid) / Number(h.capMinor)) * 100 : 0;
          return (
            <section key={h.projectId} className="panel p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/projects/${h.slug}`} className="font-display text-2xl hover:underline">{h.title}</Link>
                <span className="text-sm text-[hsl(var(--lux-muted))]">You invested {formatMinor(h.creditedMinor, h.currency)}{h.contractStatus === 'COMPLETED' && ' · contract complete'}</span>
              </div>
              {h.capMinor && (
                <div className="mt-4">
                  <div className="mb-1.5 flex justify-between text-sm"><span>Towards the repayment ceiling</span><span className="tnum font-bold">{formatMinor(paid, h.currency)} of {formatMinor(h.capMinor, h.currency)}</span></div>
                  <ProgressBar pct={pct} color="var(--viz-2)" />
                </div>
              )}
              <table className="stack-sm tnum mt-5 w-full text-sm">
                <thead className="text-left text-xs text-[hsl(var(--lux-muted))]"><tr className="border-b hairline"><th className="py-2">Period</th><th>Ended</th><th>Status</th><th className="text-right">Amount</th></tr></thead>
                <tbody>
                  {h.payments.map((p, i) => (
                    <tr key={i} className="border-b hairline last:border-0">
                      <td data-l="Period" className="py-2.5">{p.period}</td>
                      <td data-l="Ended">{fmtDate(p.periodEnd)}</td>
                      <td data-l="Status" className={cn('text-xs font-semibold', PAYMENT_STATUS[p.status]?.cls)}>{PAYMENT_STATUS[p.status]?.label ?? p.status}{p.paidAt && ` · ${fmtDate(p.paidAt)}`}</td>
                      <td data-l="Amount" className="text-right font-semibold">{formatMinor(p.amountMinor, h.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })
      )}
    </div>
  );
}
