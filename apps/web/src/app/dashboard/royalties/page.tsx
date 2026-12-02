'use client';

import { PayMethodPicker, usePayMethods } from '@/components/pay-method';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileUp, Loader2, Paperclip, Sparkles, X } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useT } from '@/lib/i18n';
import { basisMeta, frequencyLabel } from '@3jn/shared/deal-terms';
import { formatMinor } from '@3jn/shared/format';
import { ProgressBar, StatTile } from '@/components/charts';
import { PeriodStatus, fmtDate } from '@/components/royalty/status';

type Period = {
  id: string; index: number; periodStart: string; periodEnd: string; dueAt: string; isFinal: boolean; status: string; currency: string; basis: string; ratePct: number;
  grossReceiptsMinor: string | null; deductionsMinor: string | null; basisMinor: string | null; poolMinor: string | null; fundingMinor: string | null;
  evidence: { fileId: string; name: string }[]; note: string | null; reconciliation: { summary?: string; reviewer?: string; questionsForFounder?: string[] } | null;
  approvedAt: string | null; approvedByAgent: boolean; settledAt: string | null; disputeReason: string | null;
};
type Contract = {
  projectId: string; title: string; slug: string; currency: string; contractStatus: string; basis: string; ratePct: number; repaymentCap: number; frequency: string;
  startAt: string | null; endAt: string | null; investors: number; raisedMinor: string; allocatedMinor: string; ceilingMinor: string | null; periods: Period[];
};

const REPORTABLE = ['OPEN', 'OVERDUE', 'EVIDENCE_RECEIVED', 'RECONCILED', 'DISPUTED'];

