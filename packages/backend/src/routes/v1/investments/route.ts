import { assertInvestmentsOpen } from '@3jn/backend/platform';
import { z } from 'zod';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { EQUITY_RULES, equityStakeFor, maxInvestmentFor } from '@3jn/shared/deal-terms';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser, hasStaffRole } from '@3jn/backend/auth';
import { investorFeeFor } from '@3jn/backend/projects';
import { shareSource } from '@3jn/shared/promotion';
import { resolveMethod, createCheckout, confirmInvestment } from '@3jn/backend/payments';
import { audit } from '@3jn/backend/audit';
import { providerFeeLine } from '@3jn/backend/payment-fees';
import { assertEmailConfirmed } from '@3jn/backend/email-verify';

const body = z.object({
  projectId: z.string().uuid(),
  amount: z.coerce.number().int('Enter a whole amount.').positive('Enter an amount greater than zero.').max(1e10),
  acceptRisk: z.literal(true, { message: 'Please confirm you have read the risk warning.' }),
  /** card (Stripe), bitripay or koda; defaults to the first available. */
  method: z.enum(['card', 'bitripay', 'koda']).optional(),
  /** The share channel that brought the investor to the raise (utm_source), for the founder's channel figures. */
  source: z.string().max(40).optional(),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  await rateLimit(`invest:${user.id}`, 20, 60 * 60_000);
  await assertInvestmentsOpen();
  const input = await readJson(req, body);

  if (hasStaffRole(user)) throw new ApiError(403, 'Staff accounts cannot invest.', 'FORBIDDEN');
  if (user.kycStatus !== 'APPROVED') {
    throw new ApiError(403, 'Please complete identity verification before investing.', 'KYC_REQUIRED');
  }
  await assertEmailConfirmed(user.id, 'invest');

  const db = getDb();
  const mode = resolveMethod(input.method); // Throws a clear 503 if payments are not set up.
  const fee = investorFeeFor(input.amount);

  // Checks and the new investment happen under a lock on the raise, so investments made at the same moment cannot
  // together pass the target, the founder's maximum or the per-investor caps.
  const { project, inv } = await db.transaction(async (tx) => {
    const [project] = await tx.select().from(schema.projects).where(eq(schema.projects.id, input.projectId)).for('update');
    if (!project || project.status !== 'LIVE' || project.outcome) throw new ApiError(400, 'This project is not open for investment.', 'NOT_OPEN');
    if (project.ownerId === user.id) throw new ApiError(400, 'You cannot invest in your own project.');
    if (project.endDate && project.endDate < new Date()) throw new ApiError(400, 'This raise has closed.', 'CLOSED');

    // Checkouts still open count as taken until they are paid or expire.
    const [open] = await tx
      .select({ amount: sql<number>`coalesce(sum(${schema.investments.amount}), 0)::float` })
      .from(schema.investments)
      .where(and(eq(schema.investments.projectId, project.id), eq(schema.investments.status, 'PAYMENT_PENDING')));
    const remaining = Math.max(0, project.fundingTarget - project.raisedAmount - Number(open?.amount ?? 0));
    if (input.amount > remaining) {
      throw new ApiError(400, remaining > 0 ? `Only ${remaining.toLocaleString()} ${project.currency} is left in this raise.` : 'This raise is fully taken for now. Places may free up if open payments are not completed.', 'OVER_TARGET');
    }
    // The last few dollars of a raise can always be taken, even below the usual minimum, so a raise can complete.
    if (project.minimumInvestmentAmount && input.amount < project.minimumInvestmentAmount && input.amount !== remaining) {
      throw new ApiError(400, `The minimum investment is ${project.minimumInvestmentAmount.toLocaleString()} ${project.currency}.`, 'BELOW_MIN');
    }

    // Concentration limits (spec): one person may hold at most 2.5% of an equity issuer,
    // or 2.5/49 of a royalty payout pool. Counts paid and in-flight investments.
    const [held] = await tx
      .select({ amount: sql<number>`coalesce(sum(${schema.investments.amount}), 0)::float` })
      .from(schema.investments)
      .where(and(eq(schema.investments.investorId, user.id), eq(schema.investments.projectId, project.id), inArray(schema.investments.status, ['PAID', 'PAYMENT_PENDING', 'HELD'])));
    const already = Number(held?.amount ?? 0);
    // The founder's maximum is per investor, not per payment.
    if (project.maximumInvestmentAmount && already + input.amount > project.maximumInvestmentAmount) {
      const room = Math.max(0, project.maximumInvestmentAmount - already);
      throw new ApiError(400, `The maximum investment is ${project.maximumInvestmentAmount.toLocaleString()} ${project.currency} per investor.${already ? ` You can invest up to ${room.toLocaleString()} ${project.currency} more here.` : ''}`, 'ABOVE_MAX', { available: room });
    }
    const limit = maxInvestmentFor(project);
    if (already + input.amount > limit) {
      const room = Math.max(0, limit - already);
      const rule = project.type === 'Royalty' ? `${EQUITY_RULES.singleInvestorMaxPct}/49 of the investor payout pool` : `${EQUITY_RULES.singleInvestorMaxPct}% of a company`;
      throw new ApiError(
        400,
        `No single investor can hold more than ${rule}. ${room > 0 ? `You can invest up to ${room.toLocaleString('en-GB')} ${project.currency} more here.` : 'You have reached that limit for this opportunity.'}`,
        'INDIVIDUAL_CAP',
        { available: room }
      );
    }
    // Royalty settlements never create shares or votes.
    const equityPercentage = project.type === 'Equity' ? equityStakeFor(input.amount, project) : 0;
    // The card or mobile-money provider's fee is paid by the investor on top, so the 2% is never eaten by it.
    const provider = await providerFeeLine(mode, input.amount + fee);

    const [inv] = await tx
      .insert(schema.investments)
      .values({
        investorId: user.id,
        projectId: project.id,
        amount: input.amount,
        processingFee: fee,
        providerFeeMinor: Math.round(provider.amount * 100),
        equityPercentage: Math.round(equityPercentage * 10000) / 10000,
        status: 'PAYMENT_PENDING',
        source: input.source ? shareSource(input.source) : null,
      })
      .returning();
    return { project, inv: { ...inv, provider } };
  });
  const provider = inv.provider;
  await audit({ actorId: user.id, action: 'investment.created', entityType: 'investment', entityId: inv.id, details: { amount: input.amount, projectId: project.id, mode } });

  if (mode === 'simulated') {
    await confirmInvestment(inv.id, `SIMULATED-${inv.id}`);
    return json({ investmentId: inv.id, status: 'PAID', simulated: true }, 201);
  }

  const session = await createCheckout({
    req,
    kind: 'investment',
    refId: inv.id,
    userEmail: user.email,
    currency: project.currency,
    lines: [
      { name: `Investment in ${project.title}`, amount: input.amount },
      { name: 'Processing fee (2%)', amount: fee },
      { name: provider.name, amount: provider.amount },
    ],
    successPath: `/dashboard/portfolio?investment=${inv.id}`,
    cancelPath: `/projects/${project.slug}?cancelled=1`,
    method: mode,
    userId: user.id,
  });
  await db.update(schema.investments).set({ paymentReference: session.id }).where(eq(schema.investments.id, inv.id));
  return json({ investmentId: inv.id, status: 'PAYMENT_PENDING', checkoutUrl: session.url }, 201);
});
