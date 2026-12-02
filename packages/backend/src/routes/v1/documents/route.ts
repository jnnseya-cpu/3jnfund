import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { fileUrl } from '@3jn/backend/files';

export const dynamic = 'force-dynamic';

/** The signed-in user's document requests and agreements. */
export const GET = route(async () => {
  const user = await requireUser();
  const db = getDb();
  const [requests, agreements] = await Promise.all([
    db
      .select({ r: schema.documentRequests, project: schema.projects.title })
      .from(schema.documentRequests)
      .leftJoin(schema.projects, eq(schema.documentRequests.projectId, schema.projects.id))
      .where(eq(schema.documentRequests.userId, user.id))
      .orderBy(desc(schema.documentRequests.createdAt)),
    db
      .select({
        id: schema.agreements.id,
        kind: schema.agreements.kind,
        title: schema.agreements.title,
        status: schema.agreements.status,
        signedAt: schema.agreements.signedAt,
        createdAt: schema.agreements.createdAt,
        project: schema.projects.title,
      })
      .from(schema.agreements)
      .innerJoin(schema.projects, eq(schema.agreements.projectId, schema.projects.id))
      .where(eq(schema.agreements.partyId, user.id))
      .orderBy(desc(schema.agreements.createdAt)),
  ]);
  return json({
    requests: requests
      .filter(({ r }) => r.status !== 'CANCELLED')
      .map(({ r, project }) => ({
        id: r.id,
        kind: r.kind,
        title: r.title,
        message: r.message,
        required: r.required,
        status: r.status,
        project,
        dueAt: r.dueAt,
        reviewNote: r.reviewNote,
        files: r.fileIds.map((id) => ({ id, url: fileUrl(id) })),
        submittedAt: r.submittedAt,
      })),
    agreements,
  });
});
