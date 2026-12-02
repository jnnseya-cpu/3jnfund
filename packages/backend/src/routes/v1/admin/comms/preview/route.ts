import { eventDef } from '@3jn/shared/comms';
import { siteUrl } from '@3jn/shared/site';
import { route, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { emailHtml } from '@3jn/backend/email';

/** The branded email exactly as a recipient gets it, with the event's sample content. */
export const GET = route(async (req) => {
  const admin = await requireRole('ADMIN', 'SUPER_ADMIN');
  const ev = eventDef(new URL(req.url).searchParams.get('event') ?? '');
  if (!ev) throw new ApiError(404, 'Unknown event.');
  const body = `Hello ${admin.name.split(' ')[0]},\n\n${ev.sample.body}`;
  const html = emailHtml({ heading: ev.sample.title, body, button: { label: 'Open 3JN Fund', href: `${siteUrl()}${ev.sample.link}` } });
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:" } });
});
