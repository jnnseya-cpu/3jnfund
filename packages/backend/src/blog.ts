import 'server-only';
import slugify from 'slugify';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import type { BlogPostRow } from './db/schema';

export function toPublicPost(p: BlogPostRow, full = true) {
  return {
    id: p.id,
    slug: p.slug,
    language: p.language,
    title: p.title,
    metaTitle: p.metaTitle,
    metaDescription: p.metaDescription,
    keywords: p.keywords,
    excerpt: p.excerpt,
    ...(full ? { contentMarkdown: p.contentMarkdown } : {}),
    heroImageUrl: p.heroImageUrl,
    status: p.status,
    publishedAt: p.publishedAt?.toISOString() ?? null,
    updatedAt: p.updatedAt.toISOString(),
    createdAt: p.createdAt.toISOString(),
  };
}

/** A post address that is not taken yet, from its title. */
export async function uniquePostSlug(title: string) {
  const base = slugify(title, { lower: true, strict: true }).slice(0, 150) || 'article';
  const db = getDb();
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const [taken] = await db.select({ id: schema.blogPosts.id }).from(schema.blogPosts).where(eq(schema.blogPosts.slug, slug));
    if (!taken) return slug;
  }
  return `${base}-${Date.now()}`;
}
