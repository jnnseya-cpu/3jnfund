'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Bot, Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { BarList, DailyBars, Donut, Legend, StatTile, formatMoney } from '@/components/charts';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Analytics = {
  series: { day: string; volume: number; investments: number; signups: number }[];
  projectsByStatus: { status: string; n: number }[];
  kyc: { status: string; n: number }[];
  revenue: { processingFees: number; successFees: number; aiCreditSales: number };
  agentWork: { agent: string; n: number; applied: number }[];
};
type Telemetry = { totalInvestmentVolume: number; investmentCount: number; totalUsers: number; totalInvestors: number; totalProjectOwners: number; pendingKycCount: number; liveProjects: number; fundedProjects: number; pendingProjects: number };

const AGENT_NAMES: Record<string, string> = { 'kyc-compliance': 'KYC Compliance', 'listing-review': 'Listing Review', 'risk-assessor': 'Risk Assessor', 'launch-announcer': 'Launch Announcer', 'ops-monitor': 'Operations Monitor' };
const STATUS_LABEL: Record<string, string> = { DRAFT: 'Draft', PENDING_REVIEW: 'In review', SUBMITTED: 'In review', REVISION_REQUESTED: 'Changes requested', LIVE: 'Live', FUNDED: 'Funded', CLOSED: 'Closed', REJECTED: 'Rejected' };

