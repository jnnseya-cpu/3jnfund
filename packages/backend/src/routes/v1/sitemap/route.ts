import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json } from '@3jn/backend/http';

export const dynamic = 'force-dynamic';

/** Every live raise's address and last change, for the website's sitemap. */
export const GET = route(async () => {
  const rows = await getDb().select({ slug: schema.projects.slug, updatedAt: schema.projects.updatedAt }).from(schema.projects).where(eq(schema.projects.status, 'LIVE'));
  return json({ projects: rows.map((r) => ({ slug: r.slug, updatedAt: r.updatedAt.toISOString() })) }, { headers: { 'Cache-Control': 'public, max-age=600' } });
});
