import { z } from 'zod';
import { route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { toPublicProject } from '@3jn/backend/projects';
import { decideProject } from '@3jn/backend/decisions';
import { onProjectLive } from '@3jn/backend/agents/triggers';

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  decision: z.enum(['LIVE', 'REJECTED', 'REVISION_REQUESTED']),
  notes: z.string().max(20_000).optional(),
});

export const POST = route<Ctx>(async (req, { params }) => {
  const reviewer = await requireRole('ADMIN', 'COMPLIANCE_OFFICER');
  const { id } = await params;
  const { decision, notes } = await readJson(req, body);
  const updated = await decideProject({ projectId: id, decision, notes, reviewerId: reviewer.id });
  if (decision === 'LIVE') onProjectLive(updated.id);
  return json(toPublicProject(updated));
});
