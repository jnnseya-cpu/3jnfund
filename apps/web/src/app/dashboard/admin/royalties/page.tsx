'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Paperclip, Sparkles } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { basisMeta } from '@3jn/shared/deal-terms';
import { formatMinor } from '@3jn/shared/format';
import { cn } from '@/lib/utils';
import { PeriodStatus, fmtDate } from '@/components/royalty/status';
import { useT } from '@/lib/i18n';

type Row = {
  id: string; index: number; periodStart: string; periodEnd: string; dueAt: string; isFinal: boolean; status: string; currency: string; basis: string; ratePct: number;
  grossReceiptsMinor: string | null; deductionsMinor: string | null; basisMinor: string | null; poolMinor: string | null; fundingMinor: string | null;
  evidence: { fileId: string; name: string }[]; note: string | null; approvedByAgent: boolean; approvedAt: string | null; settledAt: string | null; disputeReason: string | null;
  reconciliation: { verdict?: string; confidence?: number; summary?: string; reviewer?: string; checks?: { check: string; result: string; detail: string }[]; questionsForFounder?: string[] } | null;
  projectTitle: string; slug: string; ownerName: string;
};

const TABS = [
  { key: 'review', label: 'Needs review', statuses: ['EVIDENCE_RECEIVED', 'RECONCILED', 'DISPUTED'] },
  { key: 'late', label: 'Overdue', statuses: ['OVERDUE', 'PAYABLE'] },
  { key: 'done', label: 'Paid out', statuses: ['PAYING', 'SETTLED'] },
] as const;

