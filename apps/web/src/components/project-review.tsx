'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bot, Eye, EyeOff, ExternalLink, Loader2, PenLine, RefreshCw, RotateCcw, Search, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import type { ProjectRisk } from '@3jn/shared/types';
import { localeOf } from '@3jn/shared/i18n';
import { offerSummary } from '@3jn/shared/deal-terms';
import { apiRequest } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';
import { cn, formatCurrency } from '@/lib/utils';
import { ReadinessBadge, ReadinessPanel } from '@/components/readiness';
import { RiskBadge, RiskPanel } from '@/components/risk';

type Run = { status: string; error: string | null; at: string };
type Review = Run & {
  recommendation: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT' | null;
  readinessScore: number | null;
  summary: string;
  strengths: string[];
  issues: { field: string; severity: string; problem: string; fix: string }[];
};
type Item = {
  id: string;
  readiness?: import('@3jn/shared/readiness').Readiness | null;
  slug: string;
  title: string;
  category: string;
  location: string;
  status: string;
  type: 'Equity' | 'Royalty';
  fundingTarget: number;
  currency: string;
  equityOffered: number;
  profitShareOffered: number;
  royaltyRepaymentCap?: number;
  royaltyTermMonths?: number;
  shortSummary: string;
  useOfFunds: string;
  ownerName: string;
  ownerKycStatus: string;
  submittedAt?: string | null;
  updatedAt?: string;
  reviewNotes?: string | null;
  outcome?: string | null;
  hidden?: boolean;
  withdrawn?: boolean;
  withdrawnAt?: string | null;
  raisedAmount?: number;
  investorCount?: number;
  risk?: ProjectRisk;
  aiReadinessScore?: number;
  riskRun: Run | null;
  aiReview: Review | null;
};

/** No server request runs longer than 300 seconds, so a run still "running" after this was cut off. */
const STUCK_MS = 330_000;
/** Finished runs (the agent produced its result). */
const FINISHED = ['COMPLETED', 'APPLIED', 'AWAITING_APPROVAL', 'DISMISSED'];
const isStuck = (r: Run | null) => !!r && r.status === 'RUNNING' && Date.now() - new Date(r.at).getTime() > STUCK_MS;

