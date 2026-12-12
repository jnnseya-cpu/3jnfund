import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, ApiError, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { z } from 'zod';
import { resolveMethod, createCheckout } from '@3jn/backend/payments';
import { providerFeeLine } from '@3jn/backend/payment-fees';
import { getStripe } from '@3jn/backend/stripe';
import { confirmRoyaltyFunding, periodView } from '@3jn/backend/royalty';

type Ctx = { params: Promise<{ id: string }> };

/** The founder pays an approved period's entitlements. Investors are paid as soon as the money arrives. */
export const POST = route<Ctx>(async (req, { params }) => {
  const owner = await requireRole('PROJECT_OWNER');
  await rateLimit(`royalty-pay:${owner.id}`, 20, 60 * 60_000);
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

  // The body is optional: { method } chooses card or mobile money.
  const method = req.headers.get('content-length') === '0' || !req.headers.get('content-type')?.includes('json')
    ? undefined
    : (await readJson(req, z.object({ method: z.enum(['card', 'bitripay', 'koda']).optional() }).passthrough())).method;
  const mode = resolveMethod(method);
  if (mode === 'simulated') {
    await confirmRoyaltyFunding(period.id, `SIMULATED-ROYALTY-${period.id}`);
    const [updated] = await db.select().from(schema.royaltyPeriods).where(eq(schema.royaltyPeriods.id, period.id));
    return json({ period: periodView(updated), simulated: true });
  }
  // A card checkout already open for this period is reused (or closed first), so a double click or a second tab
  // can never take the payment twice.
  if (period.paymentReference?.startsWith('cs_')) {
    const stripe = getStripe();
    const previous = await stripe.checkout.sessions.retrieve(period.paymentReference).catch(() => null);
    if (previous?.status === 'open') {
      if (mode === 'card' && previous.url) return json({ checkoutUrl: previous.url });
      await stripe.checkout.sessions.expire(previous.id).catch(() => undefined);
    } else if (previous?.status === 'complete') {
      throw new ApiError(409, 'This period is already paid. It may take a minute to show.', 'NOT_PAYABLE');
    }
  }
  // Investors receive the full amount; the founder pays the provider's fee on top.
  const due = Number(period.fundingMinor) / 100;
  const provider = await providerFeeLine(mode, due);
  const session = await createCheckout({
    req,
    kind: 'royalty',
    refId: period.id,
    userEmail: owner.email,
    currency: period.currency,
    lines: [{ name: `${project.title}: revenue-share payment, period ${period.index + 1}`, amount: due }, { name: provider.name, amount: provider.amount }],
    successPath: '/dashboard/royalties?paid=1',
    cancelPath: '/dashboard/royalties',
    method: mode,
    userId: owner.id,
  });
  await db.update(schema.royaltyPeriods).set({ paymentReference: session.id }).where(eq(schema.royaltyPeriods.id, period.id));
  return json({ checkoutUrl: session.url });
});
