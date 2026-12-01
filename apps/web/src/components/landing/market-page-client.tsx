'use client';

import { useState } from 'react';
import type { Project } from '@3jn/shared/types';
import { Marketplace, EMPTY_FILTERS, type MarketFilters } from './marketplace';

export function MarketPageClient({ projects, facets, initial }: { projects: Project[]; facets: { countries: string[]; stages: string[] }; initial?: Partial<MarketFilters> }) {
  const [filters, setFilters] = useState<MarketFilters>({ ...EMPTY_FILTERS, ...initial });
  return <Marketplace initialProjects={projects} facets={facets} filters={filters} onFiltersChange={setFilters} limit={100} />;
}
