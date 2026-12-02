import 'server-only';
import { createHash } from 'node:crypto';
import { and, eq, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';
import { audit } from './audit';
import { emit, emitToStaff, L } from './comms';
import { AGREEMENT_KINDS, REQUEST_DUE_DAYS, SIGN_DUE_DAYS, STANDARD_FOUNDER_DOCS, docKind, type AgreementKind, type DocKind } from '@3jn/shared/documents';
import { TEMPLATE_VERSION, renderAgreement, type TemplateFacts } from './agreement-templates';
import { payoutSplit } from './lifecycle-math';

const DAY = 86400_000;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/* -------------------------------------------------------------------------- */
/* Document requests                                                           */
/* -------------------------------------------------------------------------- */

/** Asks the founder for the standard company documents when a raise is submitted (once per raise). */
export async function requestStandardFounderDocs(projectId: string) {
  const db = getDb();
  const [project] = await db.select({ id: schema.projects.id, ownerId: schema.projects.ownerId, title: schema.projects.title }).from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!project) return 0;
  const dueAt = new Date(Date.now() + REQUEST_DUE_DAYS * DAY);
  const created = await db
    .insert(schema.documentRequests)
    .values(STANDARD_FOUNDER_DOCS.map((d) => ({ userId: project.ownerId, projectId, kind: d.kind, title: docKind(d.kind).label, message: docKind(d.kind).hint, required: d.required, dueAt })))
    .onConflictDoNothing()
    .returning({ id: schema.documentRequests.id });
  if (created.length) {
    await emit('documents.requested', project.ownerId, L('Company documents needed', 'Documents de l’entreprise requis', { es: 'Se necesitan documentos de la empresa', pt: 'Documentos da empresa necessários', sw: 'Nyaraka za kampuni zinahitajika', ar: 'مطلوب مستندات الشركة' }), L(`To list and pay out ${project.title}, please upload ${created.length} company documents in Documents.`, `Pour publier ${project.title} et vous verser les fonds, veuillez envoyer ${created.length} documents de l’entreprise dans Documents.`, { es: `Para publicar ${project.title} y recibir los fondos, suba ${created.length} documentos de la empresa en Documentos.`, pt: `Para publicar ${project.title} e receber os fundos, carregue ${created.length} documentos da empresa em Documentos.`, sw: `Ili kuchapisha ${project.title} na kupokea fedha, tafadhali pakia nyaraka ${created.length} za kampuni katika Nyaraka.`, ar: `لنشر ${project.title} وتحويل الأموال إليك، يُرجى رفع ${created.length} من مستندات الشركة في قسم المستندات.` }), '/dashboard/documents');
  }
  return created.length;
}

/** Staff ask a user for a document. */
export async function createRequest(by: string, input: { userId: string; projectId?: string | null; kind: DocKind; title?: string; message?: string; required?: boolean; dueInDays?: number }) {
  const db = getDb();
  const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, input.userId));
  if (!user) throw new ApiError(404, 'That user was not found.', 'NOT_FOUND');
  if (input.projectId) {
    const [p] = await db.select({ ownerId: schema.projects.ownerId }).from(schema.projects).where(eq(schema.projects.id, input.projectId));
    if (!p) throw new ApiError(404, 'That project was not found.', 'NOT_FOUND');
  }
  const k = docKind(input.kind);
  const title = input.title?.trim() || k.label;
  const values = {
    userId: input.userId,
    projectId: input.projectId ?? null,
    kind: input.kind,
    title,
    message: input.message?.trim() || k.hint,
    required: input.required ?? true,
    dueAt: new Date(Date.now() + (input.dueInDays ?? REQUEST_DUE_DAYS) * DAY),
    requestedBy: by,
  };
  // The same standard document on the same raise reopens the existing request instead of duplicating it.
  const [row] = await db
    .insert(schema.documentRequests)
    .values(values)
    .onConflictDoUpdate({
      target: [schema.documentRequests.projectId, schema.documentRequests.kind],
      targetWhere: sql`${schema.documentRequests.projectId} is not null and ${schema.documentRequests.kind} <> 'OTHER'`,
      set: { ...values, status: 'REQUESTED', fileIds: [], reviewNote: null, updatedAt: new Date() },
    })
    .returning();
  await audit({ actorId: by, action: 'documents.requested', entityType: 'document_request', entityId: row.id, details: { userId: input.userId, kind: input.kind } });
  await emit('documents.requested', input.userId, L(`Document needed: ${title}`, `Document requis : ${title}`, { es: `Documento necesario: ${title}`, pt: `Documento necessário: ${title}`, sw: `Hati inahitajika: ${title}`, ar: `مستند مطلوب: ${title}` }), values.message || L('Please upload it in Documents.', 'Veuillez l’envoyer dans Documents.', { es: 'Súbalo en Documentos.', pt: 'Carregue-o em Documentos.', sw: 'Tafadhali ipakie katika Nyaraka.', ar: 'يُرجى رفعه في قسم المستندات.' }), '/dashboard/documents');
  return row;
}

