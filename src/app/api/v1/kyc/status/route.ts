import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { route, json } from '@/server/http';
import { requireUser } from '@/server/auth';
import { toPublicKyc } from '@/server/kyc';

export const dynamic = 'force-dynamic';

/** The signed-in user's latest verification application, or NOT_STARTED. */
export const GET = route(async () => {
  const user = await requireUser();
  const [k] = await getDb()
    .select()
    .from(schema.kycApplications)
    .where(eq(schema.kycApplications.userId, user.id))
    .orderBy(desc(schema.kycApplications.createdAt))
    .limit(1);
  return json(k ? toPublicKyc(k, user) : { status: 'NOT_STARTED', userId: user.id });
});
