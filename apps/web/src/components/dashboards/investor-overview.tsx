'use client';

import { Approx } from '@/lib/currency';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Loader2, UserCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { AreaLine, BarList, DEAL_COLORS, Donut, Legend, StatTile, formatMoney } from '@/components/charts';
import { ReadinessBadge } from '@/components/readiness';
import { RiskBadge, RISK_META } from '@/components/risk';
import { ProjectCard } from '@/components/landing/marketplace';
import { DEAL_TYPES, dealTypeLabel } from '@3jn/shared/project-options';
import type { Project, ProjectRisk, RiskLevel } from '@3jn/shared/types';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

type Data = {
  currency: string;
  totals: { invested: number; feesPaid: number; holdings: number; liveRaises: number; fundedRaises: number; refunded: number; aiCredits: number };
  byType: { key: string; amount: number }[];
  bySector: { key: string; label: string; amount: number }[];
  byRisk: { level: string; amount: number }[];
  timeline: { month: string; cumulative: number }[];
  holdings: { id: string; projectTitle: string; slug: string; type: string; amount: number; fee: number; equityPct: number; status: string; projectStatus: string; outcome: string | null; fundedPct: number; risk: ProjectRisk | null; readiness?: number; date: string }[];
  suggestions: Project[];
};

function statusText(h: Data['holdings'][number], t: (s: string, v?: Record<string, string | number>) => string) {
  if (h.status === 'REFUNDED') return { text: t('Refunded'), cls: 'bg-white/10 text-white/70' };
  if (h.outcome === 'SUCCESS' || h.projectStatus === 'FUNDED') return { text: t('Funded'), cls: 'bg-[#0aac23]/20 text-[#53c556]' };
  if (h.projectStatus === 'LIVE') return { text: t('Raising · {pct}%', { pct: h.fundedPct }), cls: 'bg-[#338ced]/20 text-[#d9c99f]' };
  return { text: t(h.projectStatus.charAt(0) + h.projectStatus.slice(1).toLowerCase()), cls: 'bg-white/10 text-white/70' };
}