/** The user uploads files for a request (files must be theirs). */
export async function submitRequest(userId: string, requestId: string, fileIds: string[], note?: string) {
  const db = getDb();
  const [r] = await db.select().from(schema.documentRequests).where(and(eq(schema.documentRequests.id, requestId), eq(schema.documentRequests.userId, userId)));
  if (!r) throw new ApiError(404, 'Request not found.', 'NOT_FOUND');
  if (!['REQUESTED', 'REJECTED'].includes(r.status)) throw new ApiError(409, r.status === 'ACCEPTED' ? 'This document was already accepted.' : 'This document is already being checked.', 'WRONG_STATE');
  const ids = [...new Set(fileIds)];
  if (!ids.length) throw new ApiError(400, 'Attach at least one file.');
  const owned = await db.select({ id: schema.files.id }).from(schema.files).where(and(inArray(schema.files.id, ids), eq(schema.files.ownerId, userId)));
  if (owned.length !== ids.length) throw new ApiError(400, 'One of the files could not be found.');
  // Uploads for requests stay private, whatever purpose they were uploaded with.
  await db.update(schema.files).set({ isPublic: false }).where(inArray(schema.files.id, ids));
  const [row] = await db
    .update(schema.documentRequests)
    .set({ status: 'SUBMITTED', fileIds: ids, responseNote: note?.trim() || null, submittedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.documentRequests.id, requestId))
    .returning();
  await audit({ actorId: userId, action: 'documents.submitted', entityType: 'document_request', entityId: requestId, details: { files: ids.length } });
  await emitToStaff('documents.submitted', L(`Document to check: ${r.title}`, `Document à vérifier : ${r.title}`, { es: `Documento por revisar: ${r.title}`, pt: `Documento a verificar: ${r.title}`, sw: `Hati ya kukagua: ${r.title}`, ar: `مستند للمراجعة: ${r.title}` }), L('A user uploaded a requested document.', 'Un utilisateur a envoyé un document demandé.', { es: 'Un usuario subió un documento solicitado.', pt: 'Um utilizador carregou um documento pedido.', sw: 'Mtumiaji amepakia hati iliyoombwa.', ar: 'رفع مستخدم مستندًا مطلوبًا.' }), '/dashboard/admin/documents');
  return row;
}

