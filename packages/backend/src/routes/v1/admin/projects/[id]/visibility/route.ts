import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { ApiError, route, json, readJson } from '@3jn/backend/http';
import { requireRole } from '@3jn/backend/auth';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  hidden: z.boolean(),
  reason: z.string().max(500).optional(),
});

/**
 * An admin hides a funded raise from the public site, or shows it again. Nothing else changes: agreements, payouts
 * and royalties carry on, and the founder, its investors and staff can still open it. Raises that are still
 * fundraising or have no investors are deleted instead (DELETE /projects/:id).
 */
export const POST = route<Ctx>(async (req, { params }) => {
  const admin = await requireRole('ADMIN');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, 'Project not found.');
  const { hidden, reason } = await readJson(req, body);
  const db = getDb();
  const p = schema.projects;
  const [project] = await db.select().from(p).where(and(eq(p.id, id), isNull(p.withdrawnAt)));
  if (!project) throw new ApiError(404, 'Project not found.');
  if (project.status !== 'FUNDED' && project.outcome !== 'SUCCESS') {
    throw new ApiError(409, 'Only a raise that reached its goal can be hidden. Delete any other raise instead.', 'NOT_FUNDED');
  }
  if (Boolean(project.hiddenAt) === hidden) return json({ hidden });

  const why = reason?.trim() || null;
  await db.update(p).set({ hiddenAt: hidden ? new Date() : null, hiddenReason: hidden ? why : null }).where(eq(p.id, id));
  await audit({ actorId: admin.id, action: hidden ? 'project.hidden' : 'project.shown', entityType: 'project', entityId: id, details: { title: project.title, reason: why ?? undefined } });

  const extra = why ? `\n\n${why}` : '';
  const t = project.title;
  await emit(
    'raise.hidden',
    project.ownerId,
    hidden
      ? L('Your raise is hidden from the site', 'Votre levée est masquée sur le site', { es: 'Su ronda está oculta en el sitio', pt: 'A sua captação está oculta no site', sw: 'Uchangishaji wako umefichwa kwenye tovuti', ar: 'جولة التمويل الخاصة بك مخفية على الموقع' })
      : L('Your raise is shown on the site again', 'Votre levée est de nouveau visible sur le site', { es: 'Su ronda vuelve a mostrarse en el sitio', pt: 'A sua captação voltou a ser exibida no site', sw: 'Uchangishaji wako unaonekana tena kwenye tovuti', ar: 'جولة التمويل الخاصة بك ظاهرة على الموقع مرة أخرى' }),
    hidden
      ? L(
          `3JN Fund hid ${t} from the public site. Nothing else changes: your agreements, payouts and investor updates carry on, and you and your investors can still open it.${extra}\n\nQuestions? Write to support@3jncrowdfunding.com.`,
          `3JN Fund a masqué ${t} sur le site public. Rien d’autre ne change : vos accords, versements et nouvelles aux investisseurs continuent, et vous comme vos investisseurs pouvez toujours l’ouvrir.${extra}\n\nDes questions ? Écrivez à support@3jncrowdfunding.com.`,
          { es: `3JN Fund ocultó ${t} en el sitio público. Nada más cambia: sus acuerdos, pagos y novedades para inversores continúan, y usted y sus inversores aún pueden abrirla.${extra}\n\n¿Preguntas? Escriba a support@3jncrowdfunding.com.`, pt: `A 3JN Fund ocultou ${t} no site público. Nada mais muda: os seus acordos, pagamentos e atualizações para investidores continuam, e você e os seus investidores ainda podem abri-la.${extra}\n\nDúvidas? Escreva para support@3jncrowdfunding.com.`, sw: `3JN Fund imeficha ${t} kwenye tovuti ya umma. Hakuna kingine kinachobadilika: mikataba yako, malipo na taarifa kwa wawekezaji vinaendelea, na wewe na wawekezaji wako bado mnaweza kuufungua.${extra}\n\nMaswali? Andika kwa support@3jncrowdfunding.com.`, ar: `أخفت 3JN Fund ${t} من الموقع العام. لا يتغير شيء آخر: تستمر اتفاقياتك ومدفوعاتك وتحديثات المستثمرين، ولا يزال بإمكانك أنت ومستثمريك فتحها.${extra}\n\nلديك أسئلة؟ راسلنا على support@3jncrowdfunding.com.` },
        )
      : L(`3JN Fund is showing ${t} on the public site again.`, `3JN Fund affiche de nouveau ${t} sur le site public.`, { es: `3JN Fund vuelve a mostrar ${t} en el sitio público.`, pt: `A 3JN Fund voltou a exibir ${t} no site público.`, sw: `3JN Fund inaonyesha tena ${t} kwenye tovuti ya umma.`, ar: `تعرض 3JN Fund ‏${t} على الموقع العام مرة أخرى.` }),
    `/projects/${project.slug}`,
  );
  return json({ hidden });
});
