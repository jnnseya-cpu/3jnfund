import { route, json } from '@/server/http';
import { marketplaceStats } from '@/server/marketplace';

export const dynamic = 'force-dynamic';

/** Live marketplace totals and breakdowns by sector, deal type and stage. */
export const GET = route(async () => json(await marketplaceStats(), { headers: { 'Cache-Control': 'public, max-age=60' } }));
