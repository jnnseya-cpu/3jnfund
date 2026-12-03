import 'server-only';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { audit } from './audit';
import { refundInvestment } from './lifecycle';
import { emit, L } from './comms';

/** Investment states that mean money was taken, or may still arrive: such a raise is withdrawn, never erased. */
const MONEY = ['PAID', 'HELD', 'REFUNDED', 'PAYMENT_PENDING'] as const;

/**
 * A founder deletes their raise.
 * - No investor money involved (draft, in review, sent back, rejected, or live with no payments): deleted for good.
 * - Investors have paid: the raise is withdrawn. It closes, disappears from the site and the founder's dashboard,
 *   every investor is refunded (amount + 2% fee; the provider's own fee is not refundable), and the records are
 *   kept for investors and the accounts. Payments still in progress are refunded by the daily job if they complete.
 * - A raise that succeeded cannot be deleted: investors hold agreements with the founder.
 * An admin can do the same to any founder's raise (`byAdmin`); the founder is then told, with the admin's reason.
 */
export async function deleteProject(projectId: string, actorId: string, opts: { byAdmin?: boolean; reason?: string } = {}) {
  const db = getDb();
  const [project] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!project || project.withdrawnAt) throw new ApiError(404, 'Project not found.', 'NOT_FOUND');
  const [payout] = await db.select({ id: schema.payouts.id }).from(schema.payouts).where(eq(schema.payouts.projectId, projectId)).limit(1);
  if (project.outcome === 'SUCCESS' || project.status === 'FUNDED' || payout) {
    throw new ApiError(
      409,
      opts.byAdmin
        ? 'This raise reached its goal and investors hold agreements with the founder, so it cannot be deleted. Settle it with the founder and the investors first.'
        : 'This raise reached its goal and investors now hold agreements with you, so it cannot be deleted. Contact support@3jncrowdfunding.com if something needs to change.',
      'FUNDED_CANNOT_DELETE',
    );
  }
  const byAdmin = Boolean(opts.byAdmin) && actorId !== project.ownerId;
  const reason = opts.reason?.trim().slice(0, 500) || '';

  const invs = await db.select().from(schema.investments).where(eq(schema.investments.projectId, projectId));
  const withMoney = invs.filter((i) => (MONEY as readonly string[]).includes(i.status));

  if (!withMoney.length) {
    await db.transaction(async (tx) => {
      // Only unpaid, abandoned checkouts can be left; they go with the raise.
      if (invs.length) await tx.delete(schema.investments).where(eq(schema.investments.projectId, projectId));
      await tx.delete(schema.projects).where(eq(schema.projects.id, projectId));
    });
    await audit({ actorId, action: 'project.deleted', entityType: 'project', entityId: projectId, details: { title: project.title, status: project.status, byAdmin, reason: reason || undefined } });
    if (byAdmin) await tellFounder(project.ownerId, project.title, false, reason);
    return { result: 'deleted' as const, refunded: 0, refundsPending: 0 };
  }

  const now = new Date();
  const [closed] = await db
    .update(schema.projects)
    .set({ status: 'CLOSED', outcome: 'FAILED', closedAt: project.closedAt ?? now, withdrawnAt: now, updatedAt: now })
    .where(and(eq(schema.projects.id, projectId), inArray(schema.projects.status, ['DRAFT', 'SUBMITTED', 'PENDING_REVIEW', 'LIVE', 'CLOSED', 'REJECTED', 'REVISION_REQUESTED'])))
    .returning();
  if (!closed) throw new ApiError(409, 'This raise just changed. Reload the page and try again.', 'CHANGED');

  let refunded = 0;
  let refundsPending = 0;
  for (const inv of withMoney.filter((i) => i.status === 'PAID')) {
    try {
      await refundInvestment(inv, project.title, 'withdrawn');
      refunded++;
    } catch (e) {
      // Retried by the daily job until it goes through.
      refundsPending++;
      await audit({ action: 'refund.failed', entityType: 'investment', entityId: inv.id, details: { error: e instanceof Error ? e.message : String(e) } });
    }
  }
  await audit({ actorId, action: 'project.withdrawn', entityType: 'project', entityId: projectId, details: { title: project.title, raised: project.raisedAmount, refunded, refundsPending, byAdmin, reason: reason || undefined } });
  if (byAdmin) await tellFounder(project.ownerId, project.title, true, reason);
  return { result: 'withdrawn' as const, refunded, refundsPending };
}

