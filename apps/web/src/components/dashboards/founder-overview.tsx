'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Circle, Download, ExternalLink, Landmark, Loader2, PlusCircle, Rocket, ShieldAlert, Sparkles } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { AreaLine, DEAL_COLORS, ProgressRing, StatTile, formatMoney } from '@/components/charts';
import { RiskBadge, RiskPanel } from '@/components/risk';
import { dealTypeLabel } from '@3jn/shared/project-options';
import type { Project } from '@3jn/shared/types';
import { cn } from '@/lib/utils';
import { useI18n, useT } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Raise = Project & {
  outcome: string | null;
  reviewNotes: string | null;
  series: { day: string; cumulative: number }[];
  expectedPayout: { gross: number; successFee: number; net: number };
  payout: { status: string; netAmount: number; successFee: number; paidAt: string | null } | null;
  aiReview: { readinessScore: number | null; summary: string; issues: { field: string; severity: string; problem: string; fix: string }[] } | null;
};
type Data = { projects: Raise[]; payoutAccount: string; identity: string; documentsToUpload: number; agreementsToSign: number };

const STATUS: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-white/10 text-white/70' },
  PENDING_REVIEW: { label: 'In review', cls: 'bg-[#d28e05]/20 text-[#f2b84b]' },
  SUBMITTED: { label: 'In review', cls: 'bg-[#d28e05]/20 text-[#f2b84b]' },
  REVISION_REQUESTED: { label: 'Changes requested', cls: 'bg-[#e76624]/20 text-[#f18a59]' },
  LIVE: { label: 'Live', cls: 'bg-[#338ced]/20 text-[#d9c99f]' },
  FUNDED: { label: 'Funded', cls: 'bg-[#0aac23]/20 text-[#53c556]' },
  CLOSED: { label: 'Closed', cls: 'bg-white/10 text-white/70' },
  REJECTED: { label: 'Not approved', cls: 'bg-[#eb6263]/20 text-[#ff8a8a]' },
};

function Step({ done, label, href, cta }: { done: boolean; label: string; href: string; cta: string }) {
  const t = useT();
  return (
    <li className="flex items-center gap-3">
      {done ? <CheckCircle2 size={18} className="text-[#0aac23]" /> : <Circle size={18} className="text-[hsl(var(--lux-faint))]" />}
      <span className={cn('flex-1 text-sm', done && 'text-[hsl(var(--lux-muted))] line-through')}>{t(label)}</span>
      {!done && <Link href={href} className="text-sm font-semibold text-[#d9c99f] hover:underline">{t(cta)}</Link>}
    </li>
  );
}

/**
 * After a successful raise: continue on Niche Finder (nichefinderhq.com), which turns the funded plan into action.
 * The founder chooses to carry the raise over; we open Niche Finder with a one-time link it can read the raise from.
 */
