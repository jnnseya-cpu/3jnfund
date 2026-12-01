import { desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { isStripeConfigured } from '@3jn/backend/stripe';

export const dynamic = 'force-dynamic';

/** Live checks of the database and integrations, plus recent activity markers. */
export const GET = route(async () => {
  await requireRole('ADMIN');
  const db = getDb();
  const t0 = Date.now();
  await db.execute(sql`select 1`);
  const dbLatency = Date.now() - t0;
  const now = { _seconds: Math.floor(Date.now() / 1000) };

  const [lastPayment] = await db.select({ at: schema.investments.updatedAt }).from(schema.investments).where(eq(schema.investments.status, 'PAID')).orderBy(desc(schema.investments.updatedAt)).limit(1);
  const [lastAi] = await db.select({ at: schema.aiRequests.createdAt }).from(schema.aiRequests).where(eq(schema.aiRequests.status, 'SUCCESS')).orderBy(desc(schema.aiRequests.createdAt)).limit(1);
  const [lastKyc] = await db.select({ at: schema.kycApplications.createdAt }).from(schema.kycApplications).orderBy(desc(schema.kycApplications.createdAt)).limit(1);

  const ai = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY);
  return json({
    logs: [
      { logId: 'db', category: 'Database', status: 'OK', message: 'PostgreSQL reachable', latencyMs: dbLatency, timestamp: now },
      { logId: 'payments', category: 'Payments', status: isStripeConfigured() ? 'OK' : 'NOT_CONFIGURED', message: isStripeConfigured() ? 'Stripe keys present' : 'Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET', timestamp: now },
      { logId: 'ai', category: 'AI', status: ai ? 'OK' : 'NOT_CONFIGURED', message: ai ? 'Gemini key present' : 'Set GEMINI_API_KEY', timestamp: now },
    ],
    state: {
      environment: process.env.NODE_ENV ?? 'development',
      deploymentVersion: process.env.APP_VERSION ?? 'dev',
      lastSuccessfulPayment: lastPayment?.at.toISOString(),
      lastSuccessfulAiRequest: lastAi?.at.toISOString(),
      lastSuccessfulKycUpload: lastKyc?.at.toISOString(),
    },
  });
});