/** Staff accept a document, or send it back with a reason. */
export async function reviewRequest(by: string, requestId: string, decision: 'ACCEPT' | 'REJECT', note?: string) {
  const db = getDb();
  const [r] = await db.select().from(schema.documentRequests).where(eq(schema.documentRequests.id, requestId));
  if (!r) throw new ApiError(404, 'Request not found.', 'NOT_FOUND');
  if (r.status !== 'SUBMITTED') throw new ApiError(409, 'Only uploaded documents can be reviewed.', 'WRONG_STATE');
  if (decision === 'REJECT' && !note?.trim()) throw new ApiError(400, 'Say what needs to change so the user can fix it.');
  const status = decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
  const [row] = await db
    .update(schema.documentRequests)
    .set({ status, reviewNote: note?.trim() || null, reviewedBy: by, reviewedAt: new Date(), updatedAt: new Date(), ...(status === 'REJECTED' ? { dueAt: new Date(Date.now() + 7 * DAY), remindedAt: null } : {}) })
    .where(eq(schema.documentRequests.id, requestId))
    .returning();
  await audit({ actorId: by, action: `documents.${status.toLowerCase()}`, entityType: 'document_request', entityId: requestId, details: { note } });
  if (status === 'ACCEPTED') await emit('documents.accepted', r.userId, L(`Document accepted: ${r.title}`, `Document accepté : ${r.title}`, { es: `Documento aceptado: ${r.title}`, pt: `Documento aceite: ${r.title}`, sw: `Hati imekubaliwa: ${r.title}`, ar: `تم قبول المستند: ${r.title}` }), L('Thank you. Nothing more is needed for this document.', 'Merci. Rien de plus n’est nécessaire pour ce document.', { es: 'Gracias. No se necesita nada más para este documento.', pt: 'Obrigado. Não é necessário mais nada para este documento.', sw: 'Asante. Hakuna kingine kinachohitajika kwa hati hii.', ar: 'شكرًا لك. لا يلزم أي شيء آخر لهذا المستند.' }), '/dashboard/documents');
  else await emit('documents.rejected', r.userId, L(`Please upload again: ${r.title}`, `Veuillez renvoyer : ${r.title}`, { es: `Vuelva a subir: ${r.title}`, pt: `Carregue novamente: ${r.title}`, sw: `Tafadhali pakia tena: ${r.title}`, ar: `يُرجى الرفع مجددًا: ${r.title}` }), note!.trim(), '/dashboard/documents');
  return row;
}

/** Staff cancel a request that is no longer needed. */
export async function cancelRequest(by: string, requestId: string) {
  const [row] = await getDb()
    .update(schema.documentRequests)
    .set({ status: 'CANCELLED', reviewedBy: by, reviewedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.documentRequests.id, requestId), ne(schema.documentRequests.status, 'ACCEPTED')))
    .returning();
  if (!row) throw new ApiError(409, 'Accepted documents cannot be cancelled.', 'WRONG_STATE');
  await audit({ actorId: by, action: 'documents.cancelled', entityType: 'document_request', entityId: requestId });
  return row;
}

/* -------------------------------------------------------------------------- */
/* Agreements                                                                  */
/* -------------------------------------------------------------------------- */

/** Names of agreement kinds in the other languages (English is AGREEMENT_KINDS), for the "please sign" notice. */
const AGREEMENT_KINDS_I18N: Record<'fr' | 'es' | 'pt' | 'sw' | 'ar', Record<AgreementKind, string>> = {
  fr: {
    ISSUER_EQUITY: 'accord d’émetteur (émission d’actions)',
    ISSUER_REVENUE_SHARE: 'accord d’émetteur (partage de revenus)',
    INVESTOR_SUBSCRIPTION: 'accord de souscription',
    INVESTOR_REVENUE_SHARE: 'accord de partage de revenus',
  },
  es: {
    ISSUER_EQUITY: 'contrato de emisor (emisión de acciones)',
    ISSUER_REVENUE_SHARE: 'contrato de emisor (reparto de ingresos)',
    INVESTOR_SUBSCRIPTION: 'contrato de suscripción',
    INVESTOR_REVENUE_SHARE: 'contrato de reparto de ingresos',
  },
  pt: {
    ISSUER_EQUITY: 'acordo de emitente (emissão de ações)',
    ISSUER_REVENUE_SHARE: 'acordo de emitente (partilha de receitas)',
    INVESTOR_SUBSCRIPTION: 'acordo de subscrição',
    INVESTOR_REVENUE_SHARE: 'acordo de partilha de receitas',
  },
  sw: {
    ISSUER_EQUITY: 'mkataba wa mtoaji (utoaji wa hisa)',
    ISSUER_REVENUE_SHARE: 'mkataba wa mtoaji (mgao wa mapato)',
    INVESTOR_SUBSCRIPTION: 'mkataba wa ununuzi wa hisa',
    INVESTOR_REVENUE_SHARE: 'mkataba wa mgao wa mapato',
  },
  ar: {
    ISSUER_EQUITY: 'اتفاقية المُصدِر (إصدار أسهم)',
    ISSUER_REVENUE_SHARE: 'اتفاقية المُصدِر (تقاسم الإيرادات)',
    INVESTOR_SUBSCRIPTION: 'اتفاقية الاكتتاب',
    INVESTOR_REVENUE_SHARE: 'اتفاقية تقاسم الإيرادات',
  },
};

