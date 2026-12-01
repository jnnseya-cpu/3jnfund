'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Bot, Check, CheckCircle2, Coins, Loader2, PauseCircle, RefreshCw, Sparkles, TriangleAlert, User } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { countries } from '@/lib/countries';
import { formatMoney } from '@3jn/shared/format';
import { dealTypeLabel } from '@3jn/shared/project-options';
import { frequencyLabel } from '@3jn/shared/deal-terms';
import { cn } from '@/lib/utils';

type Stage = { key: string; label: string; does: string; credits: number };
type Pricing = { stages: Stage[]; total: number };
type Niche = { name: string; oneLiner: string; sector: string; customers: string; demand: number; competition: number; fundability: number; startupCostLow: number; startupCostHigh: number; revenueModel: string; whyHere: string; risks: string[]; firstSteps: string[] };
type Terms = { type: string; reasoning: string; alternative: string; fundingRequest: number; fundingTarget: number; equityOffered: number; revenueSharePct: number; repaymentCap: number; termMonths: number; frequency: string; minimumInvestment: number; maximumInvestment: number; campaignDays: number; successThresholdPct: number };
type Plan = { title: string; shortSummary: string; category: string; investmentStage: string; readiness: { competitiveness: number; prospect: number; score: number; gaps: { area: string; fix: string }[]; plan: string[] } };
type Projections = { years: { year: number; revenue: number; expenses: number; profit: number }[]; breakEven: string; useOfFundsNormalised: { item: string; pct: number }[]; assumptions: string[] };
type Pitch = { headline: string; shortPitch: string; faq: { q: string; a: string }[]; riskNote: string };
type Session = {
  id: string; status: string; stage: string; intake: { mode: string; country: string; amountNeeded: number };
  niches: Niche[] | null; chosenNiche: Partial<Niche> | null; plan: Plan | null; terms: Terms | null; projections: Projections | null; pitch: Pitch | null;
  steps: { stage: string; status: string; credits: number }[]; creditsSpent: number; creditsNeeded: number; error: string | null;
  project: { id: string; slug: string; status: string; title: string } | null; pricing: Pricing;
};

const AI_DOES = ['Finds and ranks business ideas for your area', 'Writes your business plan', 'Scores your readiness and lists fixes', 'Chooses the deal and terms within the rules', 'Builds 3-year projections and use of funds', 'Writes the pitch, investor Q&A and risk statement', 'Assembles your complete raise', 'Assesses risk for investors', 'Reviews and publishes your raise'];
const YOU_DO = ['Answer a few questions (2 minutes)', 'Pick an idea, or describe your business', 'Review, tick the declarations, submit'];

/* -------------------------------------------------------------------------- */

