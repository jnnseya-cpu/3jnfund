import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';

const body = z.object({ status: z.enum(['open', 'resolved', 'ignored']) });

/** Marks an error resolved (it reopens if it happens again), ignored, or open again. */
export const PATCH = route(async (req, { params }) => {
  const admin = await requireRole('ADMIN', 'SUPER_ADMIN');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Error not found.', 'NOT_FOUND');
  const { status } = await readJson(req, body);
  const [row] = await getDb()
    .update(schema.errorEvents)
    .set({ status, ...(status === 'open' ? { reportedAt: null } : {}) })
    .where(eq(schema.errorEvents.id, id))
    .returning();
  if (!row) throw new ApiError(404, 'Error not found.', 'NOT_FOUND');
  await audit({ actorId: admin.id, action: `errors.${status}`, entityType: 'error_event', entityId: row.id });
  return json({ error: row });
});
