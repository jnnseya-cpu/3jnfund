import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';
import { toPublicPost } from '@3jn/backend/blog';

export const dynamic = 'force-dynamic';

/** Published journal articles, newest first. */
export const GET = route(async () => {
  const rows = await getDb()
    .select()
    .from(schema.blogPosts)
    .where(and(eq(schema.blogPosts.status, 'published'), isNotNull(schema.blogPosts.publishedAt)))
    .orderBy(desc(schema.blogPosts.publishedAt))
    .limit(100);
  return json({ posts: rows.map((p) => toPublicPost(p, false)) }, { headers: { 'Cache-Control': 'public, max-age=120' } });
});
