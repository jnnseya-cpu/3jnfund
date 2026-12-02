'use client';

import { useState } from 'react';
import type { Project } from '@3jn/shared/types';
import type { MarketplaceStats } from '@3jn/shared/marketplace';
import { LuxHero } from './hero';
import { Marketplace, EMPTY_FILTERS, type MarketFilters } from './marketplace';
import { LuxInsights, LuxHowItWorks, LuxAudiences, LuxProtection, LuxClosing, SectionHeading } from './sections';
import { useT } from '@/lib/i18n';

export function LandingClient({
  projects,
  stats,
  facets,
}: {
  projects: Project[];
  stats: MarketplaceStats | null;
  facets: { countries: string[]; stages: string[] };
}) {
  const t = useT();
  const [filters, setFilters] = useState<MarketFilters>(EMPTY_FILTERS);
  const hasDeals = projects.length > 0;

  const pickSector = (sector: string) => {
    setFilters((f) => ({ ...f, sector }));
    document.getElementById('opportunities')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <LuxHero stats={stats} />

      <section id="opportunities" className="glow relative scroll-mt-20 border-t hairline py-24 lg:py-28">
        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 lg:px-10">
          <SectionHeading
            eyebrow={t('Open opportunities')}
            title={<>{t('Pick your next')} <span className="text-grad">{t('investment.')}</span></>}
            intro={t('Two ways in: own shares in the company, or earn a share of its revenue. Every deal is reviewed and risk-rated by AI before it lists.')}
          />
          <div className="mt-10">
            {hasDeals ? (
              <Marketplace initialProjects={projects} facets={facets} filters={filters} onFiltersChange={setFilters} mobileCarousel />
            ) : (
              <div className="panel p-12 text-center">
                <p className="font-display text-3xl">{t('The first deals are being reviewed.')}</p>
                <p className="mx-auto mt-3 max-w-lg text-[hsl(var(--lux-muted))]">{t('Create a free account and we will tell you the moment new opportunities open.')}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {stats && hasDeals && <LuxInsights stats={stats} onSector={pickSector} selectedSector={filters.sector} />}
      <LuxHowItWorks />
      <LuxAudiences />
      <LuxProtection />
      <LuxClosing />
    </>
  );
}
