'use client';

import { PayMethodPicker, usePayMethods } from '@/components/pay-method';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileUp, Loader2, Paperclip, Sparkles, X } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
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
          <span className="font-semibold">{meta.grossLabel} ({period.currency})</span>
          <input type="number" min={0} step="0.01" value={gross} onChange={(e) => setGross(e.target.value)} className="field tnum mt-1.5 w-full" placeholder="0.00" />
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Deductions ({period.currency})</span>
          <input type="number" min={0} step="0.01" value={deductions} onChange={(e) => setDeductions(e.target.value)} className="field tnum mt-1.5 w-full" />
          <span className="mt-1 block text-xs text-[hsl(var(--lux-faint))]">{meta.deductionsLabel}</span>
        </label>
      </div>
      <p className="tnum mt-3 text-sm text-[hsl(var(--lux-muted))]">
        {meta.label}: <strong className="text-white">{formatMinor(Math.round(basis * 100), period.currency)}</strong> · Investors&apos; {period.ratePct}% pool: <strong className="text-white">{formatMinor(Math.round(owed * 100), period.currency)}</strong> (before the ceiling and the unsold part of the pool)
      </p>
      <div className="mt-4">
        <p className="text-sm font-semibold">Evidence</p>
        <p className="text-xs text-[hsl(var(--lux-faint))]">Bank statements, invoices, sales or point-of-sale reports for this period. PDF or images. A month with no revenue still needs evidence.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((f) => (
            <span key={f.id} className="chip !h-8"><Paperclip size={12} /> {f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))}><X size={12} /></button></span>
          ))}
          <label className="chip !h-8 cursor-pointer">
            {uploading ? <Loader2 size={12} className="animate-spin" /> : <FileUp size={12} />} Add files
            <input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => upload(e.target.files)} />
          </label>
        </div>
      </div>
      <label className="mt-4 block text-sm">
        <span className="font-semibold">Note for the reviewer (optional)</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="field mt-1.5 w-full !h-auto py-2" placeholder="Anything unusual this period" />
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{error}</p>}
      <button type="button" onClick={submit} disabled={busy || uploading || gross === '' || !files.length} className="btn-gold mt-4 disabled:opacity-40">
        {busy ? <Loader2 size={16} className="animate-spin" /> : 'Submit for review'}
      </button>
    </div>
  );
}

