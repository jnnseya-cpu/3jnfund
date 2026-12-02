'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, FileSignature, FileText, Loader2, Plus, RefreshCw, X } from 'lucide-react';
import { DOC_KINDS, REQUEST_STATUSES, type RequestStatus } from '@3jn/shared/documents';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

type Req = {
  id: string;
  kind: string;
  title: string;
  message: string;
  required: boolean;
  status: RequestStatus;
  userName: string;
  userEmail: string;
  project: string | null;
  responseNote: string | null;
  reviewNote: string | null;
  dueAt: string | null;
  submittedAt: string | null;
  files: { id: string; url: string }[];
};
type Raise = { projectId: string; title: string; total: number; signed: number; issuerSigned: boolean; payoutStatus: string | null; blockers: { documents: string[]; signature: boolean } };

const TONE: Record<string, string> = {
  warning: 'bg-[#d28e05]/20 text-[#f2b84b]',
  info: 'bg-[#338ced]/20 text-[#8fc3ff]',
  success: 'bg-[#0aac23]/20 text-[#53c556]',
  danger: 'bg-[#eb6263]/20 text-[#ff8a8a]',
  muted: 'bg-white/10 text-white/70',
};
const FILTERS: { value: string; label: string }[] = [
  { value: 'SUBMITTED', label: 'To check' },
  { value: 'REQUESTED', label: 'Waiting for upload' },
  { value: 'REJECTED', label: 'Sent back' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: '', label: 'All' },
];