/** What the risk check is doing when there is no assessment yet, and a button to run it now. */
function RiskState({ item, onDone }: { item: Item; onDone: () => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [starting, setStarting] = useState(false);
  const run = item.riskRun;
  const failed = run && (run.status === 'FAILED' || run.status === 'SKIPPED' || isStuck(run));
  const inProgress = !!run && run.status === 'RUNNING' && !isStuck(run);

  // While the analyst works (in the background, a few minutes), check back every 15 seconds.
  useEffect(() => {
    if (!inProgress) return;
    const timer = setInterval(onDone, 15_000);
    return () => clearInterval(timer);
  }, [inProgress, onDone]);

  async function runNow() {
    setStarting(true);
    try {
      await apiRequest('/admin/agents/risk-assessor/run', { method: 'POST', body: { subjectId: item.id, background: true } });
      toast({ title: t('Risk check started'), description: t('It takes a few minutes; this page updates by itself.') });
      setTimeout(onDone, 2_000);
    } catch (e) {
      toast({ title: t('The risk check did not start'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setStarting(false);
    }
  }
  const running = starting || inProgress;

  return (
    <div className="panel space-y-3 p-5">
      {(!item.risk || inProgress) && (
        <p className="flex items-start gap-2 text-sm">
          {failed ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#f2b84b]" /> : <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin" />}
          <span>
            {!run
              ? t('The AI risk analyst has not assessed this project yet.')
              : inProgress
                ? t('The AI risk analyst is assessing this project. This usually takes a few minutes.')
              : failed && isStuck(run)
                ? t('The last risk check took longer than the server allows. Its research was kept, so running it again is quicker.')
              : failed
                ? t('The AI risk check did not finish{reason}.', { reason: run.error ? `: ${t(run.error)}` : '' })
                : t('The AI risk analyst is assessing this project. This usually takes a few minutes.')}
          </span>
        </p>
      )}
      <button type="button" onClick={runNow} disabled={running} className="btn-ghost !h-9 !px-4 !text-sm disabled:opacity-50">
        {running ? <Loader2 size={14} className="animate-spin" /> : <Bot size={14} />}
        {running ? t('Assessing… this can take a few minutes') : item.risk ? t('Assess the risk again') : t('Run the risk check now')}
      </button>
    </div>
  );
}

/** Starts the AI listing review in the background (it has its own time limit) and checks back until it is done. */
function RunReviewButton({ projectId, running, onDone }: { projectId: string; running: boolean; onDone: () => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(onDone, 15_000);
    return () => clearInterval(timer);
  }, [running, onDone]);
  async function start() {
    setStarting(true);
    try {
      await apiRequest('/admin/agents/listing-review/run', { method: 'POST', body: { subjectId: projectId, background: true } });
      toast({ title: t('Listing review started'), description: t('It takes a few minutes; this page updates by itself.') });
      setTimeout(onDone, 2_000);
    } catch (e) {
      toast({ title: t('The listing review did not start'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setStarting(false);
    }
  }
  const busy = starting || running;
  return (
    <button type="button" onClick={start} disabled={busy} className="btn-ghost !h-9 !px-4 !text-sm disabled:opacity-50">
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Bot size={14} />} {busy ? t('Reviewing… this can take a few minutes') : t('Run the listing review now')}
    </button>
  );
}

function AiReviewCard({ review, projectId, onDone }: { review: Review | null; projectId: string; onDone: () => void }) {
  const { t } = useI18n();
  const running = !!review && review.status === 'RUNNING' && !isStuck(review);
  if (!review) {
    return (
      <div className="panel space-y-3 p-5 text-sm">
        <p className="text-[hsl(var(--lux-muted))]">{t('The AI listing review has not run yet.')}</p>
        <RunReviewButton projectId={projectId} running={false} onDone={onDone} />
      </div>
    );
  }
  if (!FINISHED.includes(review.status) || !review.recommendation) {
    return (
      <div className="panel space-y-3 p-5 text-sm">
        <p className="flex items-start gap-2">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#f2b84b]" />
          {running ? t('The AI listing review is running.') : t('The AI listing review did not finish{reason}.', { reason: review.error ? `: ${t(review.error)}` : '' })}
        </p>
        <RunReviewButton projectId={projectId} running={running} onDone={onDone} />
      </div>
    );
  }
  const rec = review.recommendation;
  return (
    <div className="panel space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-bold"><Bot size={16} /> {t('AI listing review')}</p>
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', rec === 'APPROVE' ? 'bg-[#0aac23]/20 text-[#53c556]' : rec === 'REJECT' ? 'bg-[#eb6263]/20 text-[#ff8a8a]' : 'bg-[#d28e05]/20 text-[#f2b84b]')}>
          {rec === 'APPROVE' ? t('AI: approve') : rec === 'REJECT' ? t('AI: reject') : t('AI: changes needed')}
          {review.readinessScore !== null && ` · ${t('readiness {n}/100', { n: review.readinessScore })}`}
        </span>
      </div>
      {review.summary && <p className="text-sm leading-relaxed">{review.summary}</p>}
      {review.issues.length > 0 && (
        <ul className="space-y-2">
          {review.issues.map((i, n) => (
            <li key={n} className="rounded-xl bg-white/[0.04] p-3 text-sm">
              <span className={cn('me-2 rounded px-1.5 py-0.5 text-[0.65rem] font-extrabold uppercase', i.severity === 'high' ? 'bg-[#eb6263]/20 text-[#ff8a8a]' : i.severity === 'medium' ? 'bg-[#d28e05]/20 text-[#f2b84b]' : 'bg-white/10')}>{t(i.severity)}</span>
              <strong>{i.field}:</strong> {i.problem}
              {i.fix && <span className="mt-1 block text-xs text-[hsl(var(--lux-muted))]">{t('Fix:')} {i.fix}</span>}
            </li>
          ))}
        </ul>
      )}
      {review.strengths.length > 0 && <p className="text-xs text-[hsl(var(--lux-muted))]"><strong>{t('Strengths:')}</strong> {review.strengths.join(' · ')}</p>}
    </div>
  );
}

/**
 * An admin deletes any founder's raise. Without investor money it is removed for good; once investors have paid, it
 * is withdrawn and every investor refunded. The founder is told, with the reason. A funded raise cannot be deleted.
 */
function AdminDelete({ item, onRemoved, onChanged }: { item: Item; onRemoved: () => void; onChanged: (hidden: boolean) => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (item.status === 'FUNDED' || item.outcome === 'SUCCESS') return <HideControl item={item} onChanged={onChanged} />;
  const paid = (item.investorCount ?? 0) > 0 || (item.raisedAmount ?? 0) > 0;
  async function remove() {
    setBusy(true);
    try {
      const r = await apiRequest<{ result: 'deleted' | 'withdrawn' }>(`/projects/${item.id}`, { method: 'DELETE', body: { reason: reason.trim() || undefined } });
      toast({ title: r.result === 'withdrawn' ? t('Raise withdrawn. Investors are being refunded and have been told by email.') : t('Raise deleted'), description: t('The founder has been told.') });
      onRemoved();
    } catch (e) {
      toast({ title: t('Not deleted'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
      setBusy(false);
    }
  }
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="inline-flex items-center gap-1.5 text-sm text-[hsl(var(--lux-muted))] hover:text-[#ff8a8a]">
        <Trash2 size={14} /> {t('Delete raise')}
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label={t('Delete raise')} className="space-y-3 rounded-2xl border border-[#ff8a8a]/40 bg-[#ff8a8a]/[0.06] p-4 text-sm">
      <p className="font-bold">{paid ? t('Withdraw and delete “{title}”?', { title: item.title }) : t('Delete “{title}”?', { title: item.title })}</p>
      <p className="text-[hsl(var(--lux-muted))]">
        {paid
          ? t('Investors have already paid. The raise closes now and leaves the site, and every investor gets their investment and the 2% fee back. Records are kept. The founder is told by email. This cannot be undone.')
          : t('The raise and everything in it are deleted for good. The founder is told by email. This cannot be undone.')}
      </p>
      <label className="block">
        <span className="text-[hsl(var(--lux-muted))]">{t('Reason for the founder (optional)')}</span>
        <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2 text-sm" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={remove} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#c0392b] px-4 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} {paid ? t('Withdraw and refund investors') : t('Delete for good')}
        </button>
        <button type="button" onClick={() => setAsking(false)} disabled={busy} className="btn-ghost !h-10 !px-4 !text-sm">{t('Cancel')}</button>
      </div>
    </div>
  );
}

/**
 * A funded raise cannot be deleted (investors hold agreements), but an admin can hide it from the public site and show
 * it again. The founder, its investors and staff can still open it; the founder is told.
 */
function HideControl({ item, onChanged }: { item: Item; onChanged: (hidden: boolean) => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function set(hidden: boolean) {
    setBusy(true);
    try {
      await apiRequest(`/admin/projects/${item.id}/visibility`, { method: 'POST', body: { hidden, reason: reason.trim() || undefined } });
      toast({ title: hidden ? t('Raise hidden from the site') : t('Raise shown on the site again'), description: t('The founder has been told.') });
      setAsking(false);
      setReason('');
      onChanged(hidden);
    } catch (e) {
      toast({ title: t('Not saved'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }
  if (item.hidden) {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-[hsl(var(--lux-muted))]">{t('Hidden from the public site. The founder, its investors and staff can still open it.')}</span>
        <button type="button" disabled={busy} onClick={() => set(false)} className="btn-ghost !h-9 !px-4 !text-sm disabled:opacity-50">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />} {t('Show on the site again')}
        </button>
      </div>
    );
  }
  if (!asking) {
    return (
      <div className="space-y-2 text-sm">
        <p className="text-xs text-[hsl(var(--lux-muted))]">{t('This raise reached its goal, so it cannot be deleted. You can hide it from the site instead.')}</p>
        <button type="button" onClick={() => setAsking(true)} className="inline-flex items-center gap-1.5 text-[hsl(var(--lux-muted))] hover:text-white">
          <EyeOff size={14} /> {t('Hide from the site')}
        </button>
      </div>
    );
  }
  return (
    <div role="alertdialog" aria-label={t('Hide from the site')} className="space-y-3 rounded-2xl border hairline bg-white/[0.03] p-4 text-sm">
      <p className="font-bold">{t('Hide “{title}” from the site?', { title: item.title })}</p>
      <p className="text-[hsl(var(--lux-muted))]">{t('It leaves the marketplace, search results and the sitemap. Agreements, payouts and royalties carry on, and the founder, its investors and staff can still open it. You can show it again at any time. The founder is told by email.')}</p>
      <label className="block">
        <span className="text-[hsl(var(--lux-muted))]">{t('Reason for the founder (optional)')}</span>
        <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2 text-sm" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => set(true)} disabled={busy} className="btn-gold !h-10 !px-4 !text-sm disabled:opacity-50">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <EyeOff size={14} />} {t('Hide from the site')}
        </button>
        <button type="button" onClick={() => setAsking(false)} disabled={busy} className="btn-ghost !h-10 !px-4 !text-sm">{t('Cancel')}</button>
      </div>
    </div>
  );
}

/**
 * An admin restores a withdrawn raise. Investors were refunded, so it goes back to the founder as a draft with nothing
 * raised; the founder submits it again and it is reviewed like any raise. The founder is told.
 */
function RestoreControl({ item, onRestored }: { item: Item; onRestored: () => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  async function restore() {
    setBusy(true);
    try {
      await apiRequest(`/admin/projects/${item.id}/restore`, { method: 'POST' });
      toast({ title: t('Raise restored as a draft'), description: t('The founder has been told.') });
      onRestored();
    } catch (e) {
      toast({ title: t('Not restored'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
      setBusy(false);
    }
  }
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="btn-ghost !h-9 !px-4 !text-sm">
        <RotateCcw size={14} /> {t('Restore raise')}
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label={t('Restore raise')} className="space-y-3 rounded-2xl border hairline bg-white/[0.03] p-4 text-sm">
      <p className="font-bold">{t('Restore “{title}”?', { title: item.title })}</p>
      <p className="text-[hsl(var(--lux-muted))]">{t('Its investors were refunded, so it goes back to the founder as a draft with nothing raised. The founder can change it and submit it for review again; it does not go live until it is approved. The founder is told by email.')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={restore} disabled={busy} className="btn-gold !h-10 !px-4 !text-sm disabled:opacity-50">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} {t('Restore as a draft')}
        </button>
        <button type="button" onClick={() => setAsking(false)} disabled={busy} className="btn-ghost !h-10 !px-4 !text-sm">{t('Cancel')}</button>
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  PENDING_REVIEW: 'Waiting for review',
  LIVE: 'Live',
  FUNDED: 'Funded',
  CLOSED: 'Closed',
  REJECTED: 'Rejected',
  REVISION_REQUESTED: 'Changes requested',
};

/** Admin review of submitted projects: the AI risk assessment and listing review, and the decision. */
export function ProjectReview() {
  const { t, lang } = useI18n();
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const [view, setView] = useState<'waiting' | 'decided' | 'all' | 'withdrawn'>('waiting');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString(localeOf(lang), { dateStyle: 'medium', timeStyle: 'short' }) : '—');

  const load = useCallback((quiet = false) => {
    if (!quiet) setItems(null);
    apiRequest<{ projects: Item[] }>(`/admin/projects/submitted?view=${view}${(view === 'all' || view === 'withdrawn') && search ? `&q=${encodeURIComponent(search)}` : ''}`)
      .then((r) => setItems(r.projects))
      .catch((e) => {
        if (quiet) return; // A failed background refresh keeps what is on screen.
        setItems([]);
        toast({ title: t('Could not load'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
      });
  }, [view, search, t, toast]);
  useEffect(() => load(), [load]);
  /** Refresh without the loading spinner (used while a risk check runs). */
  const refresh = useCallback(() => load(true), [load]);

  /** A draft note for the founder from what the AI found: the key risks, how to reduce them, and its questions. */
  function aiNote(p: Item) {
    const lines: string[] = [];
    // Every issue the AI listing review found, most serious first, each with its fix.
    const rank = { high: 0, medium: 1, low: 2 } as Record<string, number>;
    const issues = [...(p.aiReview?.issues ?? [])].sort((a, b) => (rank[a.severity] ?? 1) - (rank[b.severity] ?? 1));
    for (const i of issues.slice(0, 15)) lines.push(`• ${i.field}: ${i.problem}${i.fix ? ` ${t('Fix:')} ${i.fix}` : ''}`);
    for (const r of (p.risk?.keyRisks ?? []).filter((r) => r.severity === 'high').slice(0, 4)) lines.push(`• ${r.title}${r.mitigation ? `: ${r.mitigation}` : ''}`);
    const qs = (p.risk?.questionsForFounder ?? []).slice(0, 5);
    if (qs.length) lines.push('', t('Please also answer in your listing:'), ...qs.map((q) => `• ${q}`));
    return lines.length ? [t('Thank you for your raise. Before it can go live, please fix the following:'), '', ...lines].join('\n') : '';
  }

  async function decide(p: Item, decision: 'LIVE' | 'REJECTED' | 'REVISION_REQUESTED') {
    const note = (notes[p.id] ?? '').trim();
    if (decision !== 'LIVE' && !note) {
      // Start from the AI's findings instead of a blank box; the reviewer checks it and clicks again.
      const draft = aiNote(p);
      if (draft) {
        setNotes((n) => ({ ...n, [p.id]: draft }));
        toast({ title: t('Note drafted from the AI findings'), description: t('Check it, change anything you want, then click again to send it to the founder.') });
      } else {
        toast({ title: t('Write a note for the founder'), description: t('They will see it and can change their raise.'), variant: 'destructive' });
      }
      return;
    }
    setBusy(p.id);
    try {
      await apiRequest(`/admin/projects/${p.id}/decision`, { method: 'POST', body: { decision, notes: note || undefined } });
      toast({ title: decision === 'LIVE' ? t('The raise is live') : decision === 'REJECTED' ? t('Raise rejected') : t('Changes requested from the founder') });
      setOpen(null);
      load();
    } catch (e) {
      toast({ title: t('Not saved'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label={t('Show')}>
          <button type="button" className="chip" aria-pressed={view === 'waiting'} onClick={() => setView('waiting')}>{t('Waiting for a decision')}</button>
          <button type="button" className="chip" aria-pressed={view === 'decided'} onClick={() => setView('decided')}>{t('Decided')}</button>
          <button type="button" className="chip" aria-pressed={view === 'all'} onClick={() => setView('all')}>{t('All raises')}</button>
          {isAdmin && <button type="button" className="chip" aria-pressed={view === 'withdrawn'} onClick={() => setView('withdrawn')}>{t('Withdrawn')}</button>}
        </div>
        <button type="button" onClick={() => load()} className="btn-ghost !h-9 !px-4 !text-sm"><RefreshCw size={14} /> {t('Refresh')}</button>
      </div>
      <p className="text-sm text-[hsl(var(--lux-muted))]">
        {view === 'waiting'
          ? t('Every submitted raise gets an AI risk assessment and an AI listing review. The AI publishes a raise on its own only when it is ready and the founder is verified; anything else waits here for you.')
          : view === 'decided'
            ? t('The latest decided raises, with their risk assessment.')
            : view === 'all'
              ? t('Every raise on the platform, drafts included, most recently changed first. Open one to delete it.')
              : t('Raises withdrawn by their founder or by an admin, most recent first. Their investors were refunded. Open one to restore it as a draft.')}
      </p>
      {(view === 'all' || view === 'withdrawn') && (
        <form onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); }} className="flex max-w-md gap-2" role="search">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search by raise or founder')} aria-label={t('Search by raise or founder')} className="h-10 flex-1 rounded-xl border hairline bg-transparent px-3 text-sm" />
          <button type="submit" className="btn-ghost !h-10 !px-4 !text-sm"><Search size={14} /> {t('Search')}</button>
        </form>
      )}

      {!items ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : items.length === 0 ? (
        <p className="panel p-8 text-center text-sm text-[hsl(var(--lux-muted))]">{view === 'waiting' ? t('No projects waiting for a human decision. The AI reviewers have handled everything.') : view === 'all' ? t('No raises found.') : view === 'withdrawn' ? t('No withdrawn raises.') : t('No decisions yet.')}</p>
      ) : (
        <div className="space-y-3">
          {items.map((p) => {
            const isOpen = open === p.id;
            const waiting = p.status === 'PENDING_REVIEW' || p.status === 'SUBMITTED';
            // A person can overrule an earlier "changes requested" or "rejected" decision (often the AI reviewer's).
            const overrulable = !p.withdrawn && (p.status === 'REVISION_REQUESTED' || p.status === 'REJECTED');
            return (
              <div key={p.id} className="panel overflow-hidden">
                <button type="button" onClick={() => setOpen(isOpen ? null : p.id)} className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-start hover:bg-white/[0.03]" aria-expanded={isOpen}>
                  <span className="min-w-0">
                    <span className="block font-semibold">{p.title}</span>
                    <span className="block text-xs text-[hsl(var(--lux-muted))]">
                      {p.ownerName} · {t(p.category)} · {p.location} · {formatCurrency(p.fundingTarget, p.currency)} · {waiting ? t('submitted {date}', { date: fmt(p.submittedAt) }) : t(STATUS_LABEL[p.status] ?? p.status)}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {p.withdrawn && <span className="rounded-full bg-[#ff8a8a]/15 px-2.5 py-1 text-xs font-bold text-[#ff8a8a]">{t('Withdrawn')}</span>}
                    {p.hidden && <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold"><EyeOff size={12} /> {t('Hidden')}</span>}
                    <RiskBadge risk={p.risk} />
                    <ReadinessBadge score={p.aiReadinessScore} />
                    {p.aiReview?.recommendation && (
                      <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold">
                        {p.aiReview.recommendation === 'APPROVE' ? t('AI: approve') : p.aiReview.recommendation === 'REJECT' ? t('AI: reject') : t('AI: changes needed')}
                      </span>
                    )}
                  </span>
                </button>

                {isOpen && (
                  <div className="space-y-5 border-t hairline p-4">
                    <dl className="grid gap-2 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Offer')}</dt><dd>{offerSummary({ ...p, type: p.type })}</dd></div>
                      <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Founder identity')}</dt><dd>{p.ownerKycStatus === 'APPROVED' ? t('Verified') : t('Not verified')}</dd></div>
                      <div className="sm:col-span-2"><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Summary')}</dt><dd>{p.shortSummary}</dd></div>
                      {p.useOfFunds && <div className="sm:col-span-2"><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('How the money will be used')}</dt><dd className="whitespace-pre-line">{p.useOfFunds}</dd></div>}
                    </dl>
                    <Link href={`/projects/${p.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-semibold text-[#d9c99f] hover:underline">
                      {t('Open the full raise page')} <ExternalLink size={13} />
                    </Link>

                    {p.risk && <RiskPanel risk={p.risk} />}
                    <RiskState item={p} onDone={refresh} />
                    <AiReviewCard review={p.aiReview} projectId={p.id} onDone={refresh} />
                    {p.readiness && <ReadinessPanel score={p.aiReadinessScore} readiness={p.readiness} />}

                    {waiting || overrulable ? (
                      <div className="space-y-3">
                        {overrulable && (
                          <div className="rounded-xl bg-white/[0.04] p-3 text-sm">
                            {p.reviewNotes ? (
                              <details>
                                <summary className="cursor-pointer font-semibold">
                                  {p.status === 'REVISION_REQUESTED' ? t('Sent to the founder to fix (see what they received)') : t('Sent to the founder (see what they received)')}
                                </summary>
                                <p className="mt-2 whitespace-pre-line">{p.reviewNotes}</p>
                              </details>
                            ) : (
                              <p className="text-[hsl(var(--lux-muted))]">{t('No note was sent to the founder with this decision.')}</p>
                            )}
                            <p className="mt-2 font-semibold">{t('Overrule this decision')}</p>
                            <p className="text-xs text-[hsl(var(--lux-muted))]">{t('You can still approve this raise, or change the decision. The founder is told straight away.')}</p>
                          </div>
                        )}
                        <label className="block text-sm">
                          <span className="text-[hsl(var(--lux-muted))]">{t('Note to the founder (required to request changes or reject; optional when approving)')}</span>
                          <textarea
                            rows={notes[p.id] ? 8 : 3}
                            value={notes[p.id] ?? ''}
                            onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))}
                            className="mt-1 w-full rounded-xl border hairline bg-transparent px-3 py-2 text-sm"
                          />
                        </label>
                        {!notes[p.id] && aiNote(p) && (
                          <button type="button" className="text-xs underline" onClick={() => setNotes((n) => ({ ...n, [p.id]: aiNote(p) }))}>{t("Use the AI's findings")}</button>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={busy === p.id} onClick={() => decide(p, 'LIVE')} className="btn-gold !h-10 disabled:opacity-50"><ShieldCheck size={15} /> {t('Approve and publish')}</button>
                          <button type="button" disabled={busy === p.id} onClick={() => decide(p, 'REVISION_REQUESTED')} className="btn-ghost !h-10 disabled:opacity-50">
                            <PenLine size={15} /> {p.status === 'REVISION_REQUESTED' ? t('Send an updated list of changes') : t('Request changes')}
                          </button>
                          {p.status !== 'REJECTED' && (
                            <button type="button" disabled={busy === p.id} onClick={() => decide(p, 'REJECTED')} className="btn-ghost !h-10 disabled:opacity-50"><XCircle size={15} /> {t('Reject')}</button>
                          )}
                        </div>
                      </div>
                    ) : (
                      p.reviewNotes && <p className="rounded-xl bg-white/[0.04] p-3 text-sm"><strong>{t('Decision note')}:</strong> {p.reviewNotes}</p>
                    )}
                    {isAdmin && p.withdrawn && (
                      <div className="space-y-2 border-t hairline pt-4">
                        <p className="text-xs text-[hsl(var(--lux-muted))]">{t('Withdrawn {date}', { date: fmt(p.withdrawnAt) })}</p>
                        <RestoreControl item={p} onRestored={() => { setOpen(null); setItems((xs) => xs?.filter((x) => x.id !== p.id) ?? null); }} />
                      </div>
                    )}
                    {isAdmin && !p.withdrawn && (
                      <div className="border-t hairline pt-4">
                        <AdminDelete
                          item={p}
                          onRemoved={() => { setOpen(null); setItems((xs) => xs?.filter((x) => x.id !== p.id) ?? null); }}
                          onChanged={(hidden) => setItems((xs) => xs?.map((x) => (x.id === p.id ? { ...x, hidden } : x)) ?? null)}
                        />
                      </div>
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
