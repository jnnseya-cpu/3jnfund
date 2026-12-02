import { z } from 'zod';
import { route, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { ownRaisePack } from '@3jn/backend/partners/nichefinder';

export const dynamic = 'force-dynamic';

/** The founder downloads their raise pack (JSON) to take to Niche Finder or anywhere else. */
export const GET = route(async (req) => {
  const user = await requireUser();
  const projectId = new URL(req.url).searchParams.get('projectId') ?? '';
  if (!z.string().uuid().safeParse(projectId).success) throw new ApiError(400, 'Choose a raise.');
  const pack = await ownRaisePack(user.id, projectId);
  const name = `${pack.business.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'raise'}-raise-pack.json`;
  return new Response(JSON.stringify(pack, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' },
  });
});
