import { and, eq, inArray } from 'drizzle-orm';
import { listedPublicly } from '@3jn/backend/projects';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';

export const dynamic = 'force-dynamic';

/** Every public raise and published article, with its last change, for the website's sitemap. */
export const GET = route(async () => {
  const db = getDb();
  const [rows, posts] = await Promise.all([
    db.select({ slug: schema.projects.slug, updatedAt: schema.projects.updatedAt }).from(schema.projects).where(and(inArray(schema.projects.status, ['LIVE', 'FUNDED']), listedPublicly())),
    db.select({ slug: schema.blogPosts.slug, updatedAt: schema.blogPosts.updatedAt }).from(schema.blogPosts).where(eq(schema.blogPosts.status, 'published')),
  ]);
  return json(
    {
      projects: rows.map((r) => ({ slug: r.slug, updatedAt: r.updatedAt.toISOString() })),
      posts: posts.map((r) => ({ slug: r.slug, updatedAt: r.updatedAt.toISOString() })),
    },
    { headers: { 'Cache-Control': 'public, max-age=600' } }
  );
});
