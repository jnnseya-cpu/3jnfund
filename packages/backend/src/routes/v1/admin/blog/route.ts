import { z } from 'zod';
import { desc } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { toPublicPost, uniquePostSlug } from '@3jn/backend/blog';

export const dynamic = 'force-dynamic';

export const postInput = z.object({
  title: z.string().trim().min(5).max(300),
  language: z.enum(['en', 'fr', 'es', 'pt', 'sw', 'ar']).default('en'),
  metaTitle: z.string().trim().min(5).max(120),
  metaDescription: z.string().trim().min(20).max(200),
  keywords: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  excerpt: z.string().trim().max(1000).default(''),
  contentMarkdown: z.string().trim().min(100).max(100_000),
  heroImageUrl: z.string().trim().max(2000).optional(),
  status: z.enum(['draft', 'published']).default('draft'),
});

/** Every article, drafts included, for the content desk. */
export const GET = route(async () => {
  await requireRole('ADMIN');
  const rows = await getDb().select().from(schema.blogPosts).orderBy(desc(schema.blogPosts.createdAt)).limit(500);
  return json({ posts: rows.map((p) => toPublicPost(p)) });
});

/** Saves an article (usually one the AI blog writer just drafted). */
export const POST = route(async (req) => {
  const admin = await requireRole('ADMIN');
  const input = await readJson(req, postInput);
  const [row] = await getDb()
    .insert(schema.blogPosts)
    .values({ ...input, heroImageUrl: input.heroImageUrl || null, slug: await uniquePostSlug(input.title), authorId: admin.id, publishedAt: input.status === 'published' ? new Date() : null })
    .returning();
  await audit({ actorId: admin.id, action: 'blog.created', entityType: 'blog_post', entityId: row.id, details: { status: row.status } });
  return json(toPublicPost(row), 201);
});
