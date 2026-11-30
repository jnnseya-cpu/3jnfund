import 'server-only';
import { getDb, schema } from './db';

export async function audit(entry: {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ip?: string | null;
}) {
  try {
    await getDb().insert(schema.auditLogs).values({
      actorId: entry.actorId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      details: entry.details ?? {},
      ip: entry.ip ?? null,
    });
  } catch (e) {
    // Auditing must never break the user-facing action.
    console.error('[audit] failed to record', entry.action, e);
  }
}

export async function notify(userId: string, title: string, description = '', link?: string) {
  try {
    await getDb().insert(schema.notifications).values({ userId, title, description, link: link ?? null });
  } catch (e) {
    console.error('[notify] failed', e);
  }
}
