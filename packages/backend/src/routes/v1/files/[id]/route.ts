import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, ApiError } from '@3jn/backend/http';
import { getCurrentUser, isStaff } from '@3jn/backend/auth';

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'File not found.');
  const [file] = await getDb().select().from(schema.files).where(eq(schema.files.id, id));
  if (!file) throw new ApiError(404, 'File not found.');

  if (!file.isPublic) {
    const user = await getCurrentUser();
    // Private files (KYC documents): only the owner and compliance/admin staff.
    if (!user || (user.id !== file.ownerId && !isStaff(user))) throw new ApiError(404, 'File not found.');
  }

  return new Response(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.contentType,
      'Content-Length': String(file.size),
      'Content-Disposition': `${file.contentType === 'application/pdf' ? 'inline' : 'inline'}; filename="${file.filename.replace(/"/g, '')}"`,
      'Cache-Control': file.isPublic ? 'public, max-age=31536000, immutable' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
