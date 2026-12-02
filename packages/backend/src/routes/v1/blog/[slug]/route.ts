import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError } from '@3jn/backend/http';
import { getCurrentUser, isStaff } from '@3jn/backend/auth';
import { toPublicPost } from '@3jn/backend/blog';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ slug: string }> };

/** One article. Drafts are visible to staff only (for previewing). */
export const GET = route<Ctx>(async (_req, { params }) => {
  const { slug } = await params;
  const [p] = await getDb().select().from(schema.blogPosts).where(eq(schema.blogPosts.slug, slug));
  if (!p) throw new ApiError(404, 'Article not found.', 'NOT_FOUND');
  if (p.status !== 'published') {
    const user = await getCurrentUser();
    if (!user || !isStaff(user)) throw new ApiError(404, 'Article not found.', 'NOT_FOUND');
  }
  return json(toPublicPost(p));
});
