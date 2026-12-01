import { LuxNav } from '@/components/landing/nav';
import { LuxFooter } from '@/components/landing/sections';
import { LandingClient } from '@/components/landing/landing-client';
import { Concierge } from '@/components/concierge';
import { listProjects, marketplaceStats, marketplaceFacets } from '@3jn/backend/marketplace';
import type { Project } from '@3jn/shared/types';

export const dynamic = 'force-dynamic';

async function load() {
  try {
    const [projects, stats, facets] = await Promise.all([listProjects({ limit: 60 }), marketplaceStats(), marketplaceFacets()]);
    return { projects: projects as unknown as Project[], stats, facets };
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
      <LuxNav />
      <main>
        <LandingClient {...data} />
      </main>
      <LuxFooter />
      <Concierge />
    </div>
  );
}
