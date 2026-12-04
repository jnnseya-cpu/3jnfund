import type { Metadata } from 'next';
import { LuxNav } from '@/components/landing/nav';
import { LuxFooter, SectionHeading } from '@/components/landing/sections';
import { MarketPageClient } from '@/components/landing/market-page-client';
import { Concierge } from '@/components/concierge';
import { backendGet } from '@/lib/backend';
import type { Project } from '@3jn/shared/types';
import { getLang, getT } from '@/lib/i18n-server';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/projects' },
    title: t('Investment opportunities | 3JN Fund'),
    description: t('Browse equity share and royalty / revenue-share crowdfunding deals. Filter by sector, stage, risk and country.'),
  };
}

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function ProjectsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const t = await getT();
  const initial = { sector: sp.sector ?? '', type: sp.type === 'Royalty' ? 'Royalty' : 'Equity', stage: sp.stage ?? '', country: sp.country ?? '', q: sp.q ?? '', risk: sp.risk ?? '' };
  let projects: Project[] = [];
  let facets = { countries: [] as string[], stages: [] as string[] };
  try {
    const query = new URLSearchParams({ ...Object.fromEntries(Object.entries({ ...initial, type: '' }).filter(([, v]) => v)), limit: '100' });
    const [list, f] = await Promise.all([backendGet<Project[]>(`/v1/projects?${query}&lang=${await getLang()}`), backendGet<typeof facets>('/v1/projects/facets')]);
    projects = list ?? [];
    if (f) facets = f;
  } catch (e) {
    console.error('[projects] could not load', e);
  }
  return (
    <div className="lux min-h-screen">
      <LuxNav />
      <main className="glow relative pb-24 pt-32">
        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 lg:px-10">
          <SectionHeading eyebrow={t('Opportunities')} title={<>{t('Every open')} <span className="text-grad">{t('deal.')}</span></>} intro={t('Own shares, or earn a share of revenue. Every deal is reviewed and risk-rated by AI before it lists, and you get a full refund if a raise falls short. Capital at risk.')} />
          <div className="mt-10">
            <MarketPageClient projects={projects} facets={facets} initial={initial} />
          </div>
        </div>
      </main>
      <LuxFooter />
      <Concierge />
    </div>
  );
}
