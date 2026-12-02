'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bot, CheckCircle2, CircleDashed, ExternalLink, FileText, Loader2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { localeOf } from '@3jn/shared/i18n';
import { apiRequest } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type Check = { check: string; result: 'pass' | 'fail' | 'unclear'; detail: string };
type Ai = {
  status: string;
  recommendation: 'APPROVE' | 'REJECT' | 'ESCALATE' | null;
  confidence: number | null;
  summary: string | null;
  checks: Check[];
  riskFlags: string[];
  messageToApplicant: string | null;
  error: string | null;
  at: string;
};
type App = {
  kycId: string;
  userName?: string;
  userEmail?: string;
  userRole: string;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  country: string | null;
  address: string | null;
  documentType: string | null;
  documentFrontUrl: string;
  documentBackUrl: string;
  selfieUrl: string;
  proofOfAddressUrl: string;
  adminNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  decidedBy: string | null;
  ai: Ai | null;
  bankLinks?: { id: string; institutionName: string | null; accountMask: string | null; ownership: string }[];
};

/**
 * One uploaded document. Private files are loaded by the browser with the staff member's
 * session (a plain <img>, not the Next.js image optimiser, which fetches without it).
 * PDFs and anything that is not an image open in a new tab.
 */
function Doc({ label, url }: { label: string; url: string }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  if (!url) return null;
  return (
    <figure className="overflow-hidden rounded-xl border hairline bg-black/30">
      {failed ? (
        <a href={url} target="_blank" rel="noreferrer" className="flex aspect-video flex-col items-center justify-center gap-2 text-sm text-[hsl(var(--lux-muted))] hover:text-white">
          <FileText size={28} />
          {t('Open file (PDF or other)')}
        </a>
      ) : (
        <a href={url} target="_blank" rel="noreferrer" title={t('Open full size')}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={label} onError={() => setFailed(true)} className="aspect-video w-full object-contain" />
        </a>
      )}
      <figcaption className="flex items-center justify-between gap-2 border-t hairline px-3 py-2 text-xs font-semibold">
        {label}
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[hsl(var(--lux-muted))] hover:text-white"><ExternalLink size={12} /> {t('Open')}</a>
      </figcaption>
    </figure>
  );
}

