import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, ApiError } from '@3jn/backend/http';
import { requireUser, isStaff } from '@3jn/backend/auth';

/** Agreements (with the signer's address and device) are for compliance, accounting and admins, not support. */
const agreementStaff = (u: Parameters<typeof isStaff>[0] & { role: string }) => isStaff(u) && ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR'].includes(u.role);

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A standalone, printable copy of an agreement with its signature record (save as PDF from the browser). */
export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Agreement not found.', 'NOT_FOUND');
  const [a] = await getDb().select().from(schema.agreements).where(eq(schema.agreements.id, id));
  if (!a || (a.partyId !== user.id && !agreementStaff(user))) throw new ApiError(404, 'Agreement not found.', 'NOT_FOUND');
  const record =
    a.status === 'SIGNED'
      ? `<section class="sig"><h2>Signature record</h2><dl><dt>Signed by</dt><dd>${esc(a.signerName ?? '')}</dd><dt>Date and time (UTC)</dt><dd>${a.signedAt?.toISOString().replace('T', ' ').slice(0, 19)}</dd><dt>Text fingerprint (SHA-256)</dt><dd><code>${a.contentHash}</code></dd><dt>Signature fingerprint</dt><dd><code>${a.signatureHash}</code></dd></dl></section>`
      : `<section class="sig"><h2>Not signed yet</h2><p>Text fingerprint (SHA-256): <code>${a.contentHash}</code></p></section>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(a.title)}</title>
<style>body{font:15px/1.6 Georgia,'Times New Roman',serif;color:#111;max-width:760px;margin:40px auto;padding:0 20px;background:#fff}h1{font-size:26px;margin:.2em 0}h2{font-size:17px;margin:1.6em 0 .4em}.ref{font:12px system-ui,sans-serif;color:#555}.sig{margin-top:2em;padding:16px;border:1px solid #ccc;border-radius:8px;font-family:system-ui,sans-serif;font-size:13px}dt{font-weight:700;margin-top:6px}dd{margin:0}code{word-break:break-all;font-size:12px}@media print{body{margin:0}}</style></head>
<body>${a.bodyHtml}${record}</body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
});