const issuerKind = (type: string): AgreementKind => (type === 'Royalty' ? 'ISSUER_REVENUE_SHARE' : 'ISSUER_EQUITY');
const investorKind = (type: string): AgreementKind => (type === 'Royalty' ? 'INVESTOR_REVENUE_SHARE' : 'INVESTOR_SUBSCRIPTION');

/**
 * Creates the agreements for a raise that succeeded: the founder's issuer agreement and
 * one agreement per paid investment. Safe to run again: existing agreements are kept.
 */
export async function createRaiseAgreements(projectId: string) {
  const db = getDb();
  const [row] = await db
    .select({ p: schema.projects, owner: schema.users })
    .from(schema.projects)
    .innerJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
    .where(eq(schema.projects.id, projectId));
  if (!row || row.p.outcome !== 'SUCCESS') return 0;
  const { p, owner } = row;
  const paid = await db
    .select({ inv: schema.investments, investor: schema.users })
    .from(schema.investments)
    .innerJoin(schema.users, eq(schema.investments.investorId, schema.users.id))
    .where(and(eq(schema.investments.projectId, projectId), eq(schema.investments.status, 'PAID')));
  const split = payoutSplit(p.raisedAmount);
  const base: Omit<TemplateFacts, 'investor'> = {
    project: { ...p, type: p.type as 'Equity' | 'Royalty' },
    founder: { name: p.founderName || owner.name, email: owner.email },
    totalInvested: paid.reduce((s, x) => s + x.inv.amount, 0),
    successFee: split.successFee,
    netToFounder: split.net,
  };

  const items: { key: string; kind: AgreementKind; partyId: string; investmentId: string | null; facts: TemplateFacts }[] = [
    { key: `issuer:${p.id}`, kind: issuerKind(p.type), partyId: owner.id, investmentId: null, facts: base },
    ...paid.map(({ inv, investor }) => ({
      key: `investor:${inv.id}`,
      kind: investorKind(p.type),
      partyId: investor.id,
      investmentId: inv.id,
      facts: { ...base, investor: { name: investor.name, email: investor.email, amount: inv.amount, fee: inv.processingFee, equityPct: inv.equityPercentage, investmentId: inv.id, date: inv.createdAt } },
    })),
  ];

  let created = 0;
  for (const it of items) {
    const ref = `3JN-${p.id.slice(0, 8).toUpperCase()}-${(it.investmentId ?? 'ISSUER').slice(0, 8).toUpperCase()}`;
    const bodyHtml = renderAgreement(it.kind, it.facts, ref);
    const [a] = await db
      .insert(schema.agreements)
      .values({ key: it.key, kind: it.kind, projectId: p.id, investmentId: it.investmentId, partyId: it.partyId, title: `${AGREEMENT_KINDS[it.kind]}: ${p.title}`, templateVersion: TEMPLATE_VERSION, bodyHtml, contentHash: sha256(bodyHtml) })
      .onConflictDoNothing()
      .returning({ id: schema.agreements.id });
    if (!a) continue;
    created++;
    await emit(
      'agreement.ready_to_sign',
      it.partyId,
      L(`Please sign: ${AGREEMENT_KINDS[it.kind]}`, `À signer : ${AGREEMENT_KINDS_I18N.fr[it.kind]}`, { es: `Para firmar: ${AGREEMENT_KINDS_I18N.es[it.kind]}`, pt: `Para assinar: ${AGREEMENT_KINDS_I18N.pt[it.kind]}`, sw: `Tafadhali saini: ${AGREEMENT_KINDS_I18N.sw[it.kind]}`, ar: `يُرجى التوقيع: ${AGREEMENT_KINDS_I18N.ar[it.kind]}` }),
      it.investmentId
        ? L(`${p.title} reached its goal. Sign your agreement within ${SIGN_DUE_DAYS} days so your rights are recorded.`, `${p.title} a atteint son objectif. Signez votre accord sous ${SIGN_DUE_DAYS} jours pour que vos droits soient enregistrés.`, { es: `${p.title} alcanzó su objetivo. Firme su contrato en un plazo de ${SIGN_DUE_DAYS} días para que se registren sus derechos.`, pt: `${p.title} atingiu o seu objetivo. Assine o seu acordo no prazo de ${SIGN_DUE_DAYS} dias para que os seus direitos fiquem registados.`, sw: `${p.title} imefikia lengo lake. Saini mkataba wako ndani ya siku ${SIGN_DUE_DAYS} ili haki zako zirekodiwe.`, ar: `حقق ${p.title} هدفه. وقّع اتفاقيتك خلال ${SIGN_DUE_DAYS} يومًا لتسجيل حقوقك.` })
        : L(`${p.title} reached its goal. Sign the issuer agreement so we can send your funds.`, `${p.title} a atteint son objectif. Signez l’accord d’émetteur pour que nous puissions vous verser les fonds.`, { es: `${p.title} alcanzó su objetivo. Firme el contrato de emisor para que podamos enviarle los fondos.`, pt: `${p.title} atingiu o seu objetivo. Assine o acordo de emitente para que possamos transferir-lhe os fundos.`, sw: `${p.title} imefikia lengo lake. Saini mkataba wa mtoaji ili tuweze kukutumia fedha zako.`, ar: `حقق ${p.title} هدفه. وقّع اتفاقية المُصدِر حتى نتمكن من تحويل أموالك إليك.` }),
      `/dashboard/documents/agreements/${a.id}`
    );
  }
  if (created) await audit({ action: 'agreements.created', entityType: 'project', entityId: p.id, details: { created } });
  return created;
}