function Intake({ pricing, onStarted }: { pricing: { idea: Pricing; existing: Pricing } | null; onStarted: (s: Session) => void }) {
  const { user } = useAuth();
  const [mode, setMode] = useState<'idea' | 'existing'>('idea');
  const [f, setF] = useState({ country: user?.country ?? '', city: '', interests: '', businessName: '', businessDescription: '', amountNeeded: '25000', skills: '', founderBackground: '', preferredDeal: 'AI_DECIDES' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const p = pricing?.[mode];
  const balance = user?.wallet?.totalAcuBalance ?? 0;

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
        <div role="radiogroup" aria-label="Starting point" className="grid gap-3 sm:grid-cols-2">
          {([['idea', 'Help me find an idea', 'The AI suggests five businesses for your area.'], ['existing', 'I already have a business', 'Describe it and the AI builds the raise.']] as const).map(([v, t, d]) => (
            <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={cn('rounded-2xl border p-4 text-left transition-colors', mode === v ? 'border-[#7cc4ff] bg-[#7cc4ff]/10' : 'hairline hover:border-white/30')}>
              <span className="font-bold">{t}</span>
              <span className="mt-1 block text-sm text-[hsl(var(--lux-muted))]">{d}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Country
            <select required value={f.country} onChange={set('country')} className="field mt-1.5 w-full">
              <option value="">Choose…</option>
              {countries.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Town or city <span className="font-normal text-[hsl(var(--lux-faint))]">(optional)</span>
            <input value={f.city} onChange={set('city')} className="field mt-1.5 w-full" placeholder="e.g. Kisumu" />
          </label>
        </div>
        {mode === 'idea' ? (
          <label className="block text-sm font-semibold">What interests you? <span className="font-normal text-[hsl(var(--lux-faint))]">(optional)</span>
            <input value={f.interests} onChange={set('interests')} className="field mt-1.5 w-full" placeholder="e.g. farming, food, solar, fashion" />
          </label>
        ) : (
          <>
            <label className="block text-sm font-semibold">Business name
              <input value={f.businessName} onChange={set('businessName')} className="field mt-1.5 w-full" />
            </label>
            <label className="block text-sm font-semibold">What does it do, and what will the money be for?
              <textarea required minLength={40} rows={4} value={f.businessDescription} onChange={set('businessDescription')} className="field mt-1.5 w-full !h-auto py-2" placeholder="We buy fish from fishers on Lake Victoria and sell it chilled to restaurants. We want a second cold room and a delivery van." />
            </label>
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Roughly how much do you need? (£)
            <input required type="number" min={500} max={10000000} step={500} value={f.amountNeeded} onChange={set('amountNeeded')} className="field tnum mt-1.5 w-full" />
          </label>
          <label className="block text-sm font-semibold">Type of deal
            <select value={f.preferredDeal} onChange={set('preferredDeal')} className="field mt-1.5 w-full">
              <option value="AI_DECIDES">Let the AI recommend</option>
              <option value="Equity">Equity share</option>
              <option value="Royalty">Royalty / revenue share</option>
            </select>
          </label>
        </div>
        <label className="block text-sm font-semibold">Your skills and experience <span className="font-normal text-[hsl(var(--lux-faint))]">(optional, helps the AI)</span>
          <textarea rows={2} value={f.skills} onChange={set('skills')} className="field mt-1.5 w-full !h-auto py-2" placeholder="e.g. 5 years in fish trading, good with numbers" />
        </label>
        {error && <p role="alert" className="text-sm text-[#ff8a8a]">{error}</p>}
        <button type="submit" disabled={busy} className="btn-gold w-full justify-center sm:w-auto">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <>Start <ArrowRight size={16} /></>}
        </button>
      </form>

      <aside className="space-y-4">
        <div className="panel p-5">
          <p className="flex items-center gap-2 font-bold"><Coins size={16} /> Cost in AI credits</p>
          <ul className="tnum mt-3 space-y-1.5 text-sm">
            {p?.stages.filter((s) => s.credits > 0).map((s) => <li key={s.key} className="flex justify-between gap-3"><span className="text-[hsl(var(--lux-muted))]">{s.label}</span><span>{s.credits}</span></li>)}
            <li className="flex justify-between gap-3 border-t hairline pt-1.5 font-extrabold"><span>Total</span><span>{p?.total ?? '…'}</span></li>
          </ul>
          <p className="mt-3 text-sm">You have <strong className="tnum">{balance.toLocaleString('en-GB')}</strong> credits.</p>
          {p && balance < p.total && <p className="mt-1 text-xs text-[hsl(var(--lux-muted))]">You can start now; the copilot pauses when it needs more. <Link href="/dashboard/wallet" className="text-[#7cc4ff] underline">Top up</Link> (£10 = 1,000 credits).</p>}
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">Each step is charged only if it succeeds. The risk review and publishing are free.</p>
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Timeline({ s }: { s: Session }) {
  const done = new Set(s.steps.filter((x) => x.status === 'DONE').map((x) => x.stage));
  const stages = s.pricing.stages;
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {stages.map((st) => {
        const isDone = done.has(st.key) && !(s.status === 'RUNNING' && s.stage === st.key);
        const isNow = s.stage === st.key && s.status === 'RUNNING';
        const paused = s.stage === st.key && (s.status === 'NEEDS_CREDITS' || s.status === 'FAILED');
        return (
          <li key={st.key} className={cn('rounded-2xl border p-3 text-sm', isNow ? 'border-[#7cc4ff] bg-[#7cc4ff]/10' : paused ? 'border-[#f2b84b]/60' : 'hairline')}>
            <p className="flex items-center gap-2 font-semibold">
              {isDone ? <CheckCircle2 size={15} className="shrink-0 text-[#53c556]" /> : isNow ? <Loader2 size={15} className="shrink-0 animate-spin text-[#7cc4ff]" /> : paused ? <PauseCircle size={15} className="shrink-0 text-[#f2b84b]" /> : <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30" />}
              {st.label}
            </p>
            <p className="mt-1 text-xs text-[hsl(var(--lux-faint))]">{st.credits ? `${st.credits} credits` : 'Free'}</p>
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
      <h2 className="font-display text-2xl sm:text-3xl">Pick the idea to build</h2>
      <p className="mt-1 text-[hsl(var(--lux-muted))]">Ranked best first. The copilot writes the plan, terms, projections and pitch for the one you choose.</p>
      {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{error}</p>}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {(s.niches ?? []).map((n, i) => (
          <article key={n.name} className="panel flex flex-col p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">#{i + 1} · {n.sector}</p>
            <h3 className="font-display mt-1 text-xl">{n.name}</h3>
            <p className="mt-1 text-sm text-[hsl(var(--lux-text)/0.85)]">{n.oneLiner}</p>
            <dl className="tnum mt-4 grid grid-cols-3 gap-3 text-xs">
              <div><dt className="text-[hsl(var(--lux-faint))]">Demand</dt><dd className="mb-1 font-bold">{n.demand}/10</dd><Meter v={n.demand} max={10} color="#0aac23" /></div>
              <div><dt className="text-[hsl(var(--lux-faint))]">Competition</dt><dd className="mb-1 font-bold">{n.competition}/10</dd><Meter v={n.competition} max={10} color="#f18a59" /></div>
              <div><dt className="text-[hsl(var(--lux-faint))]">Fundability</dt><dd className="mb-1 font-bold">{n.fundability}/100</dd><Meter v={n.fundability} max={100} color="#7cc4ff" /></div>
            </dl>
            <p className="tnum mt-4 text-sm"><span className="text-[hsl(var(--lux-muted))]">Start-up cost:</span> {formatMoney(n.startupCostLow)} – {formatMoney(n.startupCostHigh)} · <span className="text-[hsl(var(--lux-muted))]">Earns from:</span> {n.revenueModel}</p>
            <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">{n.whyHere}</p>
            {!!n.risks?.length && <p className="mt-2 text-xs text-[hsl(var(--lux-faint))]">Risks: {n.risks.join(' · ')}</p>}
            <button type="button" onClick={() => choose(i)} disabled={busy !== null} className="btn-gold mt-5 justify-center sm:self-start">
              {busy === i ? <Loader2 size={16} className="animate-spin" /> : <>Build my raise from this <ArrowRight size={16} /></>}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function Review({ s, onChange }: { s: Session; onChange: (s: Session) => void }) {
  const { user, refreshUser } = useAuth();
  const router = useRouter();
  const plan = s.plan!, terms = s.terms!, proj = s.projections!, pitch = s.pitch!;
  const [edits, setEdits] = useState({ title: plan.title, shortSummary: plan.shortSummary, fundingRequestAmount: String(terms.fundingRequest) });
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
      await apiRequest(`/copilot/sessions/${s.id}/submit`, { method: 'POST', body: { ...checks, edits: { title: edits.title, shortSummary: edits.shortSummary, fundingRequestAmount: Number(edits.fundingRequestAmount) } } });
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
    <button type="button" onClick={() => redo(stage)} disabled={!!busy} className="inline-flex items-center gap-1 text-xs font-semibold text-[#7cc4ff] hover:underline disabled:opacity-50" title={`Regenerate this and the steps after it: ${redoCost(stage)} credits`}>
      {busy === stage ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Redo · {redoCost(stage)} credits
    </button>
  );
  const kycOk = user?.kycStatus === 'APPROVED';

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-5">
        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="eyebrow">Your raise</p><Redo stage="plan" /></div>
          <label className="mt-3 block text-xs font-semibold text-[hsl(var(--lux-muted))]">Name
            <input value={edits.title} onChange={(e) => setEdits({ ...edits, title: e.target.value })} className="field font-display mt-1 w-full !text-xl" />
          </label>
          <p className="mt-3 text-sm font-semibold text-[#7cc4ff]">{pitch.headline}</p>
          <label className="mt-3 block text-xs font-semibold text-[hsl(var(--lux-muted))]">Summary
            <textarea rows={2} value={edits.shortSummary} onChange={(e) => setEdits({ ...edits, shortSummary: e.target.value })} className="field mt-1 w-full !h-auto py-2 text-sm" />
          </label>
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">{plan.category} · {plan.investmentStage} · {s.intake.country}</p>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Readiness · {Math.round(plan.readiness.score)}/100</h3><span className="text-xs text-[hsl(var(--lux-faint))]">{stagePrice('plan')} credits</span></div>
          <dl className="tnum mt-3 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Competitiveness</dt><dd className="mb-1 font-bold">{plan.readiness.competitiveness}/10</dd><Meter v={plan.readiness.competitiveness} max={10} color={plan.readiness.competitiveness >= 8 ? '#0aac23' : plan.readiness.competitiveness >= 5 ? '#fbb315' : '#dc3c3d'} /></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Prospect of success</dt><dd className="mb-1 font-bold">{plan.readiness.prospect}/10</dd><Meter v={plan.readiness.prospect} max={10} color={plan.readiness.prospect >= 8 ? '#0aac23' : plan.readiness.prospect >= 5 ? '#fbb315' : '#dc3c3d'} /></div>
          </dl>
          {!!plan.readiness.gaps.length && (
            <ul className="mt-4 space-y-1.5 text-sm">{plan.readiness.gaps.map((g) => <li key={g.area}><strong>{g.area}:</strong> <span className="text-[hsl(var(--lux-muted))]">{g.fix}</span></li>)}</ul>
          )}
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Deal terms · {dealTypeLabel(terms.type)}</h3><Redo stage="terms" /></div>
          <dl className="tnum mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">You need (£)</dt><dd><input type="number" min={500} step={500} value={edits.fundingRequestAmount} onChange={(e) => setEdits({ ...edits, fundingRequestAmount: e.target.value })} className="field tnum mt-0.5 w-full !h-9" /></dd></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Public target (+5%)</dt><dd className="font-bold">{formatMoney(Math.round(Number(edits.fundingRequestAmount) || 0) + Math.round((Number(edits.fundingRequestAmount) || 0) * 0.05))}</dd></div>
            {terms.type === 'Equity' ? (
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Equity offered</dt><dd className="font-bold">{terms.equityOffered}% · you keep {100 - terms.equityOffered}%</dd></div>
            ) : (
              <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Revenue share</dt><dd className="font-bold">{terms.revenueSharePct}% · up to {terms.repaymentCap}× · {terms.termMonths} months, {frequencyLabel(terms.frequency).toLowerCase()}</dd></div>
            )}
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Minimum investment</dt><dd className="font-bold">{formatMoney(terms.minimumInvestment)}</dd></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Goes ahead at</dt><dd className="font-bold">{terms.successThresholdPct}% of target</dd></div>
            <div><dt className="text-xs text-[hsl(var(--lux-faint))]">Campaign</dt><dd className="font-bold">{terms.campaignDays} days</dd></div>
          </dl>
          <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]"><Sparkles size={13} className="mr-1 inline" />{terms.reasoning}</p>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">3-year projections</h3><Redo stage="projections" /></div>
          <ul className="tnum mt-4 space-y-3 text-sm">
            {proj.years.map((y, i) => (
              <li key={i}>
                <div className="mb-1 flex justify-between"><span>Year {i + 1}</span><span className="text-[hsl(var(--lux-muted))]">Revenue <strong className="text-white">{formatMoney(y.revenue, 'GBP', true)}</strong> · Profit <strong className={y.profit < 0 ? 'text-[#ff8a8a]' : 'text-white'}>{formatMoney(y.profit, 'GBP', true)}</strong></span></div>
                <div className="h-2.5 rounded-full bg-[var(--viz-grid)]"><div className="h-2.5 rounded-full bg-[var(--viz-1)]" style={{ width: `${(y.revenue / maxRev) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-[hsl(var(--lux-muted))]">Break-even: {proj.breakEven}</p>
          <p className="mt-3 text-sm"><span className="text-[hsl(var(--lux-muted))]">Use of funds:</span> {proj.useOfFundsNormalised.map((u) => `${u.item} ${u.pct}%`).join(' · ')}</p>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Pitch</h3><Redo stage="pitch" /></div>
          <p className="mt-3 text-sm leading-relaxed text-[hsl(var(--lux-text)/0.88)]">{pitch.shortPitch}</p>
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">Plus a full pitch, {pitch.faq.length} investor questions and a risk statement. {s.project && <Link href={`/projects/${s.project.slug}`} className="text-[#7cc4ff] underline">See the full page</Link>}</p>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="panel p-5">
          <p className="font-bold">What&apos;s left for you</p>
          <ul className="mt-3 space-y-3 text-sm">
            <li className="flex items-start gap-2">
              {kycOk ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#53c556]" /> : <TriangleAlert size={17} className="mt-0.5 shrink-0 text-[#f2b84b]" />}
              <span>{kycOk ? 'Identity verified' : <>Verify your identity so the raise can go live. <Link href="/kyc" className="text-[#7cc4ff] underline">Verify now</Link></>}</span>
            </li>
            {([['founderDeclaration', 'The information is accurate and mine to share.'], ['riskDisclosureAccepted', 'I have read the risk statement and it is fair.'], ['termsAccepted', 'I accept the terms and the 5% success fee, charged only if the raise succeeds.']] as const).map(([k, t]) => (
              <li key={k}>
                <label className="flex items-start gap-2">
                  <input type="checkbox" checked={checks[k]} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-[#7cc4ff]" />
                  <span>{t}</span>
                </label>
              </li>
            ))}
          </ul>
          {error && <p role="alert" className="mt-3 text-sm text-[#ff8a8a]">{error}</p>}
          <button type="button" onClick={submit} disabled={!!busy || !checks.founderDeclaration || !checks.riskDisclosureAccepted || !checks.termsAccepted} className="btn-gold mt-5 w-full justify-center disabled:opacity-40">
            {busy === 'submit' ? <Loader2 size={16} className="animate-spin" /> : <>Submit for review <ArrowRight size={16} /></>}
          </button>
          <p className="mt-3 text-xs text-[hsl(var(--lux-faint))]">AI reviewers then assess the risk and publish your raise, usually within minutes. Anything unclear goes to a person.</p>
        </div>
        <p className="px-1 text-xs text-[hsl(var(--lux-faint))]">This run used {s.creditsSpent} credits.</p>
      </aside>
    </div>
  );
}

function Submitted({ s }: { s: Session }) {
  const p = s.project;
  const live = p?.status === 'LIVE';
  return (
    <div className="panel p-6 text-center sm:p-10">
      {live ? <CheckCircle2 size={44} className="mx-auto text-[#0aac23]" /> : <Loader2 size={40} className="mx-auto animate-spin text-[#7cc4ff]" />}
      <h2 className="font-display mt-4 text-3xl">{live ? 'Your raise is live.' : p?.status === 'REVISION_REQUESTED' ? 'The reviewers asked for changes.' : 'AI reviewers are checking your raise.'}</h2>
      <p className="mx-auto mt-2 max-w-md text-[hsl(var(--lux-muted))]">
        {live ? 'Investors can now find it on the marketplace.' : p?.status === 'REVISION_REQUESTED' ? 'See what to change on your dashboard.' : 'They are writing the risk assessment and reviewing the listing. This usually takes minutes.'}
      </p>
      {p && <Link href={live ? `/projects/${p.slug}` : '/dashboard'} className="btn-gold mt-6">{live ? 'View your raise' : 'Go to your dashboard'} <ArrowRight size={16} /></Link>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function CopilotInner() {
  const params = useSearchParams();
  const { refreshUser } = useAuth();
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
    const t = setInterval(() => poll(current.id).catch(() => {}), 1500);
    return () => clearInterval(t);
  }, [current, poll]);

  async function resume() {
    if (!current) return;
    try {
      setCurrent(await apiRequest<Session>(`/copilot/sessions/${current.id}/continue`, { method: 'POST', body: {} }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not continue.');
    }
  }

  if (error && !sessions) return <p className="text-[#ff8a8a]">{error}</p>;
  if (!sessions) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const showIntake = fresh || !current;
  const running = current && STAGE_NAME(current);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">AI Launch Copilot</p>
          <h1 className="font-display mt-2 text-4xl sm:text-5xl">From idea to live raise.</h1>
          <p className="mt-3 max-w-2xl text-[hsl(var(--lux-muted))]">AI agents do the work: finding the opportunity, writing the plan, setting fair terms, building the numbers and the pitch, then reviewing and publishing. You answer a few questions and make the decisions.</p>
        </div>
        {!showIntake && <button type="button" onClick={() => { setFresh(true); setCurrent(null); }} className="btn-ghost self-start">Start another</button>}
      </header>

      {showIntake && (
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <div className="panel p-5">
            <p className="flex items-center gap-2 font-bold"><Bot size={17} className="text-[#7cc4ff]" /> The AI does</p>
            <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">{AI_DOES.map((t) => <li key={t} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#53c556]" />{t}</li>)}</ul>
          </div>
          <div className="panel p-5">
            <p className="flex items-center gap-2 font-bold"><User size={17} /> You do</p>
            <ul className="mt-3 space-y-1.5 text-sm">{YOU_DO.map((t) => <li key={t} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[hsl(var(--lux-muted))]" />{t}</li>)}</ul>
          </div>
        </div>
      )}

      {showIntake ? (
        <Intake pricing={pricing} onStarted={(s) => { setCurrent(s); setFresh(false); setSessions([s, ...sessions]); }} />
      ) : current ? (
        <>
          <Timeline s={current} />
          {current.status === 'RUNNING' && (
            <div className="panel flex items-center gap-4 p-5">
              <Loader2 className="shrink-0 animate-spin text-[#7cc4ff]" />
              <div><p className="font-bold">Working on: {running}</p><p className="text-sm text-[hsl(var(--lux-muted))]">You can leave this page; we will notify you when it needs you.</p></div>
            </div>
          )}
          {current.status === 'NEEDS_CREDITS' && (
            <div className="panel flex flex-col gap-4 border-[#d28e05]/50 p-5 sm:flex-row sm:items-center">
              <Coins className="shrink-0 text-[#f2b84b]" />
              <div className="flex-1"><p className="font-bold">Paused: the next step needs {current.creditsNeeded} credits</p><p className="text-sm text-[hsl(var(--lux-muted))]">Top up, then continue where you left off.</p></div>
              <div className="flex gap-2"><Link href="/dashboard/wallet" className="btn-ghost !h-10">Top up</Link><button type="button" onClick={resume} className="btn-gold !h-10">Continue</button></div>
            </div>
          )}
          {current.status === 'FAILED' && (
            <div className="panel flex flex-col gap-4 border-[#dc3c3d]/50 p-5 sm:flex-row sm:items-center">
              <TriangleAlert className="shrink-0 text-[#ff8a8a]" />
              <div className="flex-1"><p className="font-bold">This step did not finish</p><p className="text-sm text-[hsl(var(--lux-muted))]">{current.error}</p></div>
              <button type="button" onClick={resume} className="btn-gold !h-10">Try again</button>
            </div>
          )}
          {current.status === 'CHOOSE_NICHE' && <ChooseNiche s={current} onChange={setCurrent} />}
          {current.status === 'READY' && current.plan && current.terms && current.projections && current.pitch && <Review s={current} onChange={setCurrent} />}
          {current.status === 'SUBMITTED' && <Submitted s={current} />}
          {error && <p role="alert" className="text-sm text-[#ff8a8a]">{error}</p>}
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
