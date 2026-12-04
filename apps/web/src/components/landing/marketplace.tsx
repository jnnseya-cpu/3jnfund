'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X, Users, Clock, ArrowUpRight, Loader2 } from 'lucide-react';
import type { Project } from '@3jn/shared/types';
import { DEAL_TYPES, SECTOR_FILTERS, dealTypeLabel } from '@3jn/shared/project-options';
import { frequencyLabel, offerSummary } from '@3jn/shared/deal-terms';
import { DEAL_COLORS, ProgressBar, ProgressRing, formatMoney } from '@/components/charts';
import { cn } from '@/lib/utils';
import { ReadinessBadge } from '@/components/readiness';
import { RiskBadge, RISK_LEVELS, RISK_META } from '@/components/risk';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

export type MarketFilters = {
  risk: string;
  q: string;
  sector: string;
  type: string;
  stage: string;
  country: string;
  sort: string;
};

/** The marketplace always shows one of the two offer tabs; equity is the default. */
export const EMPTY_FILTERS: MarketFilters = { q: '', sector: '', type: 'Equity', stage: '', country: '', risk: '', sort: 'newest' };

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'most_funded', label: 'Most funded' },
  { value: 'closing_soon', label: 'Closing soon' },
  { value: 'target_high', label: 'Largest raise' },
  { value: 'target_low', label: 'Smallest raise' },
];

function daysLeft(end: string) {
  if (!end) return null;
  return Math.max(0, Math.ceil((new Date(end).getTime() - Date.now()) / 86400_000));
}