/** Signs an agreement: checks the text is unchanged and records who, when, where and how. */
export async function signAgreement(userId: string, agreementId: string, input: { fullName: string; ip: string | null; userAgent: string | null }) {
  const db = getDb();
  const [a] = await db.select().from(schema.agreements).where(eq(schema.agreements.id, agreementId));
  if (!a || a.partyId !== userId) throw new ApiError(404, 'Agreement not found.', 'NOT_FOUND');
  if (a.status === 'SIGNED') throw new ApiError(409, 'You have already signed this agreement.', 'ALREADY_SIGNED');
  if (a.status !== 'PENDING_SIGNATURE') throw new ApiError(409, 'This agreement can no longer be signed.', 'WRONG_STATE');
  if (sha256(a.bodyHtml) !== a.contentHash) throw new ApiError(409, 'This agreement failed its integrity check. Please contact support.', 'INTEGRITY');
  const name = input.fullName.trim().replace(/\s+/g, ' ');
  if (name.length < 3) throw new ApiError(400, 'Type your full name to sign.');
  const signedAt = new Date();
  const signatureHash = sha256([a.contentHash, userId, name, signedAt.toISOString()].join('|'));
  const [row] = await db
    .update(schema.agreements)
    .set({ status: 'SIGNED', signerName: name, signedAt, signerIp: input.ip, signerUserAgent: input.userAgent?.slice(0, 300) ?? null, signatureHash, updatedAt: signedAt })
    .where(and(eq(schema.agreements.id, agreementId), eq(schema.agreements.status, 'PENDING_SIGNATURE')))
    .returning();
  if (!row) throw new ApiError(409, 'This agreement was just signed.', 'ALREADY_SIGNED');
  await audit({ actorId: userId, action: 'agreement.signed', entityType: 'agreement', entityId: agreementId, ip: input.ip, details: { contentHash: a.contentHash, signatureHash, templateVersion: a.templateVersion } });
  return row;
}

/** Staff cancel an agreement (for example a refunded investment). */
export async function voidAgreement(by: string, agreementId: string, reason: string) {
  const [row] = await getDb()
    .update(schema.agreements)
    .set({ status: 'VOID', updatedAt: new Date() })
    .where(and(eq(schema.agreements.id, agreementId), eq(schema.agreements.status, 'PENDING_SIGNATURE')))
    .returning();
  if (!row) throw new ApiError(409, 'Only unsigned agreements can be cancelled.', 'WRONG_STATE');
  await audit({ actorId: by, action: 'agreement.voided', entityType: 'agreement', entityId: agreementId, details: { reason } });
  return row;
}

