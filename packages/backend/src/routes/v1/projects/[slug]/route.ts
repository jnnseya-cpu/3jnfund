import { and, eq, or } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, ApiError, rateLimit } from '@3jn/backend/http';
import { getCurrentUser, isStaff, requireUser, ADMIN_ROLES } from '@3jn/backend/auth';
import { deleteProject } from '@3jn/backend/project-delete';
import { toPublicProject } from '@3jn/backend/projects';
import { latestRisks } from '@3jn/backend/risk';
import { background } from '@3jn/backend/context';
import { fillRaiseVisuals, needsVisuals } from '@3jn/backend/flows/raise-visuals';
import { translated } from '@3jn/backend/translate-raise';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ slug: string }> };

/** Public for live/funded/closed projects; drafts are visible to their owner and staff only. */
export const GET = route<Ctx>(async (req, { params }) => {
  const { slug } = await params;
  const isUuid = /^[0-9a-f-]{36}$/i.test(slug);
  const p = schema.projects;
  const [row] = await getDb()
    .select({ project: p, ownerName: schema.users.name })
    .from(p)
    .innerJoin(schema.users, eq(p.ownerId, schema.users.id))
    .where(isUuid ? or(eq(p.slug, slug), eq(p.id, slug)) : eq(p.slug, slug))
    .limit(1);
  if (!row) throw new ApiError(404, 'Project not found.');

  // A withdrawn raise: only staff and the people who invested in it can still open it. A raise an admin hid from
  // the site: the same, plus its founder.
  if (row.project.withdrawnAt || row.project.hiddenAt) {
    const user = await getCurrentUser();
    const founder = !!user && !!row.project.hiddenAt && !row.project.withdrawnAt && user.id === row.project.ownerId;
    const invested = user && !founder
      ? (await getDb().select({ id: schema.investments.id }).from(schema.investments).where(and(eq(schema.investments.projectId, row.project.id), eq(schema.investments.investorId, user.id))).limit(1)).length > 0
      : false;
    if (!user || (!founder && !invested && !isStaff(user))) throw new ApiError(404, 'Project not found.');
  }
  if (!['LIVE', 'FUNDED', 'CLOSED'].includes(row.project.status)) {
    const user = await getCurrentUser();
    if (!user || (user.id !== row.project.ownerId && !isStaff(user))) throw new ApiError(404, 'Project not found.');
  }
  const risk = (await latestRisks([row.project.id], true)).get(row.project.id);
  // A raise saved without its chart figures gets them from its own texts, once, in the background.
  if (needsVisuals(row.project.visuals) && (row.project.useOfFunds || row.project.revenueForecast)) {
    const id = row.project.id;
    background(() => fillRaiseVisuals(id), 'raise-visuals');
  }
  // The founder-fit details (about a person) are for the founder and staff only.
  const viewer = await getCurrentUser();
  const own = !!viewer && (viewer.id === row.project.ownerId || isStaff(viewer));
  // ?lang=: a public raise in the reader's language (the AI translates it once; ?original=1 shows the founder's own text).
  const q = new URL(req.url).searchParams;
  // (Anyone allowed to open the raise reads it translated: investors, and the founder and reviewers before it is live.)
  const base = toPublicProject(row.project, row.ownerName) as Record<string, unknown>;
  // The reviewer's notes are for the founder and staff.
  if (!own) delete base.reviewNotes;
  const t = q.get('original') !== '1'
    ? await translated(row.project.id, q.get('lang'), base, (risk ?? null) as Record<string, unknown> | null)
    : { project: base, risk: (risk ?? null) as Record<string, unknown> | null, translation: null };
  return json({ ...t.project, risk: t.risk ?? undefined, translation: t.translation, seo: row.project.seo ?? null, ...(own ? { readiness: row.project.readiness ?? null } : {}) });
});

/** The founder (or an admin) deletes the raise; see deleteProject for what happens to investor money. */
export const DELETE = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  await rateLimit(`project-delete:${user.id}`, 30, 60 * 60_000);
  const { slug } = await params;
  const p = schema.projects;
  const isUuid = /^[0-9a-f-]{36}$/i.test(slug);
  const [project] = await getDb().select({ id: p.id, ownerId: p.ownerId }).from(p).where(isUuid ? or(eq(p.slug, slug), eq(p.id, slug)) : eq(p.slug, slug)).limit(1);
  const admin = ADMIN_ROLES.includes(user.role) && isStaff(user);
  if (!project || (project.ownerId !== user.id && !admin)) throw new ApiError(404, 'Project not found.');
  // An admin may give a reason; the founder sees it. Optional, so a body is not required.
  const body = (await req.json().catch(() => null)) as { reason?: unknown } | null;
  const reason = typeof body?.reason === 'string' ? body.reason : undefined;
  return json(await deleteProject(project.id, user.id, { byAdmin: project.ownerId !== user.id, reason }));
});
