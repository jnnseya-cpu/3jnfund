'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileSignature, FileText, Loader2, Paperclip, Upload, XCircle } from 'lucide-react';
import { AGREEMENT_STATUSES, REQUEST_STATUSES, type RequestStatus } from '@3jn/shared/documents';
import { apiRequest } from '@/lib/api-client';
import { uploadFile } from '@/lib/storage-service';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { localeOf } from '@3jn/shared/i18n';

type Req = {
  id: string;
  kind: string;
  title: string;
  message: string;
  required: boolean;
  status: RequestStatus;
  project: string | null;
  dueAt: string | null;
  reviewNote: string | null;
  files: { id: string; url: string }[];
};
type Agreement = { id: string; kind: string; title: string; status: keyof typeof AGREEMENT_STATUSES; signedAt: string | null; createdAt: string; project: string };

const TONE: Record<string, string> = {
  warning: 'bg-[#d28e05]/20 text-[#f2b84b]',
  info: 'bg-[#338ced]/20 text-[#8fc3ff]',
  success: 'bg-[#0aac23]/20 text-[#53c556]',
  danger: 'bg-[#eb6263]/20 text-[#ff8a8a]',
  muted: 'bg-white/10 text-white/70',
};

/** Everything the platform needs from this user: documents to upload and agreements to sign. */
export default function DocumentsPage() {
  const { t, lang } = useI18n();
  const [data, setData] = useState<{ requests: Req[]; agreements: Agreement[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    apiRequest<{ requests: Req[]; agreements: Agreement[] }>('/documents')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : t('Something went wrong. Please try again.')));
  }, [t]);
  useEffect(() => load(), [load]);

  if (error) return <p className="panel p-6 text-[#ff8a8a]">{error}</p>;
  if (!data) return <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>;

  const toSign = data.agreements.filter((a) => a.status === 'PENDING_SIGNATURE');
  const open = data.requests.filter((r) => r.status === 'REQUESTED' || r.status === 'REJECTED');
  const fmt = (d: string) => new Date(d).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow"><FileText size={13} /> {t('Documents')}</p>
        <h1 className="font-display mt-2 text-4xl">{t('Documents and agreements')}</h1>
        <p className="mt-2 max-w-2xl text-[hsl(var(--lux-muted))]">{t('Upload what we ask for and sign your agreements here. Everything you upload stays private: only you and the 3JN Fund compliance team can see it.')}</p>
      </header>

      {toSign.length + open.length > 0 && (
        <p className="panel flex items-center gap-3 border-[#d28e05]/40 p-4 text-sm">
          <Clock size={16} className="shrink-0 text-[#f2b84b]" />
          {t('{n} things need you: {sign} to sign, {upload} to upload.', { n: toSign.length + open.length, sign: toSign.length, upload: open.length })}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><FileSignature size={18} /> {t('Agreements')}</h2>
        {data.agreements.length === 0 ? (
          <p className="panel p-5 text-sm text-[hsl(var(--lux-muted))]">{t('Your agreements appear here when a raise you are part of reaches its goal.')}</p>
        ) : (
          <div className="panel divide-y divide-[hsl(var(--lux-line))]">
            {data.agreements.map((a) => {
              const s = AGREEMENT_STATUSES[a.status];
              return (
                <Link key={a.id} href={`/dashboard/documents/agreements/${a.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-white/[0.03]">
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.title}</span>
                    <span className="text-xs text-[hsl(var(--lux-muted))]">{a.signedAt ? t('Signed on {date}', { date: fmt(a.signedAt) }) : t('Created on {date}', { date: fmt(a.createdAt) })}</span>
                  </span>
                  <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', TONE[s.tone])}>{a.status === 'PENDING_SIGNATURE' ? t('Sign now') : t(s.label)}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Paperclip size={18} /> {t('Document requests')}</h2>
        {data.requests.length === 0 ? (
          <p className="panel p-5 text-sm text-[hsl(var(--lux-muted))]">{t('Nothing has been requested from you.')}</p>
        ) : (
          <div className="space-y-3">
            {data.requests.map((r) => <RequestCard key={r.id} r={r} onDone={load} fmt={fmt} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function RequestCard({ r, onDone, fmt }: { r: Req; onDone: () => void; fmt: (d: string) => string }) {
  const { t } = useI18n();
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = REQUEST_STATUSES[r.status];
  const canUpload = r.status === 'REQUESTED' || r.status === 'REJECTED';
  const overdue = canUpload && r.dueAt && new Date(r.dueAt).getTime() < Date.now();

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const ids: string[] = [];
      for (const f of files) {
        const up = await uploadFile(f, 'requested_document');
        if (!up.success || !up.id) throw new Error(up.error ?? t('Upload failed. Please try again.'));
        ids.push(up.id);
      }
      await apiRequest(`/documents/requests/${r.id}/submit`, { method: 'POST', body: { fileIds: ids, note: note || undefined } });
      setFiles([]);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{t(r.title)}{!r.required && <span className="ml-2 text-xs font-normal text-[hsl(var(--lux-muted))]">({t('optional')})</span>}</p>
          {r.project && <p className="text-xs text-[hsl(var(--lux-muted))]">{r.project}</p>}
          {r.message && <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{t(r.message)}</p>}
        </div>
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', TONE[s.tone])}>
          {r.status === 'ACCEPTED' ? <CheckCircle2 size={12} /> : r.status === 'REJECTED' ? <XCircle size={12} /> : null}
          {t(s.label)}
        </span>
      </div>
      {r.status === 'REJECTED' && r.reviewNote && <p className="mt-3 rounded-xl bg-[#eb6263]/10 p-3 text-sm text-[#ffb3b3]">{t('What to fix')}: {r.reviewNote}</p>}
      {r.dueAt && canUpload && <p className={cn('mt-2 text-xs', overdue ? 'text-[#ff8a8a]' : 'text-[hsl(var(--lux-faint))]')}>{overdue ? t('Overdue since {date}', { date: fmt(r.dueAt) }) : t('Please upload by {date}', { date: fmt(r.dueAt) })}</p>}
      {r.files.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-2 text-xs">
          {r.files.map((f, i) => <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="underline">{t('File {n}', { n: i + 1 })}</a>)}
        </p>
      )}
      {canUpload && (
        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed hairline p-3 text-sm hover:bg-white/[0.03]">
            <Upload size={16} />
            <span className="flex-1 truncate">{files.length ? files.map((f) => f.name).join(', ') : t('Choose PDF or photo files (10 MB each at most)')}</span>
            <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 10))} />
          </label>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder={t('Add a note for the reviewer (optional)')} className="w-full rounded-xl border hairline bg-transparent px-3 py-2 text-sm" />
          {error && <p role="alert" className="text-sm text-[#ff8a8a]">{error}</p>}
          <button type="button" disabled={busy || files.length === 0} onClick={submit} className="btn-gold !h-10 disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} {t('Send for review')}
          </button>
        </div>
      )}
    </div>
  );
}
