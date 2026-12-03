'use client';

import { MarketsPicker } from '@/components/markets-picker';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Bot, Check, CheckCircle2, Coins, ImagePlus, Loader2, PauseCircle, RefreshCw, Search, Sparkles, TriangleAlert, Upload, User, Video, X, Eye } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { countries } from '@/lib/countries';
import { formatMoney } from '@3jn/shared/format';
import { dealTypeLabel } from '@3jn/shared/project-options';
import { projectCategories } from '@/lib/data';
import { frequencyLabel } from '@3jn/shared/deal-terms';
import { cn } from '@/lib/utils';
import { useI18n, useT } from '@/lib/i18n';
import type { ProjectRisk } from '@3jn/shared/types';
import { ReadinessBadge } from '@/components/readiness';
import { RiskBadge, RiskPanel } from '@/components/risk';
import { ProjectVideo } from '@/components/project/video';
import { SourceList } from '@/components/sources';
import { localeOf } from '@3jn/shared/i18n';

type Stage = { key: string; label: string; does: string; credits: number };
type Pricing = { stages: Stage[]; total: number };
type Src = { title: string; url: string }[];
type Niche = { sources?: Src; name: string; oneLiner: string; sector: string; customers: string; demand: number; competition: number; fundability: number; startupCostLow: number; startupCostHigh: number; revenueModel: string; whyHere: string; risks: string[]; firstSteps: string[] };
type Terms = { sources?: Src; type: string; reasoning: string; alternative: string; fundingRequest: number; fundingTarget: number; equityOffered: number; revenueSharePct: number; repaymentCap: number; termMonths: number; frequency: string; minimumInvestment: number; maximumInvestment: number; campaignDays: number; successThresholdPct: number };
type Plan = { sources?: Src; title: string; shortSummary: string; category: string; investmentStage: string; readiness: { competitiveness: number; prospect: number; score: number; gaps: { area: string; fix: string }[]; plan: string[] } };
type Projections = { sources?: Src; years: { year: number; revenue: number; expenses: number; profit: number }[]; breakEven: string; useOfFundsNormalised: { item: string; pct: number }[]; assumptions: string[] };
type Pitch = { sources?: Src; headline: string; shortPitch: string; faq: { q: string; a: string }[]; riskNote: string };
type Session = {
  id: string; status: string; stage: string; intake: { mode: string; country: string; sector: string; notes: string; amountNeeded: number };
  niches: Niche[] | null; chosenNiche: Partial<Niche> | null; plan: Plan | null; terms: Terms | null; projections: Projections | null; pitch: Pitch | null;
  steps: { stage: string; status: string; credits: number }[]; creditsSpent: number; creditsNeeded: number; error: string | null;
  project: { id: string; slug: string; status: string; title: string; type: string; imageUrl: string | null; videoUrl: string | null; hasOwnImage: boolean; location?: string; founderCountry?: string; tradingMarkets?: string[] } | null; pricing: Pricing;
  risk: (Omit<ProjectRisk, 'assessedAt' | 'isSample'> & { assessedAt?: string }) | null;
  funding: Funding | null;
};
type Funding = {
  currency: string; amountNeeded: number; successFee: number; totalTarget: number; minimumToSucceed: number; youReceiveIfFullyFunded: number; youReceiveAtMinimum: number;
  minimumInvestment: number; maximumPerInvestor: number; investorFeePct: number; campaignDays: number; equityOffered: number; founderKeeps: number;
  revenueSharePct: number; repaymentCap: number; termMonths: number; frequency: string;
};

const AI_DOES = ['Finds and ranks business ideas for your area', 'Writes your business plan', 'Scores your readiness and lists fixes', 'Chooses the deal and terms within the rules', 'Builds 3-year projections and use of funds', 'Writes the pitch, investor Q&A and risk statement', 'Assembles your complete raise', 'Assesses its risk before you submit', 'Reviews and publishes your raise'];
const YOU_DO = ['Answer a few questions (2 minutes)', 'Pick an idea, or describe your business', 'Add a picture (and a video if you have one)', 'Review everything, tick the declarations, submit'];

/* -------------------------------------------------------------------------- */

