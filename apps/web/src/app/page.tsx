import { getLang } from '@/lib/i18n-server';
import { LuxNav } from '@/components/landing/nav';
import { LuxFooter } from '@/components/landing/sections';
import { LandingClient } from '@/components/landing/landing-client';
import { Concierge } from '@/components/concierge';
import { backendGet } from '@/lib/backend';
import type { Metadata } from 'next';
import type { Project } from '@3jn/shared/types';
import { JsonLd, organizationLd, websiteLd } from '@/components/seo/json-ld';

type Stats = Parameters<typeof LandingClient>[0]['stats'];
type Facets = { countries: string[]; stages: string[] };

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { alternates: { canonical: '/' } };

async function load() {
  try {
    const [projects, stats, facets] = await Promise.all([
      backendGet<Project[]>(`/v1/projects?limit=60&lang=${await getLang()}`),
      backendGet<NonNullable<Stats>>('/v1/projects/stats'),
      backendGet<Facets>('/v1/projects/facets'),
    ]);
    return { projects: projects ?? [], stats: stats ?? null, facets: facets ?? { countries: [], stages: [] } };
  } catch (e) {
    // The landing page must still render if the database is unavailable.
    console.error('[landing] could not load marketplace data', e);
    return { projects: [] as Project[], stats: null, facets: { countries: [], stages: [] } };
  }
}

export default async function LandingPage() {
  const data = await load();
  return (
    <div className="lux min-h-screen">
      <JsonLd data={[organizationLd(), websiteLd()]} />
      <LuxNav />
      <main>
        <LandingClient {...data} />
      </main>
      <LuxFooter />
      <Concierge />
    </div>
  );
}
