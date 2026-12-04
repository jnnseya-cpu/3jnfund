import { route, json, readJson, rateLimit } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { createProject, projectInput } from '@3jn/backend/project-create';
import { listProjects } from '@3jn/backend/marketplace';
import { translateCards } from '@3jn/backend/translate-raise';

export const dynamic = 'force-dynamic';

/** Public marketplace: live and funded projects, filterable. Returns an array. */
export const GET = route(async (req) => {
  const params = new URL(req.url).searchParams;
  // ?lang=: titles and summaries in the reader's language where a translation is ready.
  const projects = await translateCards(await listProjects(Object.fromEntries(params)), params.get('lang'));
  return json(projects, { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' } });
});

/** Project owners create a project (draft, or submitted for review). */
export const POST = route(async (req) => {
  const owner = await requireRole('PROJECT_OWNER', 'ADMIN');
  await rateLimit(`project-create:${owner.id}`, 20, 60 * 60_000);
  const row = await createProject(owner, await readJson(req, projectInput.passthrough()));
  return json(toPublicProject(row, owner.name), 201);
});
