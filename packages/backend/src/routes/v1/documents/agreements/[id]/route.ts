import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { requireUser, isStaff } from '@3jn/backend/auth';

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = 'force-dynamic';

/** One agreement with its full text and signature record (its party, or staff). */
export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Agreement not found.', 'NOT_FOUND');
  const [a] = await getDb()
    .select({ a: schema.agreements, project: schema.projects.title, slug: schema.projects.slug })
    .from(schema.agreements)
    .innerJoin(schema.projects, eq(schema.agreements.projectId, schema.projects.id))
    .where(eq(schema.agreements.id, id));
  if (!a || (a.a.partyId !== user.id && !isStaff(user))) throw new ApiError(404, 'Agreement not found.', 'NOT_FOUND');
  const { signerIp, signerUserAgent, ...rest } = a.a;
  return json({
    agreement: { ...rest, project: a.project, slug: a.slug, mine: a.a.partyId === user.id, ...(isStaff(user) ? { signerIp, signerUserAgent } : {}) },
  });
});