export function ProjectCard({ project }: { project: Project }) {
  const { t, lang } = useI18n();
  const numLocale = localeOf(lang);
  const pct = project.fundingTarget ? (project.raisedAmount / project.fundingTarget) * 100 : 0;
  const color = DEAL_COLORS[project.type] ?? 'var(--viz-7)';
  const left = daysLeft(project.endDate);
  const funded = project.status === 'FUNDED';
  const offer = offerSummary(project);

  return (
    <Link
      href={`/projects/${project.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-[22px] border hairline bg-[hsl(var(--lux-ink-2))] transition-all duration-300 hover:-translate-y-1 hover:border-white/20 hover:shadow-[0_30px_60px_-30px_rgba(214,198,157,0.45)]"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-[hsl(var(--lux-ink-3))]">
        {project.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={project.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.06]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0f1629] via-[#0f1629]/20 to-transparent" />
        <span className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold backdrop-blur-md">
          <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />
          {t(DEAL_TYPES.find((d) => d.value === project.type)?.short ?? dealTypeLabel(project.type))}
        </span>
        {funded ? (
          <span className="absolute right-4 top-4 rounded-full bg-[#0aac23] px-3 py-1.5 text-xs font-extrabold text-white">{t('Fully funded')}</span>
        ) : (
          left !== null &&
          left <= 10 && (
            <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold backdrop-blur-md">
              <Clock size={12} /> {left === 0 ? t('Last day') : t('{n} days left', { n: left })}
            </span>
          )
        )}
        <div className="absolute bottom-3 right-4">
          <ProgressRing pct={pct} color={color} size={58} stroke={5}>
            <span className="tnum text-[0.8rem] font-extrabold">{Math.round(pct)}%</span>
          </ProgressRing>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[hsl(var(--lux-muted))]">
          {[project.category && t(project.category), project.location].filter(Boolean).join(' · ')}
        </p>
        <h3 className="font-display mt-2 flex items-start justify-between gap-3 text-xl leading-tight">
          {project.title}
          <ArrowUpRight size={18} className="mt-1 shrink-0 text-[hsl(var(--lux-muted))] transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{project.shortSummary}</p>
        <div className="mt-3 flex flex-wrap gap-2"><RiskBadge risk={project.risk} /><ReadinessBadge score={project.aiReadinessScore} /></div>

        <div className="mt-auto pt-5">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="tnum text-lg font-extrabold">{formatMoney(project.raisedAmount, project.currency)}</span>
            <span className="tnum text-xs text-[hsl(var(--lux-muted))]">{t('of {amount}', { amount: formatMoney(project.fundingTarget, project.currency) })}</span>
          </div>
          <ProgressBar pct={pct} color={color} />
          <div className="mt-4 grid grid-cols-3 gap-2 border-t hairline pt-4 text-xs">
            <div>
              <p className="text-[hsl(var(--lux-faint))]">{t('Investors')}</p>
              <p className="tnum mt-0.5 flex items-center gap-1 font-bold"><Users size={12} />{project.investorCount.toLocaleString(numLocale)}</p>
            </div>
            <div>
              <p className="text-[hsl(var(--lux-faint))]">{t('Minimum')}</p>
              <p className="tnum mt-0.5 font-bold">{formatMoney(project.minimumInvestmentAmount || 0, project.currency)}</p>
            </div>
            <div>
              <p className="text-[hsl(var(--lux-faint))]">{t('Stage')}</p>
              <p className="mt-0.5 truncate font-bold">{project.investmentStage ? t(project.investmentStage) : '—'}</p>
            </div>
          </div>
          <p className="mt-3 rounded-lg bg-white/[0.04] px-3 py-2 text-xs font-semibold text-[hsl(var(--lux-text)/0.85)]">
            {t('Offering')} {offer}
            {project.type === 'Royalty' && <span className="font-normal text-[hsl(var(--lux-muted))]"> · {t('paid')} {t(frequencyLabel(project.royaltyPayoutFrequency)).toLowerCase()}</span>}
          </p>
        </div>
      </div>
    </Link>
  );
}

export function Marketplace({
  initialProjects,
  facets,
  filters,
  onFiltersChange,
  limit = 60,
  mobileCarousel = false,
}: {
  initialProjects: Project[];
  facets: { countries: string[]; stages: string[] };
  filters: MarketFilters;
  onFiltersChange: (f: MarketFilters) => void;
  limit?: number;
  /** On phones, show the cards as a swipeable row (used on the landing page). */
  mobileCarousel?: boolean;
}) {
  const { t, lang } = useI18n();
  const [projects, setProjects] = useState(initialProjects);
  const [loading, setLoading] = useState(false);
  const [showMore, setShowMore] = useState(false);
  // The server sends every offer type for the starting filters, so switching tabs needs no reload.
  const base = useRef(JSON.stringify({ ...filters, type: '' }));
  const set = (patch: Partial<MarketFilters>) => onFiltersChange({ ...filters, ...patch });
  const active = useMemo(() => Object.entries(filters).filter(([k, v]) => k !== 'sort' && k !== 'type' && v).length, [filters]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of initialProjects) c[p.type] = (c[p.type] ?? 0) + 1;
    return c;
  }, [initialProjects]);
  const atBase = JSON.stringify({ ...filters, type: '' }) === base.current;

  useEffect(() => {
    if (JSON.stringify({ ...filters, type: '' }) === base.current) {
      setProjects(initialProjects.filter((p) => !filters.type || p.type === filters.type));
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      const qs = new URLSearchParams(Object.entries({ ...filters, limit: String(limit) }).filter(([, v]) => v) as [string, string][]);
      try {
        qs.set('lang', lang);
        const res = await fetch(`/api/v1/projects?${qs}`, { signal: ctrl.signal });
        if (res.ok) setProjects(await res.json());
      } catch {
        // aborted or offline: keep current results
      } finally {
        setLoading(false);
      }
    }, filters.q ? 250 : 0);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [filters, limit, initialProjects, lang]);

  return (
    <div>
      {/* The two kinds of offer */}
      <div role="tablist" aria-label={t('Type of offer')} className="mb-4 grid gap-3 sm:grid-cols-2">
        {DEAL_TYPES.map((d) => {
          const on = filters.type === d.value;
          const color = DEAL_COLORS[d.value];
          return (
            <button
              key={d.value}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => set({ type: d.value })}
              className={cn(
                'relative overflow-hidden rounded-[22px] border p-5 text-left transition-all',
                on ? 'border-transparent bg-[hsl(var(--lux-ink-2))] shadow-[0_20px_50px_-25px_var(--tab-glow)]' : 'hairline bg-[hsl(var(--lux-ink-2)/0.5)] opacity-75 hover:opacity-100'
              )}
              style={{ ['--tab-glow' as string]: color, ...(on ? { boxShadow: `inset 0 0 0 2px ${color}` } : {}) }}
            >
              <span className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5 text-lg font-extrabold">
                  <span className="h-3 w-3 rounded-full" style={{ background: color }} aria-hidden />
                  {t(d.label)}
                </span>
                {atBase && <span className="tnum rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold">{counts[d.value] ?? 0}</span>}
              </span>
              <span className="mt-1.5 block text-sm text-[hsl(var(--lux-muted))]">{t(d.blurb)}</span>
            </button>
          );
        })}
      </div>

      {/* Filter bar */}
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <span className="sr-only">{t('Search projects')}</span>
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[hsl(var(--lux-faint))]" />
            <input
              value={filters.q}
              onChange={(e) => set({ q: e.target.value })}
              placeholder={t('Search by company, sector or country')}
              className="field w-full !pl-10"
            />
          </label>
          <div className="lg:hidden">
            <button type="button" onClick={() => setShowMore((v) => !v)} className="chip" aria-expanded={showMore}>
              <SlidersHorizontal size={14} /> {t('More filters')}
            </button>
          </div>
        </div>

        <div className={cn('mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4', !showMore && 'hidden lg:grid')}>
          <select aria-label={t('Stage')} value={filters.stage} onChange={(e) => set({ stage: e.target.value })} className="field">
            <option value="">{t('Any stage')}</option>
            {facets.stages.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
          <select aria-label={t('Country')} value={filters.country} onChange={(e) => set({ country: e.target.value })} className="field">
            <option value="">{t('Any country')}</option>
            {facets.countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label={t('Risk level')} value={filters.risk} onChange={(e) => set({ risk: e.target.value })} className="field">
            <option value="">{t('Any risk level')}</option>
            {RISK_LEVELS.map((r) => <option key={r} value={r}>{t(RISK_META[r].label)}</option>)}
          </select>
          <select aria-label={t('Sort by')} value={filters.sort} onChange={(e) => set({ sort: e.target.value })} className="field">
            {SORTS.map((s) => <option key={s.value} value={s.value}>{t('Sort')}: {t(s.label)}</option>)}
          </select>
        </div>

        <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('Sector')}>
          <button type="button" className="chip" aria-pressed={!filters.sector} onClick={() => set({ sector: '' })}>{t('All sectors')}</button>
          {SECTOR_FILTERS.map((s) => (
            <button key={s.value} type="button" className="chip" aria-pressed={filters.sector === s.value} onClick={() => set({ sector: filters.sector === s.value ? '' : s.value })}>
              {t(s.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between text-sm">
        <p className="text-[hsl(var(--lux-muted))]" aria-live="polite">
          {loading ? <Loader2 size={14} className="inline animate-spin" /> : <strong className="text-white">{projects.length}</strong>}{' '}
          {projects.length === 1 ? t('opportunity') : t('opportunities')}
        </p>
        {active > 0 && (
          <button type="button" onClick={() => onFiltersChange({ ...EMPTY_FILTERS, type: filters.type, sort: filters.sort })} className="inline-flex items-center gap-1 font-semibold text-[#d9c99f] hover:underline">
            <X size={14} /> {active > 1 ? t('Clear {n} filters', { n: active }) : t('Clear 1 filter')}
          </button>
        )}
      </div>

      {projects.length === 0 && !loading ? (
        <div className="panel mt-4 p-12 text-center">
          <p className="font-display text-2xl">{t('No matches yet.')}</p>
          <p className="mt-2 text-[hsl(var(--lux-muted))]">{t('Try the other tab, a different sector, or clear your filters.')}</p>
        </div>
      ) : (
        <>
          <div
            className={cn(
              'mt-4 transition-opacity',
              mobileCarousel
                ? '-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-3 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3'
                : 'grid gap-5 sm:grid-cols-2 xl:grid-cols-3',
              loading && 'opacity-60'
            )}
          >
            {projects.map((p) => (
              <div key={p.id} className={mobileCarousel ? 'w-[86%] shrink-0 snap-start sm:w-auto' : undefined}>
                <ProjectCard project={p} />
              </div>
            ))}
          </div>
          {mobileCarousel && projects.length > 1 && (
            <p className="mt-3 flex items-center justify-between text-sm text-[hsl(var(--lux-muted))] sm:hidden">
              <span>{t('Swipe to see more')}</span>
              <Link href={`/projects?type=${filters.type}`} className="font-semibold text-[#d9c99f]">{t('See all {n}', { n: projects.length })} →</Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}
