import { z } from 'zod';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { fileUrl } from '@3jn/backend/files';
import { createRequest, payoutBlockers } from '@3jn/backend/documents';
import { DOC_KINDS } from '@3jn/shared/documents';

export const dynamic = 'force-dynamic';
const STAFF = ['ADMIN', 'COMPLIANCE_OFFICER'] as const;

/** Every document request (newest first, waiting-for-review on top) and signing progress per funded raise. */
export const GET = route(async (req) => {
  await requireRole(...STAFF);
  const db = getDb();
  const status = new URL(req.url).searchParams.get('status');
  const u = alias(schema.users, 'u');
  const requests = await db
    .select({ r: schema.documentRequests, userName: u.name, userEmail: u.email, project: schema.projects.title })
    .from(schema.documentRequests)
    .innerJoin(u, eq(schema.documentRequests.userId, u.id))
    .leftJoin(schema.projects, eq(schema.documentRequests.projectId, schema.projects.id))
    .where(status ? eq(schema.documentRequests.status, status) : undefined)
    .orderBy(sql`case when ${schema.documentRequests.status} = 'SUBMITTED' then 0 else 1 end`, desc(schema.documentRequests.updatedAt))
    .limit(300);

  const raises = await db
    .select({
      projectId: schema.agreements.projectId,
      title: schema.projects.title,
      total: sql<number>`count(*)::int`,
      signed: sql<number>`count(*) filter (where ${schema.agreements.status} = 'SIGNED')::int`,
      issuerSigned: sql<boolean>`bool_or(${schema.agreements.key} like 'issuer:%' and ${schema.agreements.status} = 'SIGNED')`,
      payoutStatus: sql<string | null>`max(${schema.payouts.status})`,
    })
    .from(schema.agreements)
    .innerJoin(schema.projects, eq(schema.agreements.projectId, schema.projects.id))
    .leftJoin(schema.payouts, eq(schema.payouts.projectId, schema.agreements.projectId))
    .where(inArray(schema.agreements.status, ['PENDING_SIGNATURE', 'SIGNED']))
    .groupBy(schema.agreements.projectId, schema.projects.title)
    .orderBy(desc(sql`max(${schema.agreements.createdAt})`))
    .limit(100);

  const withBlockers = await Promise.all(raises.map(async (r) => ({ ...r, blockers: await payoutBlockers(r.projectId) })));

  return json({
    requests: requests.map(({ r, userName, userEmail, project }) => ({
      ...r,
      userName,
      userEmail,
      project,
      files: r.fileIds.map((id) => ({ id, url: fileUrl(id) })),
    })),
    raises: withBlockers,
  });
});

const body = z
  .object({
    email: z.string().email().optional(),
    userId: z.string().uuid().optional(),
    projectId: z.string().uuid().nullable().optional(),
    kind: z.enum(DOC_KINDS.map((d) => d.value) as [string, ...string[]]),
    title: z.string().max(200).optional(),
    message: z.string().max(2000).optional(),
    required: z.boolean().optional(),
    dueInDays: z.number().int().min(1).max(90).optional(),
  })
  .refine((b) => b.email || b.userId, { message: 'Choose who to ask: an email or a user.' });

/** Ask a user (by email or id) for a document. */
export const POST = route(async (req) => {
  const staff = await requireRole(...STAFF);
  const input = await readJson(req, body);
  let userId = input.userId;
  if (!userId) {
    const [u] = await getDb().select({ id: schema.users.id }).from(schema.users).where(eq(sql`lower(${schema.users.email})`, input.email!.toLowerCase()));
    userId = u?.id;
  }
  if (!userId) throw new ApiError(404, 'No account uses that email.', 'NOT_FOUND');
  const request = await createRequest(staff.id, { ...input, userId, kind: input.kind as never });
  return json({ request }, 201);
});
