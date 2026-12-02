import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { toPublicPost } from '@3jn/backend/blog';
import { postInput } from '../route';

type Ctx = { params: Promise<{ id: string }> };

async function find(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Article not found.', 'NOT_FOUND');
  const [p] = await getDb().select().from(schema.blogPosts).where(eq(schema.blogPosts.id, id));
  if (!p) throw new ApiError(404, 'Article not found.', 'NOT_FOUND');
  return p;
}

/** Edit an article, or publish / unpublish it. The address stays the same once created. */
export const PATCH = route<Ctx>(async (req, { params }) => {
  const admin = await requireRole('ADMIN');
  const { id } = await params;
  const current = await find(id);
  const patch = await readJson(req, postInput.partial());
  const publishing = patch.status === 'published' && current.status !== 'published';
  const [row] = await getDb()
    .update(schema.blogPosts)
    .set({
      ...patch,
      ...(patch.heroImageUrl !== undefined ? { heroImageUrl: patch.heroImageUrl || null } : {}),
      ...(publishing ? { publishedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.blogPosts.id, current.id))
    .returning();
  await audit({ actorId: admin.id, action: publishing ? 'blog.published' : 'blog.updated', entityType: 'blog_post', entityId: row.id, details: { status: row.status } });
  return json(toPublicPost(row));
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const admin = await requireRole('ADMIN');
  const { id } = await params;
  const current = await find(id);
  await getDb().delete(schema.blogPosts).where(eq(schema.blogPosts.id, current.id));
  await audit({ actorId: admin.id, action: 'blog.deleted', entityType: 'blog_post', entityId: current.id, details: { slug: current.slug } });
  return json({ deleted: true });
});
