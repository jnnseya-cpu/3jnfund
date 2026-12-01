import { route, json } from '@3jn/backend/http';
import { marketplaceFacets } from '@3jn/backend/marketplace';

export const dynamic = 'force-dynamic';

/** Filter options present in the live marketplace. */
export const GET = route(async () => json(await marketplaceFacets()));