/** Compliance desk: ask for documents, check uploads, and follow agreement signatures per funded raise. */
export default function AdminDocumentsPage() {
  const { toast } = useToast();
  const t = useT();
  const [filter, setFilter] = useState('SUBMITTED');
  const [data, setData] = useState<{ requests: Req[]; raises: Raise[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(() => {
    setError(null);
    apiRequest<{ requests: Req[]; raises: Raise[] }>(`/admin/documents${filter ? `?status=${filter}` : ''}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? t(e.message) : t('Could not load.')));
  }, [filter, t]);
  useEffect(() => load(), [load]);

  async function review(id: string, decision: 'ACCEPT' | 'REJECT') {
    let note: string | undefined;
    if (decision === 'REJECT') {
      note = window.prompt(t('What should the user fix? They will see this message.')) ?? undefined;
      if (!note?.trim()) return;
    }
    try {
      await apiRequest(`/admin/documents/requests/${id}/review`, { method: 'POST', body: { decision, note } });
      toast({ title: decision === 'ACCEPT' ? t('Accepted') : t('Sent back to the user') });
      load();
    } catch (e) {
      toast({ title: t('Not saved'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    }
  }

  async function cancel(id: string) {
    if (!window.confirm(t('Cancel this request? It will no longer block a payout.'))) return;
    try {
      await apiRequest(`/admin/documents/requests/${id}/cancel`, { method: 'POST', body: {} });
      load();
    } catch (e) {
      toast({ title: t('Not saved'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow"><FileText size={13} /> {t('Documents')}</p>
          <h1 className="font-display mt-2 text-4xl">{t('Documents and agreements')}</h1>
          <p className="mt-2 max-w-2xl text-[hsl(var(--lux-muted))]">{t('Founders are asked for company documents when they submit a raise. When a raise succeeds, agreements are created for the founder and every investor. A founder is paid only once the required documents are accepted and the issuer agreement is signed.')}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={load} className="btn-ghost !h-10"><RefreshCw size={15} /> {t('Refresh')}</button>
          <button type="button" onClick={() => setShowNew((v) => !v)} className="btn-gold !h-10"><Plus size={15} /> {t('Request a document')}</button>
        </div>
      </header>

      {showNew && <NewRequest onDone={() => { setShowNew(false); load(); }} />}

      {error ? (
        <p className="panel p-6 text-[#ff8a8a]">{error}</p>
      ) : !data ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><FileSignature size={18} /> {t('Signatures by funded raise')}</h2>
            {data.raises.length === 0 ? (
              <p className="panel p-5 text-sm text-[hsl(var(--lux-muted))]">{t('No funded raises yet.')}</p>
            ) : (
              <div className="panel overflow-x-auto">
                <table className="stack-sm w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wider text-[hsl(var(--lux-faint))]">
                    <tr><th className="px-4 py-3">{t('Raise')}</th><th className="px-4 py-3">{t('Signed')}</th><th className="px-4 py-3">{t('Founder signed')}</th><th className="px-4 py-3">{t('Blocking the payout')}</th><th className="px-4 py-3">{t('Payout')}</th></tr>
                  </thead>
                  <tbody>
                    {data.raises.map((r) => (
                      <tr key={r.projectId} className="border-t hairline">
                        <td className="px-4 py-3 font-semibold" data-label={t('Raise')}>{r.title}</td>
                        <td className="tnum px-4 py-3" data-label={t('Signed')}>{r.signed} / {r.total}</td>
                        <td className="px-4 py-3" data-label={t('Founder signed')}>{r.issuerSigned ? <span className="text-[#53c556]">{t('Yes')}</span> : <span className="text-[#f2b84b]">{t('Not yet')}</span>}</td>
                        <td className="px-4 py-3 text-[hsl(var(--lux-muted))]" data-label={t('Blocking')}>{[r.blockers.signature ? t('Founder signature') : '', ...r.blockers.documents.map((d) => t(d))].filter(Boolean).join(', ') || t('Nothing')}</td>
                        <td className="px-4 py-3" data-label={t('Payout')}>{r.payoutStatus ? t(r.payoutStatus.replaceAll('_', ' ').toLowerCase()) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><FileText size={18} /> {t('Document requests')}</h2>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Filter')}>
                {FILTERS.map((f) => (
                  <button key={f.value} type="button" className="chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>{t(f.label)}</button>
                ))}
              </div>
            </div>
            {data.requests.length === 0 ? (
              <p className="panel p-5 text-sm text-[hsl(var(--lux-muted))]">{t('Nothing here.')}</p>
            ) : (
              <div className="space-y-3">
                {data.requests.map((r) => {
                  const s = REQUEST_STATUSES[r.status];
                  return (
                    <div key={r.id} className="panel p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold">{t(r.title)}{!r.required && <span className="ml-2 text-xs font-normal text-[hsl(var(--lux-muted))]">{t('(optional)')}</span>}</p>
                          <p className="text-sm text-[hsl(var(--lux-muted))]">{r.userName} · {r.userEmail}{r.project ? ` · ${r.project}` : ''}</p>
                          {r.responseNote && <p className="mt-2 text-sm">{t('Note from user:')} {r.responseNote}</p>}
                          {r.reviewNote && <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{t('Review note:')} {r.reviewNote}</p>}
                          {r.files.length > 0 && (
                            <p className="mt-2 flex flex-wrap gap-3 text-sm">
                              {r.files.map((f, i) => <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="font-semibold text-[#d9c99f] underline">{t('Open file {n}', { n: i + 1 })}</a>)}
                            </p>
                          )}
                        </div>
                        <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', TONE[s.tone])}>{t(s.label)}</span>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {r.status === 'SUBMITTED' && (
                          <>
                            <button type="button" onClick={() => review(r.id, 'ACCEPT')} className="btn-gold !h-9 !px-4 !text-sm"><Check size={14} /> {t('Accept')}</button>
                            <button type="button" onClick={() => review(r.id, 'REJECT')} className="btn-ghost !h-9 !px-4 !text-sm"><X size={14} /> {t('Send back')}</button>
                          </>
                        )}
                        {r.status !== 'ACCEPTED' && r.status !== 'CANCELLED' && (
                          <button type="button" onClick={() => cancel(r.id)} className="btn-ghost !h-9 !px-4 !text-sm">{t('Cancel request')}</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function NewRequest({ onDone }: { onDone: () => void }) {
  const { toast } = useToast();
  const t = useT();
  const [email, setEmail] = useState('');
  const [kind, setKind] = useState('SOURCE_OF_FUNDS');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [dueInDays, setDue] = useState(14);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      await apiRequest('/admin/documents', { method: 'POST', body: { email, kind, title: title || undefined, message: message || undefined, dueInDays } });
      toast({ title: t('Request sent'), description: t('The user was notified by email and in the app.') });
      onDone();
    } catch (e) {
      toast({ title: t('Not sent'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }

  const field = 'mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2 text-sm';
  return (
    <section className="panel grid gap-4 p-6 sm:grid-cols-2">
      <label className="text-sm">{t("User's email")}<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" className={field} /></label>
      <label className="text-sm">{t('Document')}
        <select value={kind} onChange={(e) => setKind(e.target.value)} className={field} style={{ backgroundColor: 'hsl(var(--lux-ink-2))', colorScheme: 'dark' }}>
          {DOC_KINDS.map((d) => <option key={d.value} value={d.value}>{t(d.label)}</option>)}
        </select>
      </label>
      <label className="text-sm">{t('Title (optional)')}<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={t(DOC_KINDS.find((d) => d.value === kind)?.label ?? '')} className={field} /></label>
      <label className="text-sm">{t('Days to upload')}<input value={dueInDays} onChange={(e) => setDue(Math.max(1, Math.min(90, Number(e.target.value) || 14)))} type="number" min={1} max={90} className={field} /></label>
      <label className="text-sm sm:col-span-2">{t('Message to the user (optional)')}<textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={3} placeholder={t(DOC_KINDS.find((d) => d.value === kind)?.hint ?? '')} className={field} /></label>
      <div className="sm:col-span-2"><button type="button" disabled={busy || !email} onClick={send} className="btn-gold disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} {t('Send request')}</button></div>
    </section>
  );
}
