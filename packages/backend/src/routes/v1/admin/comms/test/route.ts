import { z } from 'zod';
import { and, desc, eq, gte } from 'drizzle-orm';
import { EVENT_KEYS, eventDef } from '@3jn/shared/comms';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { emit } from '@3jn/backend/comms';

const body = z.object({ event: z.enum(EVENT_KEYS as [string, ...string[]]) });

/** Fires an event to the signed-in admin on all its channels (opt-outs ignored), with sample content. */
export const POST = route(async (req) => {
  const admin = await requireRole('ADMIN', 'SUPER_ADMIN');
  await rateLimit(`comms-test:${admin.id}`, 30, 60 * 60_000);
  const { event } = await readJson(req, body);
  const ev = eventDef(event)!;
  const started = new Date(Date.now() - 1000);
  await emit(ev.key, admin.id, `[Test] ${ev.sample.title}`, ev.sample.body, ev.sample.link, { test: true });
  const d = schema.commDeliveries;
  const deliveries = await getDb()
    .select({ channel: d.channel, status: d.status, provider: d.provider, recipient: d.recipient, error: d.error })
    .from(d)
    .where(and(eq(d.userId, admin.id), eq(d.eventKey, ev.key), eq(d.isTest, true), gte(d.createdAt, started)))
    .orderBy(desc(d.createdAt));
  return json({ deliveries });
});