function ReviewCard({ r, reload }: { r: Row; reload: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'approve' | 'dispute' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const meta = basisMeta(r.basis);
  const t = useT();

  async function act(kind: 'approve' | 'dispute') {
    setBusy(kind);
    setError(null);
    try {
      await apiRequest(`/royalty/periods/${r.id}/${kind}`, { method: 'POST', body: kind === 'dispute' ? { reason } : {} });
      reload();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Action failed.'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="panel p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{r.ownerName} · {r.isFinal ? t('period {n} (final)', { n: r.index + 1 }) : t('period {n}', { n: r.index + 1 })} · {fmtDate(r.periodStart)} – {fmtDate(r.periodEnd)}</p>
          <Link href={`/projects/${r.slug}`} className="font-display mt-1 block text-xl hover:underline">{r.projectTitle}</Link>
        </div>
        <PeriodStatus status={r.status} />
      </div>
      <dl className="tnum mt-4 grid gap-3 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t(meta.grossLabel)}</dt><dd className="font-semibold">{formatMinor(r.grossReceiptsMinor, r.currency)}</dd></div>
        <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Deductions')}</dt><dd className="font-semibold">{formatMinor(r.deductionsMinor, r.currency)}</dd></div>
        <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t(meta.label)}</dt><dd className="font-extrabold">{formatMinor(r.basisMinor, r.currency)}</dd></div>
        <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Investor pool ({n}%)', { n: r.ratePct })}</dt><dd className="font-semibold">{r.basisMinor ? formatMinor((BigInt(r.basisMinor) * BigInt(Math.round(r.ratePct * 100))) / 10000n, r.currency) : '—'}</dd></div>
      </dl>
      {r.note && <p className="mt-3 text-sm text-[hsl(var(--lux-text)/0.85)]"><strong>{t('Founder:')}</strong> {r.note}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {r.evidence.map((e) => <a key={e.fileId} href={`/api/v1/files/${e.fileId}`} target="_blank" rel="noreferrer" className="chip !h-8"><Paperclip size={12} /> {e.name}</a>)}
      </div>
      {r.reconciliation && (
        <div className="mt-4 rounded-2xl bg-white/[0.03] p-4 text-sm">
          <p className="flex items-center gap-2 font-bold"><Sparkles size={14} /> {r.reconciliation.reviewer ?? t('Review')}: {r.reconciliation.verdict === 'CONSISTENT' ? t('consistent') : t('needs a person')}{r.reconciliation.confidence != null && ` · ${t('confidence {n}%', { n: Math.round(r.reconciliation.confidence * 100) })}`}</p>
          {r.reconciliation.summary && <p className="mt-1.5 text-[hsl(var(--lux-text)/0.85)]">{r.reconciliation.summary}</p>}
          <ul className="mt-2 space-y-1">
            {r.reconciliation.checks?.map((c, i) => (
              <li key={i} className="text-xs"><span className={cn('font-bold', c.result === 'pass' ? 'text-[#53c556]' : c.result === 'warn' ? 'text-[#f2b84b]' : 'text-[#ff8a8a]')}>{t(c.result).toUpperCase()}</span> {c.check}: <span className="text-[hsl(var(--lux-muted))]">{c.detail}</span></li>
            ))}
          </ul>
          {!!r.reconciliation.questionsForFounder?.length && <p className="mt-2 text-xs text-[hsl(var(--lux-muted))]">{t('Questions:')} {r.reconciliation.questionsForFounder.join(' · ')}</p>}
        </div>
      )}
      {r.status === 'DISPUTED' && r.disputeReason && <p className="mt-3 text-sm text-[#f18a59]">{t('Sent back:')} {r.disputeReason}</p>}
      {['EVIDENCE_RECEIVED', 'RECONCILED', 'DISPUTED'].includes(r.status) && (
        <div className="mt-5 grid gap-3 border-t hairline pt-4 md:grid-cols-[auto_1fr_auto] md:items-start">
          <button type="button" onClick={() => act('approve')} disabled={!!busy} className="btn-gold !h-10">{busy === 'approve' ? <Loader2 size={14} className="animate-spin" /> : <><Check size={15} /> {t('Approve and calculate payments')}</>}</button>
          {r.status !== 'DISPUTED' && <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={1} placeholder={t('What should the founder fix? (to send it back)')} className="field !h-10 w-full py-2" />}
          {r.status !== 'DISPUTED' && <button type="button" onClick={() => act('dispute')} disabled={!!busy || reason.trim().length < 10} className="btn-ghost !h-10 disabled:opacity-40">{busy === 'dispute' ? <Loader2 size={14} className="animate-spin" /> : t('Send back')}</button>}
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{error}</p>}
    </div>
  );
}

export default function AdminRoyaltiesPage() {
  const t = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('review');
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    apiRequest<{ periods: Row[] }>('/admin/royalty/periods').then((r) => setRows(r.periods)).catch((e) => setError(t(e.message)));
  }, [t]);
  useEffect(load, [load]);

  if (error) return <p className="text-[#ff8a8a]">{error}</p>;
  if (!rows) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const now = Date.now();
  const inTab = (key: string) => {
    const def = TABS.find((x) => x.key === key)!;
    return rows.filter((r) => (def.statuses as readonly string[]).includes(r.status) && (key !== 'late' || r.status === 'OVERDUE' || new Date(r.dueAt).getTime() < now));
  };
  const list = inTab(tab);

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">{t('Operations')}</p>
        <h1 className="font-display mt-2 text-4xl sm:text-5xl">{t('Royalty servicing')}</h1>
        <p className="mt-3 max-w-2xl text-[hsl(var(--lux-muted))]">{t('The AI Royalty Auditor checks every report and approves clean ones. Reports it is unsure about wait here. Founders can never approve their own figures, and only people can send a report back.')}</p>
      </header>
      <div role="tablist" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button key={item.key} role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)} className="chip" aria-pressed={tab === item.key}>
            {t(item.label)} <span className="tnum ml-1 rounded-full bg-white/10 px-2 text-xs">{inTab(item.key).length}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="panel p-10 text-center text-[hsl(var(--lux-muted))]">{t('Nothing here right now.')}</div>
      ) : tab === 'review' ? (
        list.map((r) => <ReviewCard key={r.id} r={r} reload={load} />)
      ) : (
        <div className="panel overflow-x-auto">
          <table className="stack-sm w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-[hsl(var(--lux-muted))]"><tr className="border-b hairline"><th className="px-6 py-3">{t('Project')}</th><th className="px-3">{t('Period')}</th><th className="px-3">{t('Due')}</th><th className="px-3">{t('Status')}</th><th className="px-6 text-right">{t('To investors')}</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-b hairline last:border-0">
                  <td className="full px-6 py-3"><Link href={`/projects/${r.slug}`} className="font-semibold hover:underline">{r.projectTitle}</Link><p className="text-xs text-[hsl(var(--lux-faint))]">{r.ownerName}</p></td>
                  <td data-l={t('Period')} className="px-3">{r.index + 1}</td>
                  <td data-l={t('Due')} className="px-3">{fmtDate(r.dueAt)}</td>
                  <td data-l={t('Status')} className="px-3"><PeriodStatus status={r.status} />{r.approvedByAgent && <span className="ml-2 text-xs text-[hsl(var(--lux-faint))]">{t('AI approved')}</span>}</td>
                  <td data-l={t('To investors')} className="tnum px-6 text-right font-semibold">{formatMinor(r.fundingMinor, r.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
