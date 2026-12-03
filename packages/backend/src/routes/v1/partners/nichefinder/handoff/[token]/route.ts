import { route, json, rateLimitIp } from '@3jn/backend/http';
import { readHandoff } from '@3jn/backend/partners/nichefinder';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ token: string }> };

/** Niche Finder's server fetches a founder's raise (Authorization: Bearer NICHEFINDER_API_KEY). */
export const GET = route<Ctx>(async (req, { params }) => {
  await rateLimitIp(req, 'nichefinder-read', 120, 60 * 60_000);
  const { token } = await params;
  return json(await readHandoff(req.headers.get('authorization'), token), { headers: { 'Cache-Control': 'no-store' } });
});
