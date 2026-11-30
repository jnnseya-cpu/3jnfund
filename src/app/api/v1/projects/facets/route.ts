import { route, json } from '@/server/http';
import { marketplaceFacets } from '@/server/marketplace';

export const dynamic = 'force-dynamic';

/** Filter options present in the live marketplace. */
export const GET = route(async () => json(await marketplaceFacets()));
