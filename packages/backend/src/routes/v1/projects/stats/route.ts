import { route, json } from '@3jn/backend/http';
import { marketplaceStats } from '@3jn/backend/marketplace';

export const dynamic = 'force-dynamic';

/** Live marketplace totals and breakdowns by sector, deal type and stage. */
export const GET = route(async () => json(await marketplaceStats(), { headers: { 'Cache-Control': 'public, max-age=60' } }));
