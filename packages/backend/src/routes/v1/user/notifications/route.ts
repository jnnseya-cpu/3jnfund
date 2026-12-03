import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { CATEGORIES, EVENTS, OPTIONAL_CHANNELS, OPT_IN_CHANNELS, type NotificationPrefs } from '@3jn/shared/comms';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';

/** The user's channel choices per category, and which notices are mandatory. */
export const GET = route(async () => {
  const user = await requireUser();
  return json({
    prefs: (user.notificationPrefs ?? {}) as NotificationPrefs,
    channels: OPTIONAL_CHANNELS,
    optInChannels: OPT_IN_CHANNELS,
    categories: CATEGORIES.map((c) => {
      const evs = EVENTS.filter((e) => e.category === c && e.audience !== 'staff');
      return { name: c, channels: OPTIONAL_CHANNELS.filter((ch) => evs.some((e) => e.channels.includes(ch))), mandatory: evs.filter((e) => e.mandatory).map((e) => e.name) };
    }).filter((c) => c.channels.length),
    hasPhone: Boolean(user.phone),
  });
});

const body = z.object({
  prefs: z.partialRecord(z.enum(CATEGORIES), z.partialRecord(z.enum(OPTIONAL_CHANNELS as [string, ...string[]]), z.boolean())),
});

export const PUT = route(async (req) => {
  const user = await requireUser();
  const { prefs } = await readJson(req, body);
  await getDb().update(schema.users).set({ notificationPrefs: prefs, updatedAt: new Date() }).where(eq(schema.users.id, user.id));
  return json({ prefs });
});
