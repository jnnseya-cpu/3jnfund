import 'server-only';
import { eq } from 'drizzle-orm';
import { siteUrl } from '@3jn/shared/site';
import { getDb, schema } from './db';
import { background } from './context';
import { emailEnabled, emailHtml, replyToFor, sendEmail } from './email';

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

/**
 * In-app notification, also sent by email when email is set up
 * (EMAIL_NOTIFICATIONS=off keeps them in-app only).
 */
export async function notify(userId: string, title: string, description = '', link?: string) {
  try {
    await getDb().insert(schema.notifications).values({ userId, title, description, link: link ?? null });
  } catch (e) {
    console.error('[notify] failed', e);
  }
  if (emailEnabled() && process.env.EMAIL_NOTIFICATIONS !== 'off') {
    background(async () => {
      const [u] = await getDb().select({ email: schema.users.email, name: schema.users.name, role: schema.users.role }).from(schema.users).where(eq(schema.users.id, userId));
      if (!u) return;
      const href = link ? `${siteUrl()}${link.startsWith('/') ? link : `/${link}`}` : `${siteUrl()}/dashboard`;
      const body = `Hello ${u.name.split(' ')[0]},\n\n${description || title}`;
      await sendEmail({
        to: u.email,
        subject: `${title} | 3JN Fund`,
        text: `${body}\n\nOpen 3JN Fund: ${href}`,
        html: emailHtml({ heading: title, body, button: { label: 'Open 3JN Fund', href } }),
        replyTo: replyToFor(u.role),
      });
    }, 'email');
  }
}
