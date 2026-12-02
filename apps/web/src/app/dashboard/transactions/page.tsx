'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Loader2, Receipt } from 'lucide-react';
import { formatMoney } from '@3jn/shared/format';
import { dealTypeLabel } from '@3jn/shared/project-options';
import { apiRequest } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Investment = {
  id: string;
  investmentAmount: number;
  investorProcessingFeeAmount: number;
  equityPercentagePurchased: number;
  status: 'PAID' | 'HELD' | 'PAYMENT_PENDING';
  createdAt: string;
  project: { title: string; type: string; slug: string; currency: string };
};

const STATUS: Record<Investment['status'], { label: string; cls: string }> = {
  PAID: { label: 'Paid', cls: 'text-[#5ee6a0]' },
  PAYMENT_PENDING: { label: 'Waiting for payment', cls: 'text-[#f2b84b]' },
  HELD: { label: 'Refund in progress', cls: 'text-[#f2b84b]' },
};

/** The investor's payments: each investment with its fee and status. */
export default function TransactionsPage() {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<Investment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ investments: Investment[] }>('/user/investments')
      .then((r) => setRows(r.investments ?? []))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your transactions.'));
  }, []);

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow"><Receipt size={13} /> {t('Transactions')}</p>
        <h1 className="font-display mt-2 text-4xl">{t('Your payments')}</h1>
        <p className="mt-2 text-[hsl(var(--lux-muted))]">{t('Every investment, the 2% processing fee and its status. Revenue-share payments you receive are under')} <Link href="/dashboard/income" className="underline">{t('Royalty income')}</Link>{t('; AI credit purchases are in your')} <Link href="/dashboard/wallet" className="underline">{t('wallet')}</Link>.</p>
      </header>
      {error ? (
        <p className="panel p-6 text-[#ff8a8a]">{t(error)}</p>
      ) : !rows ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : rows.length === 0 ? (
        <p className="panel p-6 text-[hsl(var(--lux-muted))]">{t('No investments yet.')} <Link href="/projects" className="underline">{t('Browse opportunities')}</Link>.</p>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="stack-sm w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-[hsl(var(--lux-faint))]">
              <tr><th className="px-4 py-3">{t('Date')}</th><th className="px-4 py-3">{t('Opportunity')}</th><th className="px-4 py-3 text-right">{t('Investment')}</th><th className="px-4 py-3 text-right">{t('Fee')}</th><th className="px-4 py-3 text-right">{t('Total')}</th><th className="px-4 py-3">{t('Status')}</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const cur = r.project.currency;
                const s = STATUS[r.status];
                return (
                  <tr key={r.id} className="border-t hairline">
                    <td className="tnum whitespace-nowrap px-4 py-3 text-[hsl(var(--lux-muted))]" data-label={t('Date')}>{new Date(r.createdAt).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td className="px-4 py-3" data-label={t('Opportunity')}><Link href={`/projects/${r.project.slug}`} className="font-semibold hover:underline">{r.project.title}</Link><span className="block text-xs text-[hsl(var(--lux-muted))]">{t(dealTypeLabel(r.project.type))}{r.equityPercentagePurchased > 0 ? ` · ${t('{pct}% of the company', { pct: r.equityPercentagePurchased.toLocaleString(localeOf(lang), { minimumFractionDigits: 3, maximumFractionDigits: 3 }) })}` : ''}</span></td>
                    <td className="tnum px-4 py-3 text-right" data-label={t('Investment')}>{formatMoney(r.investmentAmount, cur)}</td>
                    <td className="tnum px-4 py-3 text-right" data-label={t('Fee')}>{formatMoney(r.investorProcessingFeeAmount, cur)}</td>
                    <td className="tnum px-4 py-3 text-right font-semibold" data-label={t('Total')}>{formatMoney(r.investmentAmount + r.investorProcessingFeeAmount, cur)}</td>
                    <td className={`px-4 py-3 font-semibold ${s?.cls ?? ''}`} data-label={t('Status')}>{s ? t(s.label) : r.status}</td>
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
