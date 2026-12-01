import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { paymentMode, createCheckout } from '@3jn/backend/payments';
import { confirmRoyaltyFunding, periodView } from '@3jn/backend/royalty';

type Ctx = { params: Promise<{ id: string }> };

/** The founder pays an approved period's entitlements. Investors are paid as soon as the money arrives. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  rateLimit(`royalty-pay:${owner.id}`, 20, 60 * 60_000);
  const { id } = await params;
  const db = getDb();
  const [row] = await db
    .select({ period: schema.royaltyPeriods, project: schema.projects })
    .from(schema.royaltyPeriods)
    .innerJoin(schema.projects, eq(schema.royaltyPeriods.projectId, schema.projects.id))
    .where(and(eq(schema.royaltyPeriods.id, id), eq(schema.projects.ownerId, owner.id)));
  if (!row) throw new ApiError(404, 'Period not found.', 'NOT_FOUND');
  const { period, project } = row;
  if (period.status !== 'PAYABLE') throw new ApiError(409, period.status === 'PAYING' || period.status === 'SETTLED' ? 'This period is already paid.' : 'This period is not approved for payment yet.', 'NOT_PAYABLE');

  const mode = paymentMode();
  if (mode === 'simulated') {
    await confirmRoyaltyFunding(period.id, `SIMULATED-ROYALTY-${period.id}`);
    const [updated] = await db.select().from(schema.royaltyPeriods).where(eq(schema.royaltyPeriods.id, period.id));
    return json({ period: periodView(updated), simulated: true });
  }
  const session = await createCheckout({
    req,
    kind: 'royalty',
    refId: period.id,
    userEmail: owner.email,
    currency: period.currency,
    lines: [{ name: `${project.title}: revenue-share payment, period ${period.index + 1}`, amount: Number(period.fundingMinor) / 100 }],
    successPath: '/dashboard/royalties?paid=1',
    cancelPath: '/dashboard/royalties',
  });
  await db.update(schema.royaltyPeriods).set({ paymentReference: session.id }).where(eq(schema.royaltyPeriods.id, period.id));
  return json({ checkoutUrl: session.url });
});