export function StaffOverview() {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  const [a, setA] = useState<Analytics | null>(null);
  const [tel, setTel] = useState<Telemetry | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([apiRequest<Analytics>('/admin/analytics'), apiRequest<Telemetry>('/admin/telemetry')])
      .then(([x, y]) => { setA(x); setTel(y); })
      .catch((e) => setError(t(e.message)));
  }, [t]);
  if (error) return <p className="text-[#ff8a8a]">{error}</p>;
  if (!a || !tel) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;

  const vol30 = a.series.reduce((s, x) => s + x.volume, 0);
  const signups30 = a.series.reduce((s, x) => s + x.signups, 0);
  const revenue = [
    { key: 'processing', label: t('Investor processing fees'), value: a.revenue.processingFees, color: 'var(--viz-1)' },
    { key: 'success', label: t('Founder success fees'), value: a.revenue.successFees, color: 'var(--viz-2)' },
    { key: 'ai', label: t('AI credit sales'), value: a.revenue.aiCreditSales, color: 'var(--viz-3)' },
  ];
  const totalRevenue = revenue.reduce((s, r) => s + r.value, 0);
  const pipeline = Object.entries(
    a.projectsByStatus.reduce<Record<string, number>>((acc, p) => ((acc[t(STATUS_LABEL[p.status] ?? p.status)] = (acc[t(STATUS_LABEL[p.status] ?? p.status)] ?? 0) + p.n), acc), {})
  ).map(([label, n]) => ({ key: label, label, value: n }));
  const kycCount = (s: string) => a.kyc.find((k) => k.status === s)?.n ?? 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t('Platform overview')}</p>
          <h1 className="font-display mt-2 text-4xl sm:text-5xl">{t('Hello, {name}.', { name: user?.name.split(' ')[0] ?? '' })}</h1>
        </div>
        <Link href="/dashboard/admin/ai" className="btn-gold self-start"><Bot size={16} /> {t('AI Control Centre')}</Link>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label={t('Invested (all time)')} value={formatMoney(tel.totalInvestmentVolume, 'USD', true)} note={t('{n} paid investments', { n: tel.investmentCount.toLocaleString(locale) })} accent="var(--viz-1)" />
        <StatTile label={t('Users')} value={tel.totalUsers.toLocaleString(locale)} note={t('{investors} investors · {founders} founders', { investors: tel.totalInvestors, founders: tel.totalProjectOwners })} accent="var(--viz-3)" />
        <StatTile label={t('Live raises')} value={tel.liveProjects} note={t('{funded} funded · {review} in review', { funded: tel.fundedProjects, review: tel.pendingProjects })} accent="var(--viz-2)" />
        <StatTile label={t('KYC waiting')} value={tel.pendingKycCount} note={<Link href="/dashboard/admin/approvals" className="text-[#d9c99f] hover:underline">{t('Open reviews')}</Link>} accent="var(--viz-4)" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel p-6">
          <div className="flex items-baseline justify-between"><h2 className="text-lg font-bold">{t('Money invested per day')}</h2><span className="tnum text-sm font-bold">{formatMoney(vol30, 'USD', true)} · {t('30 days')}</span></div>
          <div className="mt-6"><DailyBars data={a.series.map((s) => ({ day: s.day, value: s.volume }))} format={(v) => formatMoney(v, 'USD')} color="var(--viz-1)" /></div>
        </div>
        <div className="panel p-6">
          <div className="flex items-baseline justify-between"><h2 className="text-lg font-bold">{t('New sign-ups per day')}</h2><span className="tnum text-sm font-bold">{signups30} · {t('30 days')}</span></div>
          <div className="mt-6"><DailyBars data={a.series.map((s) => ({ day: s.day, value: s.signups }))} format={(v) => t('{n} sign-ups', { n: v })} color="var(--viz-3)" /></div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="panel flex flex-col items-center gap-5 p-6 sm:flex-row lg:flex-col xl:flex-row">
          <Donut data={revenue} size={140} thickness={15} label={t('Platform revenue by source')} format={(v) => formatMoney(v, 'USD')} center={<><span className="tnum text-lg font-extrabold">{formatMoney(totalRevenue, 'USD', true)}</span><span className="text-[0.6rem] font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('revenue')}</span></>} />
          <div className="w-full flex-1"><h2 className="mb-3 font-bold">{t('Revenue')}</h2><Legend items={revenue.map((r) => ({ label: r.label, color: r.color, value: formatMoney(r.value, 'USD', true) }))} /></div>
        </div>
        <div className="panel p-6">
          <h2 className="font-bold">{t('Project pipeline')}</h2>
          <div className="mt-5"><BarList data={pipeline.sort((x, y) => y.value - x.value)} format={(v) => String(v)} color="var(--viz-7)" /></div>
        </div>
        <div className="panel p-6">
          <h2 className="font-bold">{t('Identity verification')}</h2>
          <dl className="tnum mt-5 grid grid-cols-3 gap-3 text-center">
            <div><dd className="text-3xl font-extrabold text-[#f2b84b]">{kycCount('SUBMITTED')}</dd><dt className="text-xs text-[hsl(var(--lux-muted))]">{t('Waiting')}</dt></div>
            <div><dd className="text-3xl font-extrabold text-[#53c556]">{kycCount('APPROVED')}</dd><dt className="text-xs text-[hsl(var(--lux-muted))]">{t('Approved')}</dt></div>
            <div><dd className="text-3xl font-extrabold text-[#ff8a8a]">{kycCount('REJECTED')}</dd><dt className="text-xs text-[hsl(var(--lux-muted))]">{t('Rejected')}</dt></div>
          </dl>
          <h3 className="mt-6 text-sm font-bold">{t('AI agents · 30 days')}</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {a.agentWork.length === 0 && <li className="text-[hsl(var(--lux-muted))]">{t('No agent runs yet.')}</li>}
            {a.agentWork.map((w) => <li key={w.agent} className="flex justify-between"><span>{AGENT_NAMES[w.agent] ?? w.agent}</span><span className="tnum text-[hsl(var(--lux-muted))]">{t('{n} runs · {applied} actions', { n: w.n, applied: w.applied })}</span></li>)}
          </ul>
          <Link href="/dashboard/admin/ai" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#d9c99f] hover:underline">{t('AI Control Centre')} <ArrowRight size={14} /></Link>
        </div>
      </div>
    </div>
  );
}
