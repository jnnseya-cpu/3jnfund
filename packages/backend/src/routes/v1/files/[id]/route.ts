import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, ApiError } from '@3jn/backend/http';
import { getCurrentUser, isStaff, type Role } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';

const STAFF_FOR: Record<string, Role[]> = {
  kyc: ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER'],
  requested_document: ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER'],
  royalty_evidence: ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR'],
  default: ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER'],
};

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (req, { params }) => {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'File not found.');
  const [file] = await getDb().select().from(schema.files).where(eq(schema.files.id, id));
  if (!file) throw new ApiError(404, 'File not found.');

  if (!file.isPublic) {
    const user = await getCurrentUser();
    // Private files: the owner, and only the staff whose work needs that kind of file (identity documents are not
    // for support or accounting). Every staff read is logged.
    const staffMayRead = !!user && isStaff(user) && (STAFF_FOR[file.purpose] ?? STAFF_FOR.default).includes(user.role);
    if (!user || (user.id !== file.ownerId && !staffMayRead)) throw new ApiError(404, 'File not found.');
    if (user.id !== file.ownerId) await audit({ actorId: user.id, action: 'file.staff_read', entityType: 'file', entityId: file.id, details: { purpose: file.purpose, ownerId: file.ownerId } });
  }

  const headers: Record<string, string> = {
    'Content-Type': file.contentType,
    'Cache-Control': file.isPublic ? 'public, max-age=31536000, immutable' : 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  // Byte ranges let video players start quickly and skip ahead.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const size = file.size;
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
    start = Math.max(0, start);
    end = Math.max(start, end);
    return new Response(new Uint8Array(file.data.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    });
  }

  return new Response(new Uint8Array(file.data), {
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Type': file.contentType,
      'Content-Length': String(file.size),
      'Content-Disposition': `${file.contentType === 'application/pdf' ? 'inline' : 'inline'}; filename="${file.filename.replace(/"/g, '')}"`,
      'Cache-Control': file.isPublic ? 'public, max-age=31536000, immutable' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