function ReportForm({ period, onDone }: { period: Period; onDone: () => void }) {
  const t = useT();
  const meta = basisMeta(period.basis);
  const [gross, setGross] = useState(period.grossReceiptsMinor ? String(Number(period.grossReceiptsMinor) / 100) : '');
  const [deductions, setDeductions] = useState(period.deductionsMinor ? String(Number(period.deductionsMinor) / 100) : '0');
  const [note, setNote] = useState(period.note ?? '');
  const [files, setFiles] = useState<{ id: string; name: string }[]>(period.evidence.map((e) => ({ id: e.fileId, name: e.name })));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const basis = Math.max(0, (Number(gross) || 0) - (Number(deductions) || 0));
  const owed = (basis * period.ratePct) / 100;

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setUploading(true);
    setError(null);
    try {
      for (const f of Array.from(list)) {
        const form = new FormData();
        form.append('purpose', 'royalty_evidence');
        form.append('file', f);
        const r = await apiRequest<{ id: string }>('/files', { method: 'POST', body: form });
        setFiles((x) => [...x, { id: r.id, name: f.name }]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/royalty/periods/${period.id}/evidence`, { method: 'POST', body: { grossReceipts: Number(gross) || 0, deductions: Number(deductions) || 0, evidenceFileIds: files.map((f) => f.id), note: note || undefined } });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-2xl border hairline bg-white/[0.03] p-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm">
          <span className="font-semibold">{t(meta.grossLabel)} ({period.currency})</span>
          <input type="number" min={0} step="0.01" value={gross} onChange={(e) => setGross(e.target.value)} className="field tnum mt-1.5 w-full" placeholder="0.00" />
        </label>
        <label className="block text-sm">
          <span className="font-semibold">{t('Deductions ({currency})', { currency: period.currency })}</span>
          <input type="number" min={0} step="0.01" value={deductions} onChange={(e) => setDeductions(e.target.value)} className="field tnum mt-1.5 w-full" />
          <span className="mt-1 block text-xs text-[hsl(var(--lux-faint))]">{t(meta.deductionsLabel)}</span>
        </label>
      </div>
      <p className="tnum mt-3 text-sm text-[hsl(var(--lux-muted))]">
        {t('{label}:', { label: t(meta.label) })} <strong className="text-white">{formatMinor(Math.round(basis * 100), period.currency)}</strong> · {t("Investors' {pct}% pool:", { pct: period.ratePct })} <strong className="text-white">{formatMinor(Math.round(owed * 100), period.currency)}</strong> {t('(before the ceiling and the unsold part of the pool)')}
      </p>
      <div className="mt-4">
        <p className="text-sm font-semibold">{t('Evidence')}</p>
        <p className="text-xs text-[hsl(var(--lux-faint))]">{t('Bank statements, invoices, sales or point-of-sale reports for this period. PDF or images. A month with no revenue still needs evidence.')}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((f) => (
            <span key={f.id} className="chip !h-8"><Paperclip size={12} /> {f.name}<button type="button" aria-label={t('Remove {name}', { name: f.name })} onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))}><X size={12} /></button></span>
          ))}
          <label className="chip !h-8 cursor-pointer">
            {uploading ? <Loader2 size={12} className="animate-spin" /> : <FileUp size={12} />} {t('Add files')}
            <input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => upload(e.target.files)} />
          </label>
        </div>
      </div>
      <label className="mt-4 block text-sm">
        <span className="font-semibold">{t('Note for the reviewer (optional)')}</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="field mt-1.5 w-full !h-auto py-2" placeholder={t('Anything unusual this period')} />
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{t(error)}</p>}
      <button type="button" onClick={submit} disabled={busy || uploading || gross === '' || !files.length} className="btn-gold mt-4 disabled:opacity-40">
        {busy ? <Loader2 size={16} className="animate-spin" /> : t('Submit for review')}
      </button>
    </div>
  );
}

function ContractCard({ c, reload }: { c: Contract; reload: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = Date.now();
  const repaidPct = c.ceilingMinor ? (Number(c.allocatedMinor) / Number(c.ceilingMinor)) * 100 : 0;

  const methods = usePayMethods();

  async function pay(p: Period) {
    setPaying(p.id);
    setError(null);
    try {
      const r = await apiRequest<{ checkoutUrl?: string }>(`/royalty/periods/${p.id}/pay`, { method: 'POST', body: { method: methods.method } });
      if (r.checkoutUrl) {
        window.location.href = r.checkoutUrl;
        return;
      }
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment failed.');
    } finally {
      setPaying(null);
    }
  }

  return (
    <section className="panel overflow-hidden">
      <div className="h-1 bg-[var(--viz-2)]" />
      <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('{pct}% of {basis} · {frequency} · ceiling {cap}×', { pct: c.ratePct, basis: t(basisMeta(c.basis).short), frequency: t(frequencyLabel(c.frequency)), cap: c.repaymentCap })}</p>
            <h2 className="font-display mt-1 text-2xl">{c.title}</h2>
            <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{t('{n} investors · contract {start} to {end}', { n: c.investors, start: fmtDate(c.startAt), end: fmtDate(c.endAt) })}{c.contractStatus === 'COMPLETED' && ` · ${t('completed')}`}</p>
          </div>
          <Link href={`/projects/${c.slug}`} className="btn-ghost !h-9 !px-4 !text-sm">{t('Public page')}</Link>
        </div>

        {c.ceilingMinor && (
          <div className="mt-5">
            <div className="mb-1.5 flex flex-wrap justify-between gap-x-3 text-sm"><span>{t('Repaid to investors')}</span><span className="tnum font-bold">{t('{repaid} of {ceiling} ceiling', { repaid: formatMinor(c.allocatedMinor, c.currency), ceiling: formatMinor(c.ceilingMinor, c.currency) })}</span></div>
            <ProgressBar pct={repaidPct} color="var(--viz-2)" />
          </div>
        )}

        {error && <p role="alert" className="mt-4 text-sm text-[#ff8a8a]">{t(error)}</p>}

        <div className="mt-6 overflow-x-auto">
          {c.periods.some((p) => p.status === 'PAYABLE') && <PayMethodPicker methods={methods.methods} value={methods.method} onChange={methods.setMethod} className="mb-4 max-w-md" />}
          {c.periods.some((p) => p.status === 'PAYABLE') && <p className="mb-4 text-xs text-[hsl(var(--lux-faint))]">{t('Investors receive the full amount. The card or mobile-money fee is added on top of what you pay.')}</p>}
          <table className="stack-sm w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-[hsl(var(--lux-muted))]">
              <tr className="border-b hairline"><th className="py-2 pr-3 font-semibold">{t('Period')}</th><th className="px-3 font-semibold">{t('Due by')}</th><th className="px-3 font-semibold">{t('Status')}</th><th className="px-3 text-right font-semibold">{t('Reported')}</th><th className="px-3 text-right font-semibold">{t('To investors')}</th><th className="py-2 pl-3 text-right font-semibold">{t('Action')}</th></tr>
            </thead>
            <tbody>
              {c.periods.map((p) => {
                const ended = new Date(p.periodEnd).getTime() <= now;
                const canReport = ended && REPORTABLE.includes(p.status);
                return (
                  <tr key={p.id} className="border-b hairline align-top last:border-0">
                    <td className="full py-3 pr-3"><p className="font-semibold">{t('Period {n}', { n: p.index + 1 })}{p.isFinal && ` ${t('(final)')}`}</p><p className="text-xs text-[hsl(var(--lux-faint))]">{fmtDate(p.periodStart)} – {fmtDate(p.periodEnd)}</p></td>
                    <td data-l={t('Due by')} className="px-3 py-3">{fmtDate(p.dueAt)}</td>
                    <td data-l={t('Status')} className="px-3 py-3">
                      <PeriodStatus status={ended || p.status !== 'OPEN' ? p.status : 'OPEN'} />
                      {p.disputeReason && p.status === 'DISPUTED' && <p className="mt-1.5 max-w-xs text-xs text-[#f18a59]">{p.disputeReason}</p>}
                      {p.reconciliation?.summary && <p className="mt-1.5 flex max-w-xs gap-1 text-xs text-[hsl(var(--lux-muted))]"><Sparkles size={12} className="mt-0.5 shrink-0" />{p.reconciliation.summary}</p>}
                    </td>
                    <td data-l={t('Reported')} className="tnum px-3 py-3 text-right">{p.basisMinor ? formatMinor(p.basisMinor, p.currency) : '—'}</td>
                    <td data-l={t('To investors')} className="tnum px-3 py-3 text-right font-semibold">{p.fundingMinor ? formatMinor(p.fundingMinor, p.currency) : '—'}</td>
                    <td className="full py-3 pl-3 text-right">
                      {p.status === 'PAYABLE' ? (
                        <button type="button" onClick={() => pay(p)} disabled={paying === p.id} className="btn-gold !h-9 !px-4 !text-sm">{paying === p.id ? <Loader2 size={14} className="animate-spin" /> : t('Pay {amount}', { amount: formatMinor(Number(p.fundingMinor) + Math.round(methods.feeFor(Number(p.fundingMinor) / 100) * 100), p.currency) })}</button>
                      ) : canReport ? (
                        <button type="button" onClick={() => setOpen(open === p.id ? null : p.id)} className="btn-ghost !h-9 !px-4 !text-sm">{p.basisMinor ? t('Update report') : t('Report')}</button>
                      ) : p.status === 'SETTLED' ? (
                        <CheckCircle2 size={18} className="text-[#0aac23] sm:ml-auto" aria-label={t('Settled')} />
                      ) : !ended ? (
                        <span className="text-xs text-[hsl(var(--lux-faint))]">{t('Report after {date}', { date: fmtDate(p.periodEnd) })}</span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {c.periods.length === 0 && <p className="py-6 text-center text-sm text-[hsl(var(--lux-muted))]">{t('The first period starts on {date}.', { date: fmtDate(c.startAt) })}</p>}
        </div>
        {open && <ReportForm key={open} period={c.periods.find((p) => p.id === open)!} onDone={() => { setOpen(null); reload(); }} />}
      </div>
    </section>
  );
}

export default function RoyaltiesPage() {
  const t = useT();
  const [data, setData] = useState<Contract[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    apiRequest<{ contracts: Contract[] }>('/royalty/mine').then((r) => setData(r.contracts)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  if (error) return <p className="text-[#ff8a8a]">{t(error)}</p>;
  if (!data) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const due = data.flatMap((c) => c.periods.filter((p) => p.status === 'PAYABLE'));
  const overdue = data.flatMap((c) => c.periods.filter((p) => p.status === 'OVERDUE'));
  const cur = data[0]?.currency ?? 'USD';

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">{t('Revenue reporting')}</p>
        <h1 className="font-display mt-2 text-4xl sm:text-5xl">{t('Royalty payments')}</h1>
        <p className="mt-3 max-w-2xl text-[hsl(var(--lux-muted))]">{t('After each period, report your figures with evidence. An independent reviewer checks them, then you pay investors their share. Payments stop at the agreed ceiling or the end of the term.')}</p>
      </header>

      {data.length === 0 ? (
        <div className="panel p-10 text-center">
          <p className="font-display text-2xl">{t('No active revenue-share contracts.')}</p>
          <p className="mx-auto mt-2 max-w-md text-[hsl(var(--lux-muted))]">{t('When a royalty raise closes successfully, its reporting periods appear here.')}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <StatTile label={t('Payments due')} value={due.length} note={due.length ? formatMinor(due.reduce((s, p) => s + BigInt(p.fundingMinor ?? '0'), 0n), cur) : t('Nothing to pay now')} accent="var(--viz-1)" />
            <StatTile label={t('Reports overdue')} value={overdue.length} note={overdue.length ? t('Report these as soon as you can') : t('All up to date')} accent={overdue.length ? '#dc3c3d' : 'var(--viz-6)'} />
            <StatTile label={t('Repaid to investors')} value={formatMinor(data.reduce((s, c) => s + BigInt(c.allocatedMinor), 0n), cur)} accent="var(--viz-2)" />
          </div>
          {data.map((c) => <ContractCard key={c.projectId} c={c} reload={load} />)}
        </>
      )}
    </div>
  );
}
