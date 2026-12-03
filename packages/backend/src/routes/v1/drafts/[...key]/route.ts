import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ key: string[] }> };

const MAX_BYTES = 512 * 1024;
const KEEP_VERSIONS = 25;

function draftKey(parts: string[]) {
  const key = parts.join('/');
  if (!/^[A-Za-z0-9_\-/]{1,200}$/.test(key)) throw new ApiError(400, 'Invalid draft key.');
  return key;
}

export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const key = draftKey((await params).key);
  const [row] = await getDb()
    .select()
    .from(schema.drafts)
    .where(and(eq(schema.drafts.userId, user.id), eq(schema.drafts.key, key)));
  return json({ data: row?.data ?? null, updatedAt: row?.updatedAt ?? null });
});

const body = z.object({ data: z.unknown(), summary: z.string().max(500).optional() });

export const PUT = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  await rateLimit(`draft:${user.id}`, 120, 60_000);
  const key = draftKey((await params).key);
  const raw = await req.text();
  if (raw.length > MAX_BYTES) throw new ApiError(413, 'Draft is too large.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'Request body must be valid JSON.');
  }
  const input = body.parse(parsed);
  const data = (input.data ?? null) as object;

  const db = getDb();
  const saved = await db.transaction(async (tx) => {
    const [draft] = await tx
      .insert(schema.drafts)
      .values({ userId: user.id, key, data })
      .onConflictDoUpdate({
        target: [schema.drafts.userId, schema.drafts.key],
        set: { data, updatedAt: sql`now()` },
      })
      .returning();
    await tx.insert(schema.draftVersions).values({ draftId: draft.id, data, summary: input.summary ?? null });
    // Keep only the most recent versions.
    const old = await tx
      .select({ id: schema.draftVersions.id })
      .from(schema.draftVersions)
      .where(eq(schema.draftVersions.draftId, draft.id))
      .orderBy(desc(schema.draftVersions.createdAt))
      .offset(KEEP_VERSIONS);
    for (const o of old) await tx.delete(schema.draftVersions).where(eq(schema.draftVersions.id, o.id));
    return draft;
  });
  return json({ ok: true, updatedAt: saved.updatedAt });
});