/** The founder hears from 3JN Fund when an admin removes their raise, with the reason if one was given. */
async function tellFounder(ownerId: string, title: string, refunded: boolean, reason: string) {
  const why = reason ? `\n\n${reason}` : '';
  const body = refunded
    ? L(
        `3JN Fund removed ${title} from the platform. Every investor who paid is being refunded in full.${why}\n\nQuestions? Write to support@3jncrowdfunding.com.`,
        `3JN Fund a retiré ${title} de la plateforme. Chaque investisseur ayant payé est intégralement remboursé.${why}\n\nDes questions ? Écrivez à support@3jncrowdfunding.com.`,
        { es: `3JN Fund retiró ${title} de la plataforma. A cada inversor que pagó se le reembolsa la totalidad.${why}\n\n¿Preguntas? Escriba a support@3jncrowdfunding.com.`, pt: `A 3JN Fund removeu ${title} da plataforma. Todos os investidores que pagaram estão a ser reembolsados na totalidade.${why}\n\nDúvidas? Escreva para support@3jncrowdfunding.com.`, sw: `3JN Fund imeondoa ${title} kwenye jukwaa. Kila mwekezaji aliyelipa anarejeshewa pesa zote.${why}\n\nMaswali? Andika kwa support@3jncrowdfunding.com.`, ar: `أزالت 3JN Fund ${title} من المنصة. تتم إعادة المبلغ كاملًا إلى كل مستثمر دفع.${why}\n\nلديك أسئلة؟ راسلنا على support@3jncrowdfunding.com.` },
      )
    : L(
        `3JN Fund removed ${title} from the platform.${why}\n\nQuestions? Write to support@3jncrowdfunding.com.`,
        `3JN Fund a retiré ${title} de la plateforme.${why}\n\nDes questions ? Écrivez à support@3jncrowdfunding.com.`,
        { es: `3JN Fund retiró ${title} de la plataforma.${why}\n\n¿Preguntas? Escriba a support@3jncrowdfunding.com.`, pt: `A 3JN Fund removeu ${title} da plataforma.${why}\n\nDúvidas? Escreva para support@3jncrowdfunding.com.`, sw: `3JN Fund imeondoa ${title} kwenye jukwaa.${why}\n\nMaswali? Andika kwa support@3jncrowdfunding.com.`, ar: `أزالت 3JN Fund ${title} من المنصة.${why}\n\nلديك أسئلة؟ راسلنا على support@3jncrowdfunding.com.` },
      );
  await emit('raise.removed', ownerId, L('Your raise was removed', 'Votre levée a été retirée', { es: 'Su ronda fue retirada', pt: 'A sua captação foi removida', sw: 'Uchangishaji wako umeondolewa', ar: 'تمت إزالة جولة التمويل الخاصة بك' }), body, '/dashboard');
}

/**
 * An admin restores a withdrawn raise. Its investors were refunded, so it comes back to the founder as a draft with
 * nothing raised: the founder can change it and submit it again, and it goes through review like any raise. Refused
 * while a refund or a payment is still in progress. A raise deleted for good no longer exists and cannot be restored.
 */
export async function restoreProject(projectId: string, adminId: string) {
  const db = getDb();
  const p = schema.projects;
  const [project] = await db.select().from(p).where(eq(p.id, projectId));
  if (!project) throw new ApiError(404, 'Project not found.', 'NOT_FOUND');
  if (!project.withdrawnAt) throw new ApiError(409, 'This raise was not withdrawn, so there is nothing to restore.', 'NOT_WITHDRAWN');
  const open = await db
    .select({ id: schema.investments.id })
    .from(schema.investments)
    .where(and(eq(schema.investments.projectId, projectId), inArray(schema.investments.status, ['PAID', 'HELD', 'PAYMENT_PENDING'])))
    .limit(1);
  if (open.length) {
    throw new ApiError(409, 'Refunds or payments for this raise are still in progress. Try again once every investor has been refunded.', 'REFUNDS_PENDING');
  }
  const [restored] = await db
    .update(p)
    .set({ status: 'DRAFT', outcome: null, closedAt: null, withdrawnAt: null, hiddenAt: null, hiddenReason: null, launchedAt: null, endDate: null, submittedAt: null, raisedAmount: 0, investorCount: 0, updatedAt: new Date() })
    .where(and(eq(p.id, projectId), isNotNull(p.withdrawnAt)))
    .returning();
  if (!restored) throw new ApiError(409, 'This raise just changed. Reload the page and try again.', 'CHANGED');
  await audit({ actorId: adminId, action: 'project.restored', entityType: 'project', entityId: projectId, details: { title: project.title, withdrawnAt: project.withdrawnAt.toISOString() } });
  await emit(
    'raise.restored',
    project.ownerId,
    L('Your raise is back', 'Votre levée est de retour', { es: 'Su ronda ha vuelto', pt: 'A sua captação está de volta', sw: 'Uchangishaji wako umerudi', ar: 'عادت جولة التمويل الخاصة بك' }),
    L(
      `3JN Fund restored ${project.title}. It is back in your dashboard as a draft: investors were refunded, so it starts again from zero. Check it, change anything you need, and submit it for review when you are ready.`,
      `3JN Fund a restauré ${project.title}. Elle est de retour dans votre tableau de bord en brouillon : les investisseurs ont été remboursés, elle repart donc de zéro. Vérifiez-la, modifiez ce qu’il faut et soumettez-la à l’examen quand vous êtes prêt.`,
      {
        es: `3JN Fund restauró ${project.title}. Vuelve a su panel como borrador: los inversores fueron reembolsados, así que empieza de nuevo desde cero. Revísela, cambie lo que necesite y envíela a revisión cuando esté listo.`,
        pt: `A 3JN Fund restaurou ${project.title}. Está de volta ao seu painel como rascunho: os investidores foram reembolsados, por isso recomeça do zero. Reveja-a, altere o que for preciso e envie-a para análise quando estiver pronto.`,
        sw: `3JN Fund imerejesha ${project.title}. Imerudi kwenye dashibodi yako kama rasimu: wawekezaji walirejeshewa pesa, kwa hiyo inaanza upya kutoka sifuri. Ikague, badilisha unachohitaji, na uiwasilishe kwa ukaguzi ukiwa tayari.`,
        ar: `استعادت 3JN Fund ‏${project.title}. عادت إلى لوحة التحكم الخاصة بك كمسودة: تمت إعادة الأموال إلى المستثمرين، لذا تبدأ من جديد من الصفر. راجعها وغيّر ما تحتاج إليه وأرسلها للمراجعة عندما تكون جاهزًا.`,
      },
    ),
    '/dashboard',
  );
  return restored;
}