function Intake({ pricing, onStarted }: { pricing: { idea: Pricing; existing: Pricing } | null; onStarted: (s: Session) => void }) {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [mode, setMode] = useState<'idea' | 'existing'>('idea');
  const [f, setF] = useState({ country: user?.country ?? '', city: '', sector: '', notes: '', amountNeeded: '25000', preferredDeal: 'AI_DECIDES' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const p = pricing?.[mode];
  const balance = user?.wallet?.totalAcuBalance ?? 0;
  const skip = mode === 'existing';
  const youHave = t('You have {n} credits.').split('{n}');

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onStarted(await apiRequest<Session>('/copilot/sessions', { method: 'POST', body: { ...f, mode, amountNeeded: Number(f.amountNeeded), founderName: user?.name } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start.');
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <form onSubmit={start} className="panel space-y-5 p-5 sm:p-7">
        <div>
          <p className="font-bold">{t('1. Where, and in which sector?')}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-semibold">{t('Country')}
              <select required value={f.country} onChange={set('country')} className="field mt-1.5 w-full">
                <option value="">{t('Choose…')}</option>
                {countries.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold">{t('Sector')}
              <select required value={f.sector} onChange={set('sector')} className="field mt-1.5 w-full">
                <option value="">{t('Choose…')}</option>
                {projectCategories.map((c) => <option key={c} value={c}>{t(c)}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold">{t('Town or city')} <span className="font-normal text-[hsl(var(--lux-faint))]">{t('(optional)')}</span>
              <input value={f.city} onChange={set('city')} className="field mt-1.5 w-full" placeholder={t('e.g. Kisumu')} />
            </label>
          </div>
        </div>

        <div>
          <p className="font-bold">{t('2. Do you already know what you want to build?')}</p>
          <div role="radiogroup" aria-label={t('Starting point')} className="mt-3 grid gap-3 sm:grid-cols-2">
            {([['idea', 'No, find me the best niche', 'The AI researches your country and sector and ranks five opportunities.'], ['existing', 'Yes, skip the niche finder', 'Describe it below and the AI starts at the business plan.']] as const).map(([v, title, d]) => (
              <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={cn('rounded-2xl border p-4 text-left transition-colors', mode === v ? 'border-[#d9c99f] bg-[#d9c99f]/10' : 'hairline hover:border-white/30')}>
                <span className="font-bold">{t(title)}</span>
                <span className="mt-1 block text-sm text-[hsl(var(--lux-muted))]">{t(d)}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="block text-sm font-semibold">
          {skip ? t('What do you want to build?') : t('Anything that should shape the result?')} <span className="font-normal text-[hsl(var(--lux-faint))]">{skip ? t('(required)') : t('(optional)')}</span>
          <textarea
            required={skip}
            minLength={skip ? 20 : undefined}
            maxLength={300}
            rows={3}
            value={f.notes}
            onChange={set('notes')}
            className="field mt-1.5 w-full !h-auto py-2"
            placeholder={skip ? t('e.g. A solar cold room at Dunga beach renting crates to fish traders, run by me and my brother.') : t('e.g. I have two acres near Lake Victoria and five years in fish trading. I want something I can start within six months.')}
          />
          <span className={cn('mt-1 block text-right text-xs tnum', f.notes.length > 280 ? 'text-[#f2b84b]' : 'text-[hsl(var(--lux-faint))]')}>{f.notes.length}/300</span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">{t('Roughly how much do you need? ($)')}
            <input required type="number" min={500} max={10000000} step={500} value={f.amountNeeded} onChange={set('amountNeeded')} className="field tnum mt-1.5 w-full" />
          </label>
          <label className="block text-sm font-semibold">{t('Type of deal')}
            <select value={f.preferredDeal} onChange={set('preferredDeal')} className="field mt-1.5 w-full">
              <option value="AI_DECIDES">{t('Let the AI recommend')}</option>
              <option value="Equity">{t('Equity share')}</option>
              <option value="Royalty">{t('Royalty / revenue share')}</option>
            </select>
          </label>
        </div>

        <p className="flex gap-2 rounded-xl bg-white/[0.04] p-3 text-sm text-[hsl(var(--lux-muted))]">
          <Search size={16} className="mt-0.5 shrink-0 text-[#d9c99f]" />
          {t('Every step researches live sources first (local prices, competitors by name, regulations, demand) and thinks it through in depth. Nothing generic: each result shows the sources it used.')}
        </p>
        {error && <p role="alert" className="text-sm text-[#ff8a8a]">{t(error)}</p>}
        <button type="submit" disabled={busy} className="btn-gold w-full justify-center sm:w-auto">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <>{skip ? t('Build my raise') : t('Find my niche')} <ArrowRight size={16} /></>}
        </button>
      </form>

      <aside className="space-y-4">
        <div className="panel p-5">
          <p className="flex items-center gap-2 font-bold"><Coins size={16} /> {t('Cost in AI credits')}</p>
          <ul className="tnum mt-3 space-y-1.5 text-sm">
            {p?.stages.filter((st) => st.credits > 0).map((st) => <li key={st.key} className="flex justify-between gap-3"><span className="text-[hsl(var(--lux-muted))]">{t(st.label)}</span><span>{st.credits}</span></li>)}
            <li className="flex justify-between gap-3 border-t hairline pt-1.5 font-extrabold"><span>{t('Total')}</span><span>{p?.total ?? '…'}</span></li>
          </ul>
          {skip && <p className="mt-2 text-xs text-[hsl(var(--lux-faint))]">{t('Skipping the niche finder saves {n} credits.', { n: pricing ? pricing.idea.total - pricing.existing.total : 25 })}</p>}
          <p className="mt-3 text-sm">{youHave[0]}<strong className="tnum">{balance.toLocaleString(localeOf(lang))}</strong>{youHave[1]}</p>
          {p && balance < p.total && <p className="mt-1 text-xs text-[hsl(var(--lux-muted))]">{t('You can start now; the copilot pauses when it needs more.')} <Link href="/dashboard/wallet" className="text-[#d9c99f] underline">{t('Top up')}</Link> {t('($10 = 1,000 credits).')}</p>}
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{t('Each step is charged only if it succeeds. The risk assessment and publishing are free.')}</p>
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Timeline({ s }: { s: Session }) {
  const done = new Set(s.steps.filter((x) => x.status === 'DONE').map((x) => x.stage));
  const stages = s.pricing.stages;
  const t = useT();
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
      {stages.map((st) => {
        const isDone = done.has(st.key) && !(s.status === 'RUNNING' && s.stage === st.key);
        const isNow = s.stage === st.key && s.status === 'RUNNING';
        const paused = s.stage === st.key && (s.status === 'NEEDS_CREDITS' || s.status === 'FAILED');
        return (
          <li key={st.key} className={cn('rounded-2xl border p-3 text-sm', isNow ? 'border-[#d9c99f] bg-[#d9c99f]/10' : paused ? 'border-[#f2b84b]/60' : 'hairline')}>
            <p className="flex items-center gap-2 font-semibold">
              {isDone ? <CheckCircle2 size={15} className="shrink-0 text-[#53c556]" /> : isNow ? <Loader2 size={15} className="shrink-0 animate-spin text-[#d9c99f]" /> : paused ? <PauseCircle size={15} className="shrink-0 text-[#f2b84b]" /> : <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30" />}
              {t(st.label)}
            </p>
            <p className="mt-1 text-xs text-[hsl(var(--lux-faint))]">{st.credits ? t('{n} credits', { n: st.credits }) : t('Free')}</p>
          </li>
        );
      })}
    </ol>
  );
}

function Meter({ v, max, color }: { v: number; max: number; color: string }) {
  return <div className="h-1.5 rounded-full bg-[var(--viz-grid)]"><div className="h-1.5 rounded-full" style={{ width: `${Math.max(4, (v / max) * 100)}%`, background: color }} /></div>;
}

function ChooseNiche({ s, onChange }: { s: Session; onChange: (s: Session) => void }) {
  const t = useT();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function choose(i: number) {
    setBusy(i);
    try {
      onChange(await apiRequest<Session>(`/copilot/sessions/${s.id}/choose`, { method: 'POST', body: { index: i } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not continue.');
      setBusy(null);
    }
  }
  return (
    <section>
      <h2 className="font-display text-2xl sm:text-3xl">{t('Pick the idea to build')}</h2>
      <p className="mt-1 text-[hsl(var(--lux-muted))]">{t('Ranked best first. The copilot writes the plan, terms, projections and pitch for the one you choose.')}</p>
      {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{t(error)}</p>}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {(s.niches ?? []).map((n, i) => (
          <article key={n.name} className="panel flex flex-col p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">#{i + 1} · {n.sector}</p>
            <h3 className="font-display mt-1 text-xl">{n.name}</h3>
            <p className="mt-1 text-sm text-[hsl(var(--lux-text)/0.85)]">{n.oneLiner}</p>
            <dl className="tnum mt-4 grid grid-cols-3 gap-3 text-xs">
              <div><dt className="text-[hsl(var(--lux-faint))]">{t('Demand')}</dt><dd className="mb-1 font-bold">{n.demand}/10</dd><Meter v={n.demand} max={10} color="#0aac23" /></div>
              <div><dt className="text-[hsl(var(--lux-faint))]">{t('Competition')}</dt><dd className="mb-1 font-bold">{n.competition}/10</dd><Meter v={n.competition} max={10} color="#f18a59" /></div>
              <div><dt className="text-[hsl(var(--lux-faint))]">{t('Fundability')}</dt><dd className="mb-1 font-bold">{n.fundability}/100</dd><Meter v={n.fundability} max={100} color="#d9c99f" /></div>
            </dl>
            <p className="tnum mt-4 text-sm"><span className="text-[hsl(var(--lux-muted))]">{t('Start-up cost:')}</span> {formatMoney(n.startupCostLow)} – {formatMoney(n.startupCostHigh)} · <span className="text-[hsl(var(--lux-muted))]">{t('Earns from:')}</span> {n.revenueModel}</p>
            <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">{n.whyHere}</p>
            {!!n.risks?.length && <p className="mt-2 text-xs text-[hsl(var(--lux-faint))]">{t('Risks: {list}', { list: n.risks.join(' · ') })}</p>}
            <SourceList sources={n.sources} label={t('Evidence')} />
            <button type="button" onClick={() => choose(i)} disabled={busy !== null} className="btn-gold mt-5 justify-center sm:self-start">
              {busy === i ? <Loader2 size={16} className="animate-spin" /> : <>{t('Build my raise from this')} <ArrowRight size={16} /></>}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

/** The idea the founder picked, carried through every step until submission. */
function ChosenIdea({ s, compact = false }: { s: Session; compact?: boolean }) {
  const t = useT();
  const n = s.chosenNiche;
  if (!n) return null;
  const name = n.name ?? t('Your business');
  const line = n.oneLiner ?? (n as { description?: string }).description;
  return (
    <section className={cn('panel flex gap-4 border-[#d9c99f]/40', compact ? 'items-center p-4' : 'p-5 sm:p-6')}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d9c99f]/15 text-[#d9c99f]"><Sparkles size={18} /></span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{s.intake.mode === 'idea' ? t('The idea you chose') : t('Your idea')} · {s.intake.sector} · {s.intake.country}</p>
        <p className="mt-0.5 font-bold">{name}</p>
        {line && <p className={cn('mt-1 text-sm text-[hsl(var(--lux-muted))]', compact && 'line-clamp-1')}>{line}</p>}
        {!compact && n.whyHere && <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{n.whyHere}</p>}
        {!compact && <p className="mt-2 text-xs text-[hsl(var(--lux-faint))]">{t('Every step below was built from this.')}</p>}
      </div>
    </section>
  );
}

async function upload(file: File, purpose: 'project_image' | 'project_video') {
  const form = new FormData();
  form.append('purpose', purpose);
  form.append('file', file);
  return apiRequest<{ id: string; url: string }>('/files', { method: 'POST', body: form });
}

/** Picture (required, shown in the marketplace) and an optional video: a link or an upload. */
function Media({ s, onChange }: { s: Session; onChange: (s: Session) => void }) {
  const t = useT();
  const p = s.project!;
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState(p.videoUrl && !p.videoUrl.startsWith('/api/') ? p.videoUrl : '');
  const [error, setError] = useState<string | null>(null);

  async function save(body: Record<string, unknown>, label: string) {
    setBusy(label);
    setError(null);
    try {
      onChange(await apiRequest<Session>(`/copilot/sessions/${s.id}/media`, { method: 'POST', body }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(null);
    }
  }
  async function pick(file: File | undefined, purpose: 'project_image' | 'project_video') {
    if (!file) return;
    setBusy(purpose);
    setError(null);
    try {
      const f = await upload(file, purpose);
      await save(purpose === 'project_image' ? { imageFileId: f.id } : { videoFileId: f.id }, purpose);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
      setBusy(null);
    }
  }

  return (
    <section className={cn('panel p-5 sm:p-6', !p.hasOwnImage && 'border-[#f2b84b]/60')}>
      <h3 className="font-bold">{t('Picture and video')}</h3>
      <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{t('Your picture is what investors see first in the marketplace. A short video helps them trust you.')}</p>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold">{t('Picture')} <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', p.hasOwnImage ? 'bg-[#0aac23]/20 text-[#53c556]' : 'bg-[#d28e05]/20 text-[#f2b84b]')}>{p.hasOwnImage ? t('Added') : t('Required')}</span></p>
          <div className="relative mt-2 aspect-[16/10] overflow-hidden rounded-2xl border hairline bg-[hsl(var(--lux-ink-3))]">
            {p.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.imageUrl} alt="" className={cn('h-full w-full object-cover', !p.hasOwnImage && 'opacity-40 grayscale')} />
            )}
            {!p.hasOwnImage && <span className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm font-semibold">{t('Placeholder only. Add a real photo of your business, product or team.')}</span>}
          </div>
          <label className="btn-ghost mt-3 !h-10 cursor-pointer">
            {busy === 'project_image' ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />} {p.hasOwnImage ? t('Change picture') : t('Upload picture')}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0], 'project_image')} />
          </label>
          <p className="mt-1.5 text-xs text-[hsl(var(--lux-faint))]">{t('JPG, PNG or WebP, up to 10 MB. Landscape works best.')}</p>
        </div>
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold">{t('Video')} <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold text-[hsl(var(--lux-muted))]">{t('Optional')}</span></p>
          {p.videoUrl ? (
            <div className="mt-2">
              <ProjectVideo url={p.videoUrl} title={p.title} />
              <button type="button" onClick={() => { setLink(''); save({ removeVideo: true }, 'remove'); }} disabled={!!busy} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[hsl(var(--lux-muted))] hover:text-white"><X size={12} /> {t('Remove video')}</button>
            </div>
          ) : (
            <div className="mt-2 space-y-3">
              <form onSubmit={(e) => { e.preventDefault(); save({ videoUrl: link }, 'link'); }} className="flex gap-2">
                <input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t('YouTube or Vimeo link')} className="field min-w-0 flex-1 !h-10" />
                <button type="submit" disabled={!link || !!busy} className="btn-ghost !h-10 shrink-0 disabled:opacity-40">{busy === 'link' ? <Loader2 size={15} className="animate-spin" /> : t('Add')}</button>
              </form>
              <label className="btn-ghost !h-10 cursor-pointer">
                {busy === 'project_video' ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} {t('Or upload a video')}
                <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={(e) => pick(e.target.files?.[0], 'project_video')} />
              </label>
              <p className="flex items-center gap-1.5 text-xs text-[hsl(var(--lux-faint))]"><Video size={12} /> {t('MP4, WebM or MOV, up to 50 MB. One to two minutes is ideal.')}</p>
            </div>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{t(error)}</p>}
    </section>
  );
}

/** Every figure about the money, as the live raise will apply it. */
function FundingSummary({ f, type }: { f: Funding; type: string }) {
  const t = useT();
  const m = (v: number) => formatMoney(v, f.currency);
  const rows: [string, string, string?][] = [
    ['You need', m(f.amountNeeded)],
    ['Platform success fee (5%), only if the raise succeeds', `+ ${m(f.successFee)}`],
    ['Total to raise from investors', m(f.totalTarget), 'total'],
    ['Goes ahead if it reaches at least', m(f.minimumToSucceed)],
    ['You receive if fully funded', m(f.youReceiveIfFullyFunded)],
    ['You receive at the minimum', m(f.youReceiveAtMinimum)],
    ['Investors can put in', t('{min} to {max} each, plus a 2% fee they pay', { min: m(f.minimumInvestment), max: m(f.maximumPerInvestor) })],
    ['Campaign length', t('{n} days', { n: f.campaignDays })],
    type === 'Equity'
      ? ['Ownership', t('Investors get {pct}% · you keep {keep}%', { pct: f.equityOffered, keep: f.founderKeeps })]
      : ['Revenue share', t('{pct}% of revenue, {freq}, until {cap}× is repaid or {months} months', { pct: f.revenueSharePct, freq: t(frequencyLabel(f.frequency)).toLowerCase(), cap: f.repaymentCap, months: f.termMonths })],
  ];
  return (
    <section className="panel p-5 sm:p-6">
      <h3 className="font-bold">{t('Total funding required')}</h3>
      <p className="tnum font-display mt-2 text-4xl">{m(f.totalTarget)}</p>
      <dl className="tnum mt-4 divide-y divide-white/10 text-sm">
        {rows.map(([k, v, cls]) => (
          <div key={k} className={cn('flex flex-col justify-between gap-0.5 py-2 sm:flex-row sm:gap-4', cls === 'total' && 'font-extrabold')}>
            <dt className={cls === 'total' ? '' : 'text-[hsl(var(--lux-muted))]'}>{t(k)}</dt>
            <dd className="sm:text-right">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{t('If the raise does not reach its minimum, investors are refunded in full and you pay nothing.')}</p>
    </section>
  );
}

function Review({ s, onChange }: { s: Session; onChange: (s: Session) => void }) {
  const { user, refreshUser } = useAuth();
  const t = useT();
  const router = useRouter();
  const plan = s.plan!, terms = s.terms!, proj = s.projections!, pitch = s.pitch!;
  const [edits, setEdits] = useState({ title: plan.title, shortSummary: plan.shortSummary, fundingRequestAmount: String(terms.fundingRequest) });
  // Where the founder lives and where the business sells (the business's own country is set in the intake).
  const [places, setPlaces] = useState({ founderCountry: s.project?.founderCountry ?? '', tradingMarkets: s.project?.tradingMarkets ?? [] });
  const [checks, setChecks] = useState({ founderDeclaration: false, riskDisclosureAccepted: false, termsAccepted: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const maxRev = Math.max(...proj.years.map((y) => Math.max(y.revenue, y.expenses)), 1);
  const stagePrice = (k: string) => s.pricing.stages.find((x) => x.key === k)?.credits ?? 0;
  const redoCost = (k: string) => s.pricing.stages.slice(s.pricing.stages.findIndex((x) => x.key === k)).reduce((n, x) => n + x.credits, 0);

  async function redo(stage: string) {
    setBusy(stage);
    try {
      onChange(await apiRequest<Session>(`/copilot/sessions/${s.id}/redo`, { method: 'POST', body: { stage } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not regenerate.');
    } finally {
      setBusy(null);
    }
  }
  async function submit() {
    setBusy('submit');
    setError(null);
    try {
      await apiRequest(`/copilot/sessions/${s.id}/submit`, { method: 'POST', body: { ...checks, edits: { title: edits.title, shortSummary: edits.shortSummary, fundingRequestAmount: Number(edits.fundingRequestAmount), founderCountry: places.founderCountry || undefined, tradingMarkets: places.tradingMarkets } } });
      await refreshUser();
      onChange(await apiRequest<Session>(`/copilot/sessions/${s.id}`));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit.');
    } finally {
      setBusy(null);
    }
  }
  const Redo = ({ stage }: { stage: string }) => (
    <button type="button" onClick={() => redo(stage)} disabled={!!busy} className="inline-flex items-center gap-1 text-xs font-semibold text-[#d9c99f] hover:underline disabled:opacity-50" title={t('Regenerate this and the steps after it: {n} credits', { n: redoCost(stage) })}>
      {busy === stage ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} {t('Redo')} · {redoCost(stage) ? t('{n} credits', { n: redoCost(stage) }) : t('free')}
    </button>
  );
  const kycOk = user?.kycStatus === 'APPROVED';
  const hasImage = !!s.project?.hasOwnImage;
  const risk = s.risk ? ({ ...s.risk, assessedAt: s.risk.assessedAt ?? new Date().toISOString(), isSample: false } as ProjectRisk) : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-5">
        <ChosenIdea s={s} />
        <Media s={s} onChange={onChange} />
        {s.project && (
          <section className="panel flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div className="min-w-0">
              <h3 className="font-bold">{t('See your raise exactly as investors will')}</h3>
              <p className="mt-1 text-sm text-[hsl(var(--lux-muted))]">{t('Your raise page opens in a new tab, with your picture, video, pitch, terms and risk assessment. Only you can see it until it is approved.')}</p>
            </div>
            <a href={`/projects/${s.project.slug}?preview=1`} target="_blank" rel="noopener" className="btn-gold shrink-0"><Eye size={16} /> {t('Preview your raise page')}</a>
          </section>
        )}
        {s.funding && s.project && <FundingSummary f={s.funding} type={s.project.type} />}
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{t('Risk level investors will see')}</h3><Redo stage="risk" /></div>
          <RiskPanel risk={risk} />
        </section>
        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="eyebrow">{t('Your raise')}</p><Redo stage="plan" /></div>
          <label className="mt-3 block text-xs font-semibold text-[hsl(var(--lux-muted))]">{t('Name')}
            <input value={edits.title} onChange={(e) => setEdits({ ...edits, title: e.target.value })} className="field font-display mt-1 w-full !text-xl" />
          </label>
          <p className="mt-3 text-sm font-semibold text-[#d9c99f]">{pitch.headline}</p>
          <label className="mt-3 block text-xs font-semibold text-[hsl(var(--lux-muted))]">{t('Summary')}
            <textarea rows={2} value={edits.shortSummary} onChange={(e) => setEdits({ ...edits, shortSummary: e.target.value })} className="field mt-1 w-full !h-auto py-2 text-sm" />
          </label>
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{plan.category} · {plan.investmentStage} · {s.intake.country}</p>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{t('Readiness')} · {Math.round(plan.readiness.score)}/100</h3><span className="text-xs text-[hsl(var(--lux-faint))]">{t('{n} credits', { n: stagePrice('plan') })}</span></div>
          <dl className="tnum mt-3 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Competitiveness')}</dt><dd className="mb-1 font-bold">{plan.readiness.competitiveness}/10</dd><Meter v={plan.readiness.competitiveness} max={10} color={plan.readiness.competitiveness >= 8 ? '#0aac23' : plan.readiness.competitiveness >= 5 ? '#fbb315' : '#dc3c3d'} /></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Prospect of success')}</dt><dd className="mb-1 font-bold">{plan.readiness.prospect}/10</dd><Meter v={plan.readiness.prospect} max={10} color={plan.readiness.prospect >= 8 ? '#0aac23' : plan.readiness.prospect >= 5 ? '#fbb315' : '#dc3c3d'} /></div>
          </dl>
          {!!plan.readiness.gaps.length && (
            <ul className="mt-4 space-y-1.5 text-sm">{plan.readiness.gaps.map((g) => <li key={g.area}><strong>{g.area}:</strong> <span className="text-[hsl(var(--lux-muted))]">{g.fix}</span></li>)}</ul>
          )}
          <SourceList sources={plan.sources} label={t('Evidence behind the plan')} />
        </section>

        <section className="panel p-5 sm:p-6">
          <h3 className="font-bold">{t('Where you and your business are')}</h3>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div className="space-y-2 text-sm">
              <p className="text-xs text-[hsl(var(--lux-faint))]">{t('Where the business is based')}</p>
              <p className="font-bold">{s.project?.location || '—'}</p>
              <label className="block">
                <span className="text-xs font-bold">{t('Where you (the founder) are based')}</span>
                <select value={places.founderCountry} onChange={(e) => setPlaces({ ...places, founderCountry: e.target.value })} className="field mt-1 w-full !h-10">
                  <option value="">{t('Select Country')}</option>
                  {countries.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <p className="text-xs text-[hsl(var(--lux-faint))]">{t('It can differ from where the business is based.')}</p>
            </div>
            <MarketsPicker value={places.tradingMarkets} basedIn={s.project?.location} onChange={(next) => setPlaces({ ...places, tradingMarkets: next })} selectClassName="field w-full !h-10" />
          </div>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{t('Deal terms')} · {t(dealTypeLabel(terms.type))}</h3><Redo stage="terms" /></div>
          <dl className="tnum mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('You need ($)')}</dt><dd><input type="number" min={500} step={500} value={edits.fundingRequestAmount} onChange={(e) => setEdits({ ...edits, fundingRequestAmount: e.target.value })} className="field tnum mt-0.5 w-full !h-9" /></dd></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Public target (+5%)')}</dt><dd className="font-bold">{formatMoney(Math.round(Number(edits.fundingRequestAmount) || 0) + Math.round((Number(edits.fundingRequestAmount) || 0) * 0.05))}</dd></div>
            {terms.type === 'Equity' ? (
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Equity offered')}</dt><dd className="font-bold">{t('{pct}% · you keep {keep}%', { pct: terms.equityOffered, keep: 100 - terms.equityOffered })}</dd></div>
            ) : (
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Revenue share')}</dt><dd className="font-bold">{t('{pct}% · up to {cap}× · {months} months, {freq}', { pct: terms.revenueSharePct, cap: terms.repaymentCap, months: terms.termMonths, freq: t(frequencyLabel(terms.frequency)).toLowerCase() })}</dd></div>
            )}
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Minimum investment')}</dt><dd className="font-bold">{formatMoney(terms.minimumInvestment)}</dd></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Goes ahead at')}</dt><dd className="font-bold">{t('{n}% of target', { n: terms.successThresholdPct })}</dd></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Campaign')}</dt><dd className="font-bold">{t('{n} days', { n: terms.campaignDays })}</dd></div>
          </dl>
          <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]"><Sparkles size={13} className="mr-1 inline" />{terms.reasoning}</p>
          <SourceList sources={terms.sources} label={t('Comparable deals researched')} />
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{t('3-year projections')}</h3><Redo stage="projections" /></div>
          <ul className="tnum mt-4 space-y-3 text-sm">
            {proj.years.map((y, i) => (
              <li key={i}>
                <div className="mb-1 flex justify-between"><span>{t('Year {n}', { n: i + 1 })}</span><span className="text-[hsl(var(--lux-muted))]">{t('Revenue')} <strong className="text-white">{formatMoney(y.revenue, 'USD', true)}</strong> · {t('Profit')} <strong className={y.profit < 0 ? 'text-[#ff8a8a]' : 'text-white'}>{formatMoney(y.profit, 'USD', true)}</strong></span></div>
                <div className="h-2.5 rounded-full bg-[var(--viz-grid)]"><div className="h-2.5 rounded-full bg-[var(--viz-1)]" style={{ width: `${(y.revenue / maxRev) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]">{t('Break-even: {value}', { value: proj.breakEven })}</p>
          <p className="mt-3 text-sm"><span className="text-[hsl(var(--lux-muted))]">{t('Use of funds:')}</span> {proj.useOfFundsNormalised.map((u) => `${u.item} ${u.pct}%`).join(' · ')}</p>
          {!!proj.assumptions?.length && <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{t('Assumptions: {list}', { list: proj.assumptions.join(' · ') })}</p>}
          <SourceList sources={proj.sources} label={t('Prices and costs researched')} />
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{t('Pitch')}</h3><Redo stage="pitch" /></div>
          <p className="mt-3 text-sm leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{pitch.shortPitch}</p>
          <SourceList sources={pitch.sources} label={t('Facts checked')} />
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{t('Plus a full pitch, {n} investor questions and a risk statement.', { n: pitch.faq.length })} {s.project && <Link href={`/projects/${s.project.slug}`} className="text-[#d9c99f] underline">{t('See the full page')}</Link>}</p>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="panel p-5">
          <p className="font-bold">{t('Before you submit')}</p>
          {s.funding && (
            <dl className="tnum mt-3 grid grid-cols-2 gap-3 rounded-xl bg-white/[0.04] p-3 text-sm">
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Total to raise')}</dt><dd className="font-extrabold">{formatMoney(s.funding.totalTarget, s.funding.currency)}</dd></div>
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Risk level')}</dt><dd className="mt-0.5"><RiskBadge risk={risk} /></dd></div>
              <div className="col-span-2"><dt className="text-xs text-[hsl(var(--lux-faint))]">{t('Readiness')}</dt><dd className="mt-0.5"><ReadinessBadge score={(s.plan as { readiness?: { score?: number } } | null)?.readiness?.score} /></dd></div>
            </dl>
          )}
          <ul className="mt-3 space-y-3 text-sm">
            <li className="flex items-start gap-2">
              {hasImage ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#53c556]" /> : <TriangleAlert size={17} className="mt-0.5 shrink-0 text-[#f2b84b]" />}
              <span>{hasImage ? t('Picture added') : t('Add a picture of your business (required)')}</span>
            </li>
            <li className="flex items-start gap-2">
              {kycOk ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#53c556]" /> : <TriangleAlert size={17} className="mt-0.5 shrink-0 text-[#f2b84b]" />}
              <span>{kycOk ? t('Identity verified') : <>{t('Verify your identity so the raise can go live.')} <Link href="/kyc" className="text-[#d9c99f] underline">{t('Verify now')}</Link></>}</span>
            </li>
            {([['founderDeclaration', 'The information is accurate and mine to share.'], ['riskDisclosureAccepted', 'I have read the risk statement and it is fair.'], ['termsAccepted', 'I accept the terms and the 5% success fee, charged only if the raise succeeds.']] as const).map(([k, label]) => (
              <li key={k}>
                <label className="flex items-start gap-2">
                  <input type="checkbox" checked={checks[k]} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-[#d9c99f]" />
                  <span>{t(label)}</span>
                </label>
              </li>
            ))}
          </ul>
          {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{t(error)}</p>}
          <button type="button" onClick={submit} disabled={!!busy || !hasImage || !s.risk || !checks.founderDeclaration || !checks.riskDisclosureAccepted || !checks.termsAccepted} className="btn-gold mt-5 w-full justify-center disabled:opacity-40">
            {busy === 'submit' ? <Loader2 size={16} className="animate-spin" /> : <>{t('Submit for review')} <ArrowRight size={16} /></>}
          </button>
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{t('AI reviewers then assess the risk and publish your raise, usually within minutes. Anything unclear goes to a person.')}</p>
        </div>
        <p className="px-1 text-xs text-[hsl(var(--lux-faint))]">{t('This run used {n} credits.', { n: s.creditsSpent })}</p>
      </aside>
    </div>
  );
}

function Submitted({ s }: { s: Session }) {
  const t = useT();
  const p = s.project;
  const live = p?.status === 'LIVE';
  return (
    <div className="panel p-6 text-center sm:p-10">
      {live ? <CheckCircle2 size={44} className="mx-auto text-[#0aac23]" /> : <Loader2 size={40} className="mx-auto animate-spin text-[#d9c99f]" />}
      <h2 className="font-display mt-4 text-3xl">{live ? t('Your raise is live.') : p?.status === 'REVISION_REQUESTED' ? t('The reviewers asked for changes.') : t('AI reviewers are checking your raise.')}</h2>
      <p className="mx-auto mt-2 max-w-md text-[hsl(var(--lux-muted))]">
        {live ? t('Investors can now find it on the marketplace.') : p?.status === 'REVISION_REQUESTED' ? t('See what to change on your dashboard.') : t('They are writing the risk assessment and reviewing the listing. This usually takes minutes.')}
      </p>
      {p && <Link href={live ? `/projects/${p.slug}` : '/dashboard'} className="btn-gold mt-6">{live ? t('View your raise') : t('Go to your dashboard')} <ArrowRight size={16} /></Link>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function CopilotInner() {
  const params = useSearchParams();
  const { refreshUser } = useAuth();
  const t = useT();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [pricing, setPricing] = useState<{ idea: Pricing; existing: Pricing } | null>(null);
  const [current, setCurrent] = useState<Session | null>(null);
  const [fresh, setFresh] = useState(params.get('new') === '1');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ sessions: Session[]; pricing: { idea: Pricing; existing: Pricing } }>('/copilot/sessions')
      .then((r) => {
        setSessions(r.sessions);
        setPricing(r.pricing);
        const wanted = params.get('session');
        setCurrent(r.sessions.find((x) => x.id === wanted) ?? r.sessions.find((x) => x.status !== 'SUBMITTED') ?? null);
      })
      .catch((e) => setError(e.message));
  }, [params]);

  // Follow the run while the AI works, and after submitting until the raise is live.
  const poll = useCallback(async (id: string) => {
    const s = await apiRequest<Session>(`/copilot/sessions/${id}`);
    setCurrent(s);
    if (s.status !== 'RUNNING') refreshUser();
  }, [refreshUser]);
  useEffect(() => {
    if (!current) return;
    const watching = current.status === 'RUNNING' || (current.status === 'SUBMITTED' && current.project?.status === 'PENDING_REVIEW');
    if (!watching) return;
    const timer = setInterval(() => poll(current.id).catch(() => {}), 1500);
    return () => clearInterval(timer);
  }, [current, poll]);

  async function resume() {
    if (!current) return;
    try {
      setCurrent(await apiRequest<Session>(`/copilot/sessions/${current.id}/continue`, { method: 'POST', body: {} }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not continue.');
    }
  }

  if (error && !sessions) return <p className="text-[#ff8a8a]">{t(error)}</p>;
  if (!sessions) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const showIntake = fresh || !current;
  const running = current && STAGE_NAME(current);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t('AI Launch Copilot')}</p>
          <h1 className="font-display mt-2 text-4xl sm:text-5xl">{t('From idea to live raise.')}</h1>
          <p className="mt-3 max-w-2xl text-[hsl(var(--lux-muted))]">{t('AI agents do the work: finding the opportunity, writing the plan, setting fair terms, building the numbers and the pitch, then reviewing and publishing. You answer a few questions and make the decisions.')}</p>
        </div>
        {!showIntake && <button type="button" onClick={() => { setFresh(true); setCurrent(null); }} className="btn-ghost self-start">{t('Start another')}</button>}
      </header>

      {showIntake && (
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <div className="panel p-5">
            <p className="flex items-center gap-2 font-bold"><Bot size={17} className="text-[#d9c99f]" /> {t('The AI does')}</p>
            <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">{AI_DOES.map((item) => <li key={item} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#53c556]" />{t(item)}</li>)}</ul>
          </div>
          <div className="panel p-5">
            <p className="flex items-center gap-2 font-bold"><User size={17} /> {t('You do')}</p>
            <ul className="mt-3 space-y-1.5 text-sm">{YOU_DO.map((item) => <li key={item} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[hsl(var(--lux-muted))]" />{t(item)}</li>)}</ul>
          </div>
        </div>
      )}

      {showIntake ? (
        <Intake pricing={pricing} onStarted={(s) => { setCurrent(s); setFresh(false); setSessions([s, ...sessions]); }} />
      ) : current ? (
        <>
          <Timeline s={current} />
          {current.chosenNiche && current.status !== 'READY' && current.status !== 'SUBMITTED' && <ChosenIdea s={current} compact />}
          {current.status === 'RUNNING' && (
            <div className="panel flex items-center gap-4 p-5">
              <Loader2 className="shrink-0 animate-spin text-[#d9c99f]" />
              <div><p className="font-bold">{t('Working on: {stage}', { stage: running ? t(running) : '' })}</p><p className="text-sm text-[hsl(var(--lux-muted))]">{t('You can leave this page; we will notify you when it needs you.')}</p></div>
            </div>
          )}
          {current.status === 'NEEDS_CREDITS' && (
            <div className="panel flex flex-col gap-4 border-[#d28e05]/50 p-5 sm:flex-row sm:items-center">
              <Coins className="shrink-0 text-[#f2b84b]" />
              <div className="flex-1"><p className="font-bold">{t('Paused: the next step needs {n} credits', { n: current.creditsNeeded })}</p><p className="text-sm text-[hsl(var(--lux-muted))]">{t('Top up, then continue where you left off.')}</p></div>
              <div className="flex gap-2"><Link href="/dashboard/wallet" className="btn-ghost !h-10">{t('Top up')}</Link><button type="button" onClick={resume} className="btn-gold !h-10">{t('Continue')}</button></div>
            </div>
          )}
          {current.status === 'FAILED' && (
            <div className="panel flex flex-col gap-4 border-[#dc3c3d]/50 p-5 sm:flex-row sm:items-center">
              <TriangleAlert className="shrink-0 text-[#ff8a8a]" />
              <div className="flex-1"><p className="font-bold">{t('This step did not finish')}</p><p className="text-sm text-[hsl(var(--lux-muted))]">{current.error ? t(current.error) : null}</p></div>
              <button type="button" onClick={resume} className="btn-gold !h-10">{t('Try again')}</button>
            </div>
          )}
          {current.status === 'CHOOSE_NICHE' && <ChooseNiche s={current} onChange={setCurrent} />}
          {current.status === 'READY' && current.plan && current.terms && current.projections && current.pitch && <Review s={current} onChange={setCurrent} />}
          {current.status === 'SUBMITTED' && <Submitted s={current} />}
          {error && <p role="alert" className="text-sm text-[#ff8a8a]">{t(error)}</p>}
        </>
      ) : null}
    </div>
  );
}

const STAGE_NAME = (s: Session) => s.pricing.stages.find((x) => x.key === s.stage)?.label ?? 'your raise';

export default function CopilotPage() {
  return (
    <Suspense>
      <CopilotInner />
    </Suspense>
  );
}
