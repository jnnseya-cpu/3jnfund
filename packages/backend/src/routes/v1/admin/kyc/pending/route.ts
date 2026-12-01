import { asc, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicKyc } from '@3jn/backend/kyc';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const rows = await getDb()
    .select({ k: schema.kycApplications, role: schema.users.role, email: schema.users.email, name: schema.users.name })
    .from(schema.kycApplications)
    .innerJoin(schema.users, eq(schema.kycApplications.userId, schema.users.id))
    .where(eq(schema.kycApplications.status, 'SUBMITTED'))
    .orderBy(asc(schema.kycApplications.createdAt));
  return json({ applications: rows.map((r) => toPublicKyc(r.k, r)) });
});
