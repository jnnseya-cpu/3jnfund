import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, clientIp, ApiError } from '@3jn/backend/http';
import { getCurrentUser } from '@3jn/backend/auth';
import { shareSource } from '@3jn/shared/promotion';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ slug: string }> };

const body = z.object({ source: z.string().max(40).optional() });

/**
 * Counts one visit to a public raise page, by the share channel it came from. A visitor is counted at most once
 * per raise every 30 minutes, and the founder's own visits are not counted. Never fails the page: anything that
 * cannot be counted is simply skipped.
 */
export const POST = route<Ctx>(async (req, { params }) => {
  const { slug } = await params;
  const input = await readJson(req, body);
  const source = shareSource(input.source);
  const ip = clientIp(req);
  if (!ip) return json({ counted: false });
  try {
    await rateLimit(`visit:${slug}:${ip}`, 1, 30 * 60_000);
  } catch (e) {
    if (e instanceof ApiError) return json({ counted: false });
    throw e;
  }
  const db = getDb();
  const p = schema.projects;
  const [project] = await db
    .select({ id: p.id, ownerId: p.ownerId })
    .from(p)
    .where(and(eq(p.slug, slug), inArray(p.status, ['LIVE', 'FUNDED', 'CLOSED']), isNull(p.withdrawnAt), isNull(p.hiddenAt)))
    .limit(1);
  if (!project) return json({ counted: false });
  const user = await getCurrentUser();
  if (user?.id === project.ownerId) return json({ counted: false });
  const day = new Date().toISOString().slice(0, 10);
  await db
    .insert(schema.raiseVisits)
    .values({ projectId: project.id, source, day, visits: 1 })
    .onConflictDoUpdate({ target: [schema.raiseVisits.projectId, schema.raiseVisits.source, schema.raiseVisits.day], set: { visits: sql`${schema.raiseVisits.visits} + 1` } });
  return json({ counted: true });
});
