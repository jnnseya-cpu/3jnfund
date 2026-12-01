import { route, json } from '@3jn/backend/http';
import { getRates } from '@3jn/backend/fx';

export const dynamic = 'force-dynamic';

/** Public: units of each supported currency per 1 USD, for showing local equivalents. */
export const GET = route(async () => json(await getRates(), { headers: { 'Cache-Control': 'public, max-age=300' } }));
