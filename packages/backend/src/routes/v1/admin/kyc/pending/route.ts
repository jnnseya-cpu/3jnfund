import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicKyc } from '@3jn/backend/kyc';
import { plaidEnabled } from '@3jn/backend/plaid';
import { toPublicBankLink } from '@3jn/backend/bank';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const rows = await getDb()
    .select({ k: schema.kycApplications, role: schema.users.role, email: schema.users.email, name: schema.users.name })
    .from(schema.kycApplications)
    .innerJoin(schema.users, eq(schema.kycApplications.userId, schema.users.id))
    .where(eq(schema.kycApplications.status, 'SUBMITTED'))
    .orderBy(asc(schema.kycApplications.createdAt));
  // With Plaid on, staff also see each applicant's linked banks and whether the holder name matched.
  const links =
    plaidEnabled() && rows.length
      ? await getDb()
          .select()
          .from(schema.bankLinks)
          .where(and(inArray(schema.bankLinks.userId, rows.map((r) => r.k.userId)), ne(schema.bankLinks.status, 'REVOKED')))
      : [];
  return json({
    applications: rows.map((r) => ({
      ...toPublicKyc(r.k, r),
      bankLinks: links.filter((l) => l.userId === r.k.userId).map(toPublicBankLink),
    })),
  });
});
