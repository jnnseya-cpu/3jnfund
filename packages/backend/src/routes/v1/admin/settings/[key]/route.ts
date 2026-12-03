import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ key: string }> };

const ALLOWED = ['billing'];

async function keyFrom(params: Ctx['params']) {
  const { key } = await params;
  if (!ALLOWED.includes(key)) throw new ApiError(404, 'Unknown setting.');
  return key;
}

export const GET = route<Ctx>(async (_req, { params }) => {
  await requireRole('ADMIN', 'ACCOUNTING_OPERATOR');
  const key = await keyFrom(params);
  const [row] = await getDb().select().from(schema.settings).where(eq(schema.settings.key, key));
  return json({ value: row?.value ?? null, updatedAt: row?.updatedAt ?? null });
});

export const PUT = route<Ctx>(async (req, { params }) => {
  const admin = await requireRole('ADMIN');
  const key = await keyFrom(params);
  const { data } = await readJson(req, z.object({ data: z.record(z.string(), z.unknown()) }));
  await getDb()
    .insert(schema.settings)
    .values({ key, value: data, updatedBy: admin.id })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: data, updatedBy: admin.id, updatedAt: new Date() } });
  await audit({ actorId: admin.id, action: 'settings.update', entityType: 'settings', entityId: key, details: data });
  return json({ ok: true });
});