function NextStepsNicheFinder({ r }: { r: Raise }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setError(null);
    // Opened straight away so the browser does not block it; pointed at the link once it is ready.
    const win = window.open('about:blank', '_blank');
    try {
      const { url } = await apiRequest<{ url: string }>('/partners/nichefinder/handoff', { method: 'POST', body: { projectId: r.id } });
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch (e) {
      win?.close();
      setError(e instanceof Error ? t(e.message) : t('Please try again.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 rounded-2xl border border-[#d9c99f]/30 bg-[#d9c99f]/[0.06] p-5">
      <p className="flex items-center gap-2 font-bold"><Rocket size={16} className="text-[#d9c99f]" /> {t('Next: turn your raise into results')}</p>
      <p className="mt-2 text-sm text-[hsl(var(--lux-text)/0.85)]">
        {t('Niche Finder helps you put the funded plan into action: who to win first, what to charge, where the margin is and how to reach your first 100 customers, with every figure grounded in your country\'s data.')}
      </p>
      <p className="mt-2 text-xs text-[hsl(var(--lux-muted))]">{t('Carrying your raise over shares your business details, plan, forecasts, terms, results and risk assessment, with your name and email, with Niche Finder.')}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={go} disabled={busy} className="btn-gold !h-10 !px-4 !text-sm disabled:opacity-50">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <ExternalLink size={14} />} {t('Continue on Niche Finder')}
        </button>
        <a href={`/api/v1/partners/nichefinder/pack?projectId=${r.id}`} className="btn-ghost !h-10 !px-4 !text-sm"><Download size={14} /> {t('Download your raise pack')}</a>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[#ff8a8a]">{error}</p>}
    </div>
  );
}

function RaiseCard({ r }: { r: Raise }) {
  const { t, lang } = useI18n();
  const loc = localeOf(lang);
  const money = (v: number, c = false) => formatMoney(v, r.currency, c);
  const pct = r.fundingTarget ? (r.raisedAmount / r.fundingTarget) * 100 : 0;
  const color = DEAL_COLORS[r.type] ?? 'var(--viz-7)';
  const s = STATUS[r.status] ?? STATUS.DRAFT;
  const days = r.endDate ? Math.max(0, Math.ceil((new Date(r.endDate).getTime() - Date.now()) / 86400_000)) : null;
  const [showRisk, setShowRisk] = useState(false);
  return (
    <div className="panel overflow-hidden">
      <div className="h-1" style={{ background: color }} />
      <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${s.cls}`}>{t(s.label)}</span>
              <span className="text-xs text-[hsl(var(--lux-muted))]">{t(dealTypeLabel(r.type))} · {r.investmentStage ? t(r.investmentStage) : t('Stage not set')}</span>
              <RiskBadge risk={r.risk} />
            </div>
            <h3 className="font-display mt-3 text-2xl">{r.title}</h3>
          </div>
          {['LIVE', 'FUNDED', 'CLOSED'].includes(r.status) && <Link href={`/projects/${r.slug}`} className="btn-ghost !h-9 !px-4 !text-sm">{t('View public page')}</Link>}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-5">
            <ProgressRing pct={pct} color={color} size={104} stroke={9}>
              <span className="tnum text-xl font-extrabold">{Math.round(pct)}%</span>
            </ProgressRing>
            <dl className="tnum space-y-1.5 text-sm">
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Raised')}</dt><dd className="text-xl font-extrabold">{money(r.raisedAmount)}</dd></div>
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Target')}</dt><dd className="font-semibold">{money(r.fundingTarget)}</dd></div>
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Investors · days left')}</dt><dd className="font-semibold">{r.investorCount} · {r.status === 'LIVE' && days !== null ? days : '—'}</dd></div>
            </dl>
          </div>
          <div className="min-w-0">
            {r.series.length < 2 ? (
              <div className="flex h-[150px] items-center justify-center rounded-2xl border border-dashed hairline px-6 text-center text-sm text-[hsl(var(--lux-muted))]">
                {r.status === 'LIVE' ? t('Your funding chart fills in as investments arrive.') : t('Your funding chart appears once the raise is live.')}
              </div>
            ) : (
            <AreaLine
              points={r.series.map((p) => ({ x: p.day, y: p.cumulative }))}
              color={color}
              height={150}
              target={r.fundingTarget}
              targetLabel={t('Target')}
              format={(v) => money(v)}
              labelFor={(d) => new Date(d).toLocaleDateString(loc, { day: 'numeric', month: 'short' })}
            />
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-white/[0.03] p-4 text-sm">
            <p className="flex items-center gap-2 font-bold"><Landmark size={15} /> {r.payout ? t('Your payout') : t('If the raise succeeds')}</p>
            <dl className="tnum mt-2 space-y-1">
              <div className="flex justify-between"><dt className="text-[hsl(var(--lux-muted))]">{t('Raised from investors')}</dt><dd>{money(r.expectedPayout.gross)}</dd></div>
              <div className="flex justify-between"><dt className="text-[hsl(var(--lux-muted))]">{t('Success fee (5%)')}</dt><dd>−{money(r.payout?.successFee ?? r.expectedPayout.successFee)}</dd></div>
              <div className="flex justify-between border-t hairline pt-1 font-bold"><dt>{t('You receive')}</dt><dd>{money(r.payout?.netAmount ?? r.expectedPayout.net)}</dd></div>
            </dl>
            {r.payout && <p className="mt-2 text-xs text-[hsl(var(--lux-muted))]">{t('Status')}: {r.payout.status === 'PAID' ? `${t('paid')} ${r.payout.paidAt ? new Date(r.payout.paidAt).toLocaleDateString(loc) : ''}` : r.payout.status === 'WAITING_FOR_ACCOUNT' ? t('waiting for your payout account') : r.payout.status === 'WAITING_FOR_SIGNATURE' ? t('waiting for your signature on the issuer agreement') : r.payout.status === 'WAITING_FOR_DOCUMENTS' ? t('waiting for your company documents to be accepted') : t(r.payout.status.toLowerCase())}</p>}
          </div>
          <div className="rounded-2xl bg-white/[0.03] p-4 text-sm">
            <p className="flex items-center gap-2 font-bold"><Sparkles size={15} /> {t('AI review')}{r.aiReview?.readinessScore != null ? ` · ${t('readiness')} ${r.aiReview.readinessScore}/100` : ''}</p>
            {r.reviewNotes ? <p className="mt-2 text-[hsl(var(--lux-text)/0.85)]">{r.reviewNotes}</p> : r.aiReview?.summary ? <p className="mt-2 text-[hsl(var(--lux-text)/0.85)]">{r.aiReview.summary}</p> : <p className="mt-2 text-[hsl(var(--lux-muted))]">{r.status === 'DRAFT' ? t('Submit your project to get an AI review and risk assessment.') : t('Approved. No changes were requested.')}</p>}
            {r.aiReview?.issues?.slice(0, 3).map((i, k) => <p key={k} className="mt-1.5 text-xs text-[hsl(var(--lux-muted))]">• <strong className="text-white/80">{i.field}:</strong> {i.fix}</p>)}
          </div>
        </div>

        {/* The AI risk assessment investors see on the raise page, in full. */}
        {r.risk ? (
          <div className="mt-4">
            <button type="button" onClick={() => setShowRisk((v) => !v)} aria-expanded={showRisk} className="inline-flex items-center gap-2 text-sm font-semibold text-[#d9c99f] hover:underline">
              <ShieldAlert size={15} /> {showRisk ? t('Hide the risk assessment') : t('See the full risk assessment')} {showRisk ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showRisk && (
              <div className="mt-3 space-y-2">
                <RiskPanel risk={r.risk} />
                <p className="text-xs text-[hsl(var(--lux-muted))]">{t('Investors see this assessment on your raise page. Answering the key risks in your pitch and risk note can lower it the next time the raise is assessed.')}</p>
              </div>
            )}
          </div>
        ) : r.status !== 'DRAFT' ? (
          <p className="mt-4 flex items-center gap-2 text-sm text-[hsl(var(--lux-muted))]"><ShieldAlert size={15} /> {t('The AI risk assessment of your raise is being prepared. It appears here when ready.')}</p>
        ) : null}
        {(r.status === 'FUNDED' || r.outcome === 'SUCCESS') && <NextStepsNicheFinder r={r} />}
      </div>
    </div>
  );
}

export function FounderOverview() {
  const { t, lang } = useI18n();
  const loc = localeOf(lang);
  const { user } = useAuth();
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiRequest<Data>('/dashboard/founder').then(setD).catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="text-[#ff8a8a]">{error}</p>;
  if (!d) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;

  const cur = d.projects[0]?.currency ?? 'USD';
  const live = d.projects.filter((p) => p.status === 'LIVE');
  const raised = d.projects.reduce((s, p) => s + p.raisedAmount, 0);
  const investors = d.projects.reduce((s, p) => s + p.investorCount, 0);
  const hasSubmitted = d.projects.some((p) => p.status !== 'DRAFT');

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t('Your raises')}</p>
          <h1 className="font-display mt-2 text-4xl sm:text-5xl">{t('Hello, {name}.', { name: user?.name.split(' ')[0] ?? '' })}</h1>
        </div>
        <Link href="/dashboard/create-project" className="btn-gold self-start"><PlusCircle size={16} /> {t('Start a raise')}</Link>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label={t('Raised so far')} value={formatMoney(raised, cur)} note={t('Across all your raises')} accent="var(--viz-1)" />
        <StatTile label={t('Investors')} value={investors.toLocaleString(loc)} accent="var(--viz-3)" />
        <StatTile label={t('Live raises')} value={live.length} accent="var(--viz-2)" />
        <StatTile label={t('AI credits')} value={(user?.wallet?.totalAcuBalance ?? 0).toLocaleString(loc)} note={<Link href="/dashboard/wallet" className="text-[#d9c99f] hover:underline">{t('Top up')}</Link>} accent="var(--viz-7)" />
      </div>

      <Link href="/dashboard/copilot" className="panel group flex flex-col gap-4 overflow-hidden p-6 transition-colors hover:border-[#d9c99f]/60 sm:flex-row sm:items-center">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(110deg,#e8dcbc,#d9c99f_50%,#3fae6c)] text-[#0a0f1e]"><Rocket size={22} /></span>
        <span className="flex-1">
          <span className="block text-lg font-bold">{t('Let AI build your raise')}</span>
          <span className="mt-0.5 block text-sm text-[hsl(var(--lux-muted))]">{t('The Launch Copilot finds the opportunity, writes the plan, terms, projections and pitch, and gets it published. You review and submit.')}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#d9c99f]">{t('Open Launch Copilot')} <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" /></span>
      </Link>

      <div className="panel p-6">
        <h2 className="text-lg font-bold">{t('Getting ready to raise')}</h2>
        <ul className="mt-4 space-y-3">
          <Step done={d.identity === 'APPROVED'} label="Verify your identity" href="/kyc" cta="Verify" />
          <Step done={hasSubmitted} label="Submit your project for review" href="/dashboard/create-project" cta="Start" />
          <Step done={hasSubmitted && d.documentsToUpload === 0} label="Upload your company documents" href="/dashboard/documents" cta="Upload" />
          <Step done={d.payoutAccount === 'COMPLETED'} label="Connect your bank account for payouts" href="/dashboard/account?tab=payouts" cta="Connect" />
          {d.agreementsToSign > 0 && <Step done={false} label="Sign your issuer agreement" href="/dashboard/documents" cta="Sign" />}
        </ul>
      </div>

      {d.projects.length === 0 ? (
        <div className="panel p-10 text-center">
          <p className="font-display text-3xl">{t('Your first raise starts here.')}</p>
          <p className="mx-auto mt-2 max-w-md text-[hsl(var(--lux-muted))]">{t('Tell investors about your business, set your terms, and our AI reviewers will check it before it goes live, usually within minutes.')}</p>
          <Link href="/dashboard/create-project" className="btn-gold mt-6">{t('Start a raise')} <ArrowRight size={16} /></Link>
        </div>
      ) : (
        d.projects.map((r) => <RaiseCard key={r.id} r={r} />)
      )}
    </div>
  );
}