export function InvestorOverview() {
  const { t, lang } = useI18n();
  const loc = localeOf(lang);
  const { user } = useAuth();
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Data>('/dashboard/investor').then(setD).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="text-[#ff8a8a]">{error}</p>;
  if (!d) return <div className="flex h-64 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  const money = (v: number, compact = false) => formatMoney(v, d.currency, compact);
  const typeData = d.byType.map((x) => ({ key: x.key, label: t(DEAL_TYPES.find((y) => y.value === x.key)?.short ?? dealTypeLabel(x.key)), value: x.amount, color: DEAL_COLORS[x.key] ?? 'var(--viz-7)' }));

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t('Your portfolio')}</p>
          <h1 className="font-display mt-2 text-4xl sm:text-5xl">{t('Hello, {name}.', { name: user?.name.split(' ')[0] ?? '' })}</h1>
        </div>
        <Link href="/projects" className="btn-gold self-start">{t('Find opportunities')} <ArrowRight size={16} /></Link>
      </header>

      {user?.kycStatus !== 'APPROVED' && (
        <div className="panel flex flex-col gap-4 border-[#d28e05]/40 p-5 sm:flex-row sm:items-center">
          <UserCheck className="shrink-0 text-[#f2b84b]" />
          <div className="flex-1">
            <p className="font-bold">{user?.kycStatus === 'SUBMITTED' ? t('Your identity is being verified') : t('Verify your identity to start investing')}</p>
            <p className="text-sm text-[hsl(var(--lux-muted))]">{user?.kycStatus === 'SUBMITTED' ? t('Usually takes minutes. We will notify you.') : t('A photo ID and a selfie. About two minutes.')}</p>
          </div>
          {user?.kycStatus !== 'SUBMITTED' && <Link href="/kyc" className="btn-gold !h-10">{t('Verify now')}</Link>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label={t('Total invested')} value={money(d.totals.invested)} note={<>{t('Plus {amount} processing fees', { amount: money(d.totals.feesPaid) })} <Approx usd={d.totals.invested} className="block" /></>} accent="var(--viz-1)" />
        <StatTile label={t('Companies backed')} value={d.totals.holdings} note={t('{live} still raising · {funded} funded', { live: d.totals.liveRaises, funded: d.totals.fundedRaises })} accent="var(--viz-3)" />
        <StatTile label={t('Refunded')} value={money(d.totals.refunded)} note={t('From raises that missed their minimum')} accent="var(--viz-7)" />
        <StatTile label={t('AI credits')} value={d.totals.aiCredits.toLocaleString(loc)} note={<Link href="/dashboard/wallet" className="text-[#d9c99f] hover:underline">{t('Open wallet')}</Link>} accent="var(--viz-2)" />
      </div>

      {d.holdings.length === 0 ? (
        <div className="panel p-10 text-center">
          <p className="font-display text-3xl">{t('Your portfolio starts here.')}</p>
          <p className="mx-auto mt-2 max-w-md text-[hsl(var(--lux-muted))]">{t('Browse vetted equity-share and revenue-share deals. Every opportunity shows an AI risk assessment.')}</p>
          <Link href="/projects" className="btn-gold mt-6">{t('Browse opportunities')} <ArrowRight size={16} /></Link>
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="panel p-6 lg:col-span-7">
              <h2 className="text-lg font-bold">{t('Amount invested over time')}</h2>
              <div className="mt-5">
                <AreaLine
                  points={d.timeline.map((p) => ({ x: p.month, y: p.cumulative }))}
                  format={(v) => money(v)}
                  labelFor={(m) => new Date(`${m}-01`).toLocaleDateString(loc, { month: 'short', year: 'numeric' })}
                />
              </div>
            </div>
            <div className="panel flex items-center gap-6 p-6 lg:col-span-5">
              <Donut data={typeData} size={150} thickness={16} label={t('Portfolio by deal type')} format={(v) => money(v)} center={<span className="text-[0.65rem] font-bold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{t('By deal type')}</span>} />
              <div className="flex-1">
                <h2 className="mb-3 text-lg font-bold">{t('Deal types')}</h2>
                <Legend items={typeData.map((x) => ({ label: x.label, color: x.color, value: money(x.value, true) }))} />
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="panel p-6">
              <h2 className="text-lg font-bold">{t('By sector')}</h2>
              <div className="mt-5"><BarList data={d.bySector.map((s) => ({ key: s.key, label: t(s.label), value: s.amount }))} format={(v) => money(v, true)} color="var(--viz-1)" /></div>
            </div>
            <div className="panel p-6">
              <h2 className="text-lg font-bold">{t('By AI risk level')}</h2>
              <ul className="mt-5 space-y-3">
                {d.byRisk.sort((a, b) => b.amount - a.amount).map((r) => {
                  const m = RISK_META[r.level as RiskLevel];
                  const pct = d.totals.invested ? (r.amount / d.totals.invested) * 100 : 0;
                  return (
                    <li key={r.level}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="flex items-center gap-2 font-semibold">{m ? <m.icon size={14} style={{ color: m.color }} /> : null}{t(m?.label ?? 'Not yet rated')}</span>
                        <span className="tnum font-bold">{money(r.amount, true)} · {Math.round(pct)}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[var(--viz-grid)]"><div className="h-2.5 rounded-full" style={{ width: `${Math.max(2, pct)}%`, background: m?.color ?? '#9aa6c4' }} /></div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 text-xs text-[hsl(var(--lux-faint))]">{t('Spreading money across companies and risk levels reduces the impact of any one failing.')}</p>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <h2 className="p-6 pb-3 text-lg font-bold">{t('Your investments')}</h2>
            <div className="overflow-x-auto">
              <table className="stack-sm w-full min-w-[720px] text-sm">
                <thead className="text-left text-xs text-[hsl(var(--lux-muted))]">
                  <tr className="border-b hairline">
                    <th className="px-6 py-3 font-semibold">{t('Company')}</th><th className="px-3 py-3 font-semibold">{t('Deal')}</th><th className="px-3 py-3 font-semibold">{t('Risk')}</th>
                    <th className="px-3 py-3 text-right font-semibold">{t('Invested')}</th><th className="px-3 py-3 text-right font-semibold">{t('Stake')}</th><th className="px-6 py-3 font-semibold">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.holdings.map((h) => {
                    const s = statusText(h, t);
                    return (
                      <tr key={h.id} className="border-b hairline last:border-0 hover:bg-white/[0.02]">
                        <td className="full px-6 py-3.5"><Link href={`/projects/${h.slug}`} className="font-semibold hover:underline">{h.projectTitle}</Link><p className="text-xs text-[hsl(var(--lux-faint))]">{new Date(h.date).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' })}</p></td>
                        <td data-l={t('Deal')} className="px-3 py-3.5"><span className="inline-flex items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: DEAL_COLORS[h.type] }} />{t(DEAL_TYPES.find((x) => x.value === h.type)?.short ?? dealTypeLabel(h.type))}</span></td>
                        <td data-l={t('Risk')} className="px-3 py-3.5"><span className="flex flex-wrap gap-1.5"><RiskBadge risk={h.risk ?? undefined} /><ReadinessBadge score={h.readiness} /></span></td>
                        <td data-l={t('Invested')} className="tnum px-3 py-3.5 text-right font-semibold">{money(h.amount)}</td>
                        <td data-l={t('Stake')} className="tnum px-3 py-3.5 text-right text-[hsl(var(--lux-muted))]">{h.equityPct ? `${h.equityPct.toFixed(3)}%` : '—'}</td>
                        <td data-l={t('Status')} className="px-6 py-3.5"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${s.cls}`}>{s.text}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {d.suggestions.length > 0 && (
        <section>
          <h2 className="font-display text-2xl">{user?.country ? t('Open now, starting with {country}', { country: user.country }) : t('Open now')}</h2>
          <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {d.suggestions.map((p) => <ProjectCard key={p.id} project={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