function AiVerdict({ ai, kycId, onDone }: { ai: Ai | null; kycId?: string; onDone?: () => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [running, setRunning] = useState(false);
  // Staff can (re)run the AI review on demand, e.g. when it never ran or failed.
  const rerun = kycId && onDone && (
    <button
      type="button"
      disabled={running}
      onClick={async () => {
        setRunning(true);
        try {
          const r = await apiRequest<{ run: { status: string; error?: string | null } | null }>(`/admin/agents/kyc-compliance/run`, { method: 'POST', body: { subjectId: kycId } });
          if (r.run?.status === 'FAILED' || r.run?.status === 'SKIPPED') toast({ title: t('The AI review failed'), description: r.run.error ?? undefined, variant: 'destructive' });
          onDone();
        } catch (e) {
          toast({ title: t('The AI review failed'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
        } finally {
          setRunning(false);
        }
      }}
      className="btn-ghost !h-9 !px-4 !text-sm disabled:opacity-50"
    >
      {running ? <Loader2 size={14} className="animate-spin" /> : <Bot size={14} />} {running ? t('The AI agent is reviewing this application now.') : ai ? t('Run the AI review again') : t('Run AI review now')}
    </button>
  );
  if (!ai) {
    return (
      <div className="space-y-2">
        <p className="flex items-center gap-2 rounded-xl border hairline p-3 text-sm text-[hsl(var(--lux-muted))]">
          <CircleDashed size={16} /> {t('The AI agent has not reviewed this application yet. It runs within a minute of submission, or at the next daily run.')}
        </p>
        {rerun}
      </div>
    );
  }
  if (ai.status === 'FAILED' || ai.status === 'SKIPPED' || ai.status === 'RUNNING') {
    return (
      <div className="space-y-2">
        <p className="flex items-center gap-2 rounded-xl border hairline p-3 text-sm text-[hsl(var(--lux-muted))]">
          {ai.status === 'RUNNING' ? <Loader2 size={16} className="animate-spin" /> : <AlertTriangle size={16} className="text-[#f2b84b]" />}
          {ai.status === 'RUNNING' ? t('The AI agent is reviewing this application now.') : t('The AI review could not run ({error}). Please decide yourself.', { error: ai.error ?? t('no AI key or the provider failed') })}
        </p>
        {ai.status !== 'RUNNING' && rerun}
      </div>
    );
  }
  const rec = ai.recommendation;
  const tone = rec === 'APPROVE' ? 'text-[#53c556] border-[#0aac23]/40' : rec === 'REJECT' ? 'text-[#ff8a8a] border-[#eb6263]/40' : 'text-[#f2b84b] border-[#d28e05]/40';
  const label = rec === 'APPROVE' ? t('AI recommends: approve') : rec === 'REJECT' ? t('AI recommends: ask for new documents') : t('AI needs a person to decide');
  return (
    <div className={cn('space-y-3 rounded-xl border p-4', tone)}>
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        <Bot size={16} /> {label}
        {ai.confidence != null && <span className="text-xs font-normal text-[hsl(var(--lux-muted))]">{t('confidence {pct}%', { pct: Math.round(ai.confidence * 100) })}</span>}
      </p>
      {ai.summary && <p className="text-sm text-[hsl(var(--lux-text)/0.9)]">{ai.summary}</p>}
      {ai.checks.length > 0 && (
        <ul className="space-y-1 text-sm">
          {ai.checks.map((c, i) => (
            <li key={i} className="flex gap-2">
              {c.result === 'pass' ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#53c556]" /> : c.result === 'fail' ? <XCircle size={15} className="mt-0.5 shrink-0 text-[#ff8a8a]" /> : <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#f2b84b]" />}
              <span><strong className="text-white/90">{c.check}:</strong> <span className="text-[hsl(var(--lux-muted))]">{c.detail}</span></span>
            </li>
          ))}
        </ul>
      )}
      {ai.riskFlags.length > 0 && <p className="text-sm"><strong>{t('Risk flags')}:</strong> {ai.riskFlags.join(' · ')}</p>}
      {ai.messageToApplicant && <p className="text-sm"><strong>{t('Suggested message to the applicant')}:</strong> {ai.messageToApplicant}</p>}
      {rerun}
    </div>
  );
}

/** Identity verification desk: what each applicant uploaded, what the AI concluded, and the decision. */
export function KycReview() {
  const { t, lang } = useI18n();
  const { toast } = useToast();
  const [view, setView] = useState<'waiting' | 'decided'>('waiting');
  const [apps, setApps] = useState<App[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const fmt = (d: string) => new Date(d).toLocaleString(localeOf(lang), { dateStyle: 'medium', timeStyle: 'short' });

  const load = useCallback(() => {
    setApps(null);
    apiRequest<{ applications: App[] }>(`/admin/kyc/pending?view=${view}`)
      .then((r) => setApps(r.applications))
      .catch((e) => {
        setApps([]);
        toast({ title: t('Could not load'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
      });
  }, [view, t, toast]);
  useEffect(() => load(), [load]);

  async function decide(a: App, status: 'APPROVED' | 'REJECTED') {
    const note = (notes[a.kycId] ?? '').trim();
    if (status === 'REJECTED' && !note) {
      toast({ title: t('Write what the applicant must fix'), description: t('They will see this message and can upload again.'), variant: 'destructive' });
      return;
    }
    setBusy(a.kycId);
    try {
      await apiRequest(`/admin/kyc/applications/${a.kycId}/review`, { method: 'PATCH', body: { status, adminNotes: note || undefined } });
      toast({ title: status === 'APPROVED' ? t('Identity approved') : t('Sent back to the applicant') });
      setOpen(null);
      load();
    } catch (e) {
      toast({ title: t('Not saved'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  }

  const badge = (a: App) => {
    if (a.status === 'APPROVED') return <span className="rounded-full bg-[#0aac23]/20 px-2.5 py-1 text-xs font-bold text-[#53c556]">{t('Approved')}</span>;
    if (a.status === 'REJECTED') return <span className="rounded-full bg-[#eb6263]/20 px-2.5 py-1 text-xs font-bold text-[#ff8a8a]">{t('Sent back')}</span>;
    const r = a.ai?.recommendation;
    if (!a.ai || a.ai.status === 'RUNNING') return <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-white/70">{t('AI review pending')}</span>;
    if (a.ai.status === 'FAILED' || a.ai.status === 'SKIPPED') return <span className="rounded-full bg-[#d28e05]/20 px-2.5 py-1 text-xs font-bold text-[#f2b84b]">{t('AI could not review')}</span>;
    return (
      <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', r === 'APPROVE' ? 'bg-[#0aac23]/20 text-[#53c556]' : r === 'REJECT' ? 'bg-[#eb6263]/20 text-[#ff8a8a]' : 'bg-[#d28e05]/20 text-[#f2b84b]')}>
        {r === 'APPROVE' ? t('AI: approve') : r === 'REJECT' ? t('AI: new documents needed') : t('AI: needs a person')}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label={t('Show')}>
          <button type="button" className="chip" aria-pressed={view === 'waiting'} onClick={() => setView('waiting')}>{t('Waiting for a decision')}</button>
          <button type="button" className="chip" aria-pressed={view === 'decided'} onClick={() => setView('decided')}>{t('Decided')}</button>
        </div>
        <button type="button" onClick={load} className="btn-ghost !h-9 !px-4 !text-sm"><RefreshCw size={14} /> {t('Refresh')}</button>
      </div>
      <p className="text-sm text-[hsl(var(--lux-muted))]">
        {view === 'waiting'
          ? t('The AI agent reviews every application. It approves on its own only when every check passes with high confidence; anything else waits here for you. Sending an application back asks the person to fix what you describe and upload again.')
          : t('The latest decisions, with who made them: the AI agent or a staff member.')}
      </p>

      {!apps ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : apps.length === 0 ? (
        <p className="panel p-8 text-center text-sm text-[hsl(var(--lux-muted))]">{view === 'waiting' ? t('Nothing is waiting: every application has been decided.') : t('No decisions yet.')}</p>
      ) : (
        <div className="space-y-3">
          {apps.map((a) => {
            const isOpen = open === a.kycId;
            return (
              <div key={a.kycId} className="panel overflow-hidden">
                <button type="button" onClick={() => setOpen(isOpen ? null : a.kycId)} className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-start hover:bg-white/[0.03]" aria-expanded={isOpen}>
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.firstName} {a.lastName}</span>
                    <span className="block text-xs text-[hsl(var(--lux-muted))]">
                      {a.userEmail} · {a.userRole === 'PROJECT_OWNER' ? t('Founder') : t('Investor')} · {view === 'decided' && a.reviewedAt ? t('decided {date} by {who}', { date: fmt(a.reviewedAt), who: a.decidedBy === 'AI agent' ? t('the AI agent') : a.decidedBy ?? '' }) : t('submitted {date}', { date: fmt(a.createdAt) })}
                    </span>
                  </span>
                  {badge(a)}
                </button>

                {isOpen && (
                  <div className="space-y-5 border-t hairline p-4">
                    <dl className="grid gap-2 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Name on the application')}</dt><dd>{a.firstName} {a.lastName}{a.userName && a.userName !== `${a.firstName} ${a.lastName}` ? ` (${t('account name: {name}', { name: a.userName })})` : ''}</dd></div>
                      <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Date of birth')}</dt><dd>{a.dateOfBirth ?? '—'}</dd></div>
                      <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Country')}</dt><dd>{a.country ?? '—'}</dd></div>
                      <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Document type')}</dt><dd>{a.documentType ?? '—'}</dd></div>
                      {a.address && <div className="sm:col-span-2"><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Address')}</dt><dd>{a.address}</dd></div>}
                    </dl>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Doc label={t('ID front')} url={a.documentFrontUrl} />
                      <Doc label={t('ID back')} url={a.documentBackUrl} />
                      <Doc label={t('Selfie')} url={a.selfieUrl} />
                      <Doc label={t('Proof of address')} url={a.proofOfAddressUrl} />
                    </div>

                    <AiVerdict ai={a.ai} kycId={a.status === 'SUBMITTED' ? a.kycId : undefined} onDone={load} />

                    {a.bankLinks && a.bankLinks.length > 0 && (
                      <p className="text-sm">
                        <strong>{t('Linked bank (Plaid)')}:</strong>{' '}
                        {a.bankLinks.map((b) => `${b.institutionName ?? t('Bank')} ···${b.accountMask ?? '----'} (${b.ownership === 'VERIFIED' ? t('account holder name matches') : b.ownership === 'MISMATCH' ? t('account holder name does NOT match') : t('bank did not share the holder name')})`).join(' · ')}
                      </p>
                    )}

                    {a.status === 'SUBMITTED' ? (
                      <div className="space-y-3">
                        <label className="block text-sm">
                          <span className="text-[hsl(var(--lux-muted))]">{t('Message to the applicant (required to send back; optional when approving)')}</span>
                          <textarea
                            rows={3}
                            value={notes[a.kycId] ?? ''}
                            onChange={(e) => setNotes((n) => ({ ...n, [a.kycId]: e.target.value }))}
                            placeholder={a.ai?.messageToApplicant || t('For example: the photo of your ID is blurred, please upload a sharper one.')}
                            className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2 text-sm"
                          />
                        </label>
                        {a.ai?.messageToApplicant && !notes[a.kycId] && (
                          <button type="button" className="text-xs underline" onClick={() => setNotes((n) => ({ ...n, [a.kycId]: a.ai!.messageToApplicant! }))}>{t("Use the AI's suggested message")}</button>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={busy === a.kycId} onClick={() => decide(a, 'APPROVED')} className="btn-gold !h-10 disabled:opacity-50"><ShieldCheck size={15} /> {t('Approve identity')}</button>
                          <button type="button" disabled={busy === a.kycId} onClick={() => decide(a, 'REJECTED')} className="btn-ghost !h-10 disabled:opacity-50"><XCircle size={15} /> {t('Send back for new documents')}</button>
                        </div>
                      </div>
                    ) : (
                      a.adminNotes && <p className="rounded-xl bg-white/[0.04] p-3 text-sm"><strong>{t('Decision note')}:</strong> {a.adminNotes}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