function ContractCard({ c, reload }: { c: Contract; reload: () => void }) {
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
            <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{c.ratePct}% of {basisMeta(c.basis).short} · {frequencyLabel(c.frequency)} · ceiling {c.repaymentCap}×</p>
            <h2 className="font-display mt-1 text-2xl">{c.title}</h2>
            <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{c.investors} investors · contract {fmtDate(c.startAt)} to {fmtDate(c.endAt)}{c.contractStatus === 'COMPLETED' && ' · completed'}</p>
          </div>
          <Link href={`/projects/${c.slug}`} className="btn-ghost !h-9 !px-4 !text-sm">Public page</Link>
        </div>

        {c.ceilingMinor && (
          <div className="mt-5">
            <div className="mb-1.5 flex flex-wrap justify-between gap-x-3 text-sm"><span>Repaid to investors</span><span className="tnum font-bold">{formatMinor(c.allocatedMinor, c.currency)} of {formatMinor(c.ceilingMinor, c.currency)} ceiling</span></div>
            <ProgressBar pct={repaidPct} color="var(--viz-2)" />
          </div>
        )}

        {error && <p role="alert" className="mt-4 text-sm text-[#ff8a8a]">{error}</p>}

        <div className="mt-6 overflow-x-auto">
          {c.periods.some((p) => p.status === 'PAYABLE') && <PayMethodPicker methods={methods.methods} value={methods.method} onChange={methods.setMethod} className="mb-4 max-w-md" />}
          <table className="stack-sm w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-[hsl(var(--lux-muted))]">
              <tr className="border-b hairline"><th className="py-2 pr-3 font-semibold">Period</th><th className="px-3 font-semibold">Due by</th><th className="px-3 font-semibold">Status</th><th className="px-3 text-right font-semibold">Reported</th><th className="px-3 text-right font-semibold">To investors</th><th className="py-2 pl-3 text-right font-semibold">Action</th></tr>
            </thead>
            <tbody>
              {c.periods.map((p) => {
                const ended = new Date(p.periodEnd).getTime() <= now;
                const canReport = ended && REPORTABLE.includes(p.status);
                return (
                  <tr key={p.id} className="border-b hairline align-top last:border-0">
                    <td className="full py-3 pr-3"><p className="font-semibold">Period {p.index + 1}{p.isFinal && ' (final)'}</p><p className="text-xs text-[hsl(var(--lux-faint))]">{fmtDate(p.periodStart)} – {fmtDate(p.periodEnd)}</p></td>
                    <td data-l="Due by" className="px-3 py-3">{fmtDate(p.dueAt)}</td>
                    <td data-l="Status" className="px-3 py-3">
                      <PeriodStatus status={ended || p.status !== 'OPEN' ? p.status : 'OPEN'} />
                      {p.disputeReason && p.status === 'DISPUTED' && <p className="mt-1.5 max-w-xs text-xs text-[#f18a59]">{p.disputeReason}</p>}
                      {p.reconciliation?.summary && <p className="mt-1.5 flex max-w-xs gap-1 text-xs text-[hsl(var(--lux-muted))]"><Sparkles size={12} className="mt-0.5 shrink-0" />{p.reconciliation.summary}</p>}
                    </td>
                    <td data-l="Reported" className="tnum px-3 py-3 text-right">{p.basisMinor ? formatMinor(p.basisMinor, p.currency) : '—'}</td>
                    <td data-l="To investors" className="tnum px-3 py-3 text-right font-semibold">{p.fundingMinor ? formatMinor(p.fundingMinor, p.currency) : '—'}</td>
                    <td className="full py-3 pl-3 text-right">
                      {p.status === 'PAYABLE' ? (
                        <button type="button" onClick={() => pay(p)} disabled={paying === p.id} className="btn-gold !h-9 !px-4 !text-sm">{paying === p.id ? <Loader2 size={14} className="animate-spin" /> : `Pay ${formatMinor(p.fundingMinor, p.currency)}`}</button>
                      ) : canReport ? (
                        <button type="button" onClick={() => setOpen(open === p.id ? null : p.id)} className="btn-ghost !h-9 !px-4 !text-sm">{p.basisMinor ? 'Update report' : 'Report'}</button>
                      ) : p.status === 'SETTLED' ? (
                        <CheckCircle2 size={18} className="text-[#0aac23] sm:ml-auto" aria-label="Settled" />
                      ) : !ended ? (
                        <span className="text-xs text-[hsl(var(--lux-faint))]">Report after {fmtDate(p.periodEnd)}</span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {c.periods.length === 0 && <p className="py-6 text-center text-sm text-[hsl(var(--lux-muted))]">The first period starts on {fmtDate(c.startAt)}.</p>}
        </div>
        {open && <ReportForm key={open} period={c.periods.find((p) => p.id === open)!} onDone={() => { setOpen(null); reload(); }} />}
      </div>
    </section>
  );
}

export default function RoyaltiesPage() {
  const [data, setData] = useState<Contract[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    apiRequest<{ contracts: Contract[] }>('/royalty/mine').then((r) => setData(r.contracts)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  if (error) return <p className="text-[#ff8a8a]">{error}</p>;
  if (!data) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const due = data.flatMap((c) => c.periods.filter((p) => p.status === 'PAYABLE'));
  const overdue = data.flatMap((c) => c.periods.filter((p) => p.status === 'OVERDUE'));
  const cur = data[0]?.currency ?? 'USD';

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Revenue reporting</p>
        <h1 className="font-display mt-2 text-4xl sm:text-5xl">Royalty payments</h1>
        <p className="mt-3 max-w-2xl text-[hsl(var(--lux-muted))]">After each period, report your figures with evidence. An independent reviewer checks them, then you pay investors their share. Payments stop at the agreed ceiling or the end of the term.</p>
      </header>

      {data.length === 0 ? (
        <div className="panel p-10 text-center">
          <p className="font-display text-2xl">No active revenue-share contracts.</p>
          <p className="mx-auto mt-2 max-w-md text-[hsl(var(--lux-muted))]">When a royalty raise closes successfully, its reporting periods appear here.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <StatTile label="Payments due" value={due.length} note={due.length ? formatMinor(due.reduce((s, p) => s + BigInt(p.fundingMinor ?? '0'), 0n), cur) : 'Nothing to pay now'} accent="var(--viz-1)" />
            <StatTile label="Reports overdue" value={overdue.length} note={overdue.length ? 'Report these as soon as you can' : 'All up to date'} accent={overdue.length ? '#dc3c3d' : 'var(--viz-6)'} />
            <StatTile label="Repaid to investors" value={formatMinor(data.reduce((s, c) => s + BigInt(c.allocatedMinor), 0n), cur)} accent="var(--viz-2)" />
          </div>
          {data.map((c) => <ContractCard key={c.projectId} c={c} reload={load} />)}
        </>
      )}
    </div>
  );
}
