import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { checkRaiseMedia, FILE_URL } from '@3jn/backend/project-media';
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
  const input = await readJson(req, projectInput.passthrough());
  // Pictures are served from this site (an upload or one of its own images), never from another server that could
  // track investors; videos are the founder's upload or a YouTube / Vimeo link, as on every other path.
  const media = input as { imageUrl?: string | null; videoUrl?: string | null };
  const image = media.imageUrl?.trim();
  if (image && (!image.startsWith('/') || image.startsWith('//') || image.includes('\\'))) throw new ApiError(400, 'Upload the picture instead of linking to it.', 'INVALID_FILE');
  if (image && FILE_URL.test(image)) await checkRaiseMedia(owner.id, { imageUrl: image });
  if (media.videoUrl?.trim()) await checkRaiseMedia(owner.id, { videoUrl: media.videoUrl });
  const row = await createProject(owner, input);
  return json(toPublicProject(row, owner.name), 201);
});
