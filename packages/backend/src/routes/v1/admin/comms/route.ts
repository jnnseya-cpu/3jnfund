import { desc, eq, sql } from 'drizzle-orm';
import { CATEGORIES, CHANNELS, EVENTS } from '@3jn/shared/comms';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { channelStatus } from '@3jn/backend/comms';

export const dynamic = 'force-dynamic';

/** Communications overview: catalogue, channel coverage and recent deliveries. */
export const GET = route(async () => {
  await requireRole('ADMIN', 'SUPER_ADMIN');
  const db = getDb();
  const d = schema.commDeliveries;
  const byChannel = await db
    .select({ channel: d.channel, status: d.status, n: sql<number>`count(*)::int` })
    .from(d)
    .where(sql`${d.createdAt} > now() - interval '30 days'`)
    .groupBy(d.channel, d.status);
  const recent = await db
    .select({ id: d.id, eventKey: d.eventKey, channel: d.channel, status: d.status, provider: d.provider, recipient: d.recipient, subject: d.subject, error: d.error, isTest: d.isTest, createdAt: d.createdAt, userName: schema.users.name })
    .from(d)
    .leftJoin(schema.users, eq(d.userId, schema.users.id))
    .orderBy(desc(d.createdAt))
    .limit(50);
  const count = (ch: string, statuses: string[]) => byChannel.filter((r) => r.channel === ch && statuses.includes(r.status)).reduce((a, r) => a + r.n, 0);
  const attempted = byChannel.filter((r) => !['opted_out', 'skipped'].includes(r.status)).reduce((a, r) => a + r.n, 0);
  const delivered = byChannel.filter((r) => ['sent', 'delivered'].includes(r.status)).reduce((a, r) => a + r.n, 0);
  const status = channelStatus();
  return json({
    totals: { events: EVENTS.length, categories: CATEGORIES.length, mandatory: EVENTS.filter((e) => e.mandatory).length, delivered, attempted, channelsWired: CHANNELS.filter((c) => status[c].wired) },
    channels: CHANNELS.map((c) => ({
      channel: c,
      ...status[c],
      events: EVENTS.filter((e) => e.channels.includes(c)).length,
      sent: count(c, ['sent', 'delivered']),
      sandbox: count(c, ['sandbox']),
      failed: count(c, ['failed']),
    })),
    catalogue: EVENTS,
    recent: recent.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
  });
});