/* -------------------------------------------------------------------------- */
/* Payout gate and reminders                                                   */
/* -------------------------------------------------------------------------- */

/**
 * What still blocks paying a founder: required company documents not yet accepted,
 * and the issuer agreement not yet signed. Empty when the payout can go ahead.
 */
export async function payoutBlockers(projectId: string): Promise<{ documents: string[]; signature: boolean }> {
  const db = getDb();
  const docs = await db
    .select({ title: schema.documentRequests.title })
    .from(schema.documentRequests)
    .where(and(eq(schema.documentRequests.projectId, projectId), eq(schema.documentRequests.required, true), inArray(schema.documentRequests.status, ['REQUESTED', 'SUBMITTED', 'REJECTED'])));
  const [issuer] = await db.select({ status: schema.agreements.status }).from(schema.agreements).where(eq(schema.agreements.key, `issuer:${projectId}`));
  return { documents: docs.map((d) => d.title), signature: !issuer || issuer.status !== 'SIGNED' };
}

/** Daily: create missing agreements for funded raises, and remind people about overdue items. */
export async function runDocumentChores(now = new Date()) {
  const db = getDb();
  const missing = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(and(eq(schema.projects.outcome, 'SUCCESS'), sql`not exists (select 1 from agreements a where a.key = 'issuer:' || ${schema.projects.id}::text)`))
    .limit(50);
  let agreementsCreated = 0;
  for (const { id } of missing) agreementsCreated += await createRaiseAgreements(id);

  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const overdue = await db
    .update(schema.documentRequests)
    .set({ remindedAt: now })
    .where(and(inArray(schema.documentRequests.status, ['REQUESTED', 'REJECTED']), lt(schema.documentRequests.dueAt, now), or(isNull(schema.documentRequests.remindedAt), lt(schema.documentRequests.remindedAt, weekAgo))))
    .returning({ userId: schema.documentRequests.userId, title: schema.documentRequests.title });
  for (const r of overdue) await emit('documents.overdue', r.userId, L(`Reminder: ${r.title}`, `Rappel : ${r.title}`, { es: `Recordatorio: ${r.title}`, pt: `Lembrete: ${r.title}`, sw: `Kikumbusho: ${r.title}`, ar: `تذكير: ${r.title}` }), L('This document is overdue. Please upload it in Documents.', 'Ce document est en retard. Veuillez l’envoyer dans Documents.', { es: 'Este documento está atrasado. Súbalo en Documentos.', pt: 'Este documento está em atraso. Carregue-o em Documentos.', sw: 'Hati hii imechelewa. Tafadhali ipakie katika Nyaraka.', ar: 'تأخر هذا المستند. يُرجى رفعه في قسم المستندات.' }), '/dashboard/documents');

  const unsigned = await db
    .update(schema.agreements)
    .set({ remindedAt: now })
    .where(and(eq(schema.agreements.status, 'PENDING_SIGNATURE'), lt(schema.agreements.createdAt, new Date(now.getTime() - 3 * DAY)), or(isNull(schema.agreements.remindedAt), lt(schema.agreements.remindedAt, new Date(now.getTime() - 3 * DAY)))))
    .returning({ id: schema.agreements.id, partyId: schema.agreements.partyId, title: schema.agreements.title });
  for (const a of unsigned) await emit('agreement.reminder', a.partyId, L(`Reminder: please sign ${a.title}`, `Rappel : veuillez signer ${a.title}`, { es: `Recordatorio: firme ${a.title}`, pt: `Lembrete: assine ${a.title}`, sw: `Kikumbusho: tafadhali saini ${a.title}`, ar: `تذكير: يُرجى توقيع ${a.title}` }), L('Your signature is still needed.', 'Votre signature est toujours nécessaire.', { es: 'Todavía se necesita su firma.', pt: 'A sua assinatura ainda é necessária.', sw: 'Saini yako bado inahitajika.', ar: 'لا يزال توقيعك مطلوبًا.' }), `/dashboard/documents/agreements/${a.id}`);

  return { agreementsCreated, requestReminders: overdue.length, signatureReminders: unsigned.length };
}
