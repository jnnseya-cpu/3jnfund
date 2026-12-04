import { route, json, ApiError } from '@3jn/backend/http';
import { translated } from '@3jn/backend/translate-raise';
import { loadForTranslation } from '@3jn/backend/translate-load';
import { getDb, schema } from '@3jn/backend/db';
import { eq, or } from 'drizzle-orm';
import { getCurrentUser, isStaff } from '@3jn/backend/auth';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ slug: string }> };

/** Where the translation of a raise into ?lang= stands (it is started if needed). The page checks this. */
export const GET = route<Ctx>(async (req, { params }) => {
  const { slug } = await params;
  const lang = new URL(req.url).searchParams.get('lang');
  const isUuid = /^[0-9a-f-]{36}$/i.test(slug);
  const [p] = await getDb()
    .select({ id: schema.projects.id, ownerId: schema.projects.ownerId, status: schema.projects.status, hiddenAt: schema.projects.hiddenAt, withdrawnAt: schema.projects.withdrawnAt })
    .from(schema.projects)
    .where(isUuid ? or(eq(schema.projects.slug, slug), eq(schema.projects.id, slug)) : eq(schema.projects.slug, slug))
    .limit(1);
  if (!p) throw new ApiError(404, 'Project not found.');
  // Before it is public (or once hidden), only its founder and staff may read it, translated or not.
  if (!['LIVE', 'FUNDED', 'CLOSED'].includes(p.status) || p.hiddenAt || p.withdrawnAt) {
    const user = await getCurrentUser();
    if (!user || (user.id !== p.ownerId && !isStaff(user))) throw new ApiError(404, 'Project not found.');
  }
  const full = await loadForTranslation(p.id);
  if (!full) throw new ApiError(404, 'Project not found.');
  const { translation } = await translated(p.id, lang, full.project, full.risk);
  return json({ translation });
});
