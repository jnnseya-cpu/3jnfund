import { z } from 'zod';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { EQUITY_RULES, equityStakeFor } from '@/lib/deal-terms';
import { getDb, schema } from '@/server/db';
import { route, json, readJson, rateLimit, ApiError } from '@/server/http';
import { requireUser, isStaff } from '@/server/auth';
import { investorFeeFor } from '@/server/projects';
import { paymentMode, createCheckout, confirmInvestment } from '@/server/payments';
import { audit } from '@/server/audit';

const body = z.object({
  projectId: z.string().uuid(),
  amount: z.coerce.number().int('Enter a whole amount.').positive('Enter an amount greater than zero.').max(1e10),
  acceptRisk: z.literal(true, { errorMap: () => ({ message: 'Please confirm you have read the risk warning.' }) }),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  rateLimit(`invest:${user.id}`, 20, 60 * 60_000);
  const input = await readJson(req, body);

  if (isStaff(user)) throw new ApiError(403, 'Staff accounts cannot invest.', 'FORBIDDEN');
  if (user.kycStatus !== 'APPROVED') {
    throw new ApiError(403, 'Please complete identity verification before investing.', 'KYC_REQUIRED');
  }

  const db = getDb();
  const [project] = await db.select().from(schema.projects).where(eq(schema.projects.id, input.projectId));
  if (!project || project.status !== 'LIVE') throw new ApiError(400, 'This project is not open for investment.', 'NOT_OPEN');
  if (project.ownerId === user.id) throw new ApiError(400, 'You cannot invest in your own project.');
  if (project.endDate && project.endDate < new Date()) throw new ApiError(400, 'This raise has closed.', 'CLOSED');

  const remaining = Math.max(0, project.fundingTarget - project.raisedAmount);
  if (project.minimumInvestmentAmount && input.amount < project.minimumInvestmentAmount) {
    throw new ApiError(400, `The minimum investment is ${project.minimumInvestmentAmount.toLocaleString()} ${project.currency}.`, 'BELOW_MIN');
  }
  if (project.maximumInvestmentAmount && input.amount > project.maximumInvestmentAmount) {
    throw new ApiError(400, `The maximum investment is ${project.maximumInvestmentAmount.toLocaleString()} ${project.currency}.`, 'ABOVE_MAX');
  }
  if (input.amount > remaining) {
    throw new ApiError(400, `Only ${remaining.toLocaleString()} ${project.currency} is left in this raise.`, 'OVER_TARGET');
  }

  const mode = paymentMode(); // Throws a clear 503 if payments are not set up.
  const fee = investorFeeFor(input.amount);
  // Equity raises: no single investor may end up with more than 15% of the company.
  let equityPercentage = 0;
  if (project.type === 'Equity') {
    equityPercentage = equityStakeFor(input.amount, project);
    const [held] = await db
      .select({ pct: sql<number>`coalesce(sum(${schema.investments.equityPercentage}), 0)::float` })
      .from(schema.investments)
      .where(and(eq(schema.investments.investorId, user.id), eq(schema.investments.projectId, project.id), inArray(schema.investments.status, ['PAID', 'PAYMENT_PENDING'])));
    const already = Number(held?.pct ?? 0);
    if (already + equityPercentage > EQUITY_RULES.singleInvestorMaxPct + 1e-9) {
      const room = Math.max(0, Math.floor(((EQUITY_RULES.singleInvestorMaxPct - already) / project.equityOffered) * project.fundingTarget));
      throw new ApiError(
        400,
        `No single investor can own more than ${EQUITY_RULES.singleInvestorMaxPct}% of a company. ${room > 0 ? `You can invest up to ${room.toLocaleString()} ${project.currency} more here.` : 'You have reached that limit for this company.'}`,
        'INVESTOR_CAP'
      );
    }
  }

  const [inv] = await db
    .insert(schema.investments)
    .values({
      investorId: user.id,
      projectId: project.id,
      amount: input.amount,
      processingFee: fee,
      equityPercentage: Math.round(equityPercentage * 10000) / 10000,
      status: 'PAYMENT_PENDING',
    })
    .returning();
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
    ],
    successPath: `/dashboard/portfolio?investment=${inv.id}`,
    cancelPath: `/projects/${project.slug}?cancelled=1`,
  });
  await db.update(schema.investments).set({ paymentReference: session.id }).where(eq(schema.investments.id, inv.id));
  return json({ investmentId: inv.id, status: 'PAYMENT_PENDING', checkoutUrl: session.url }, 201);
});
