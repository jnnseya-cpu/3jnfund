import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimit, ApiError } from '@3jn/backend/http';
import { requireUser } from '@3jn/backend/auth';
import { toPublicKyc } from '@3jn/backend/kyc';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';
import { onKycSubmitted } from '@3jn/backend/agents/triggers';

const fileId = z.string().uuid();
const body = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name.').max(120),
  lastName: z.string().trim().min(1, 'Enter your last name.').max(120),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.'),
  country: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5, 'Enter your address.').max(500),
  documentType: z.enum(['passport', 'national_id', 'driving_licence']),
  documentFrontFileId: fileId,
  documentBackFileId: fileId.optional(),
  selfieFileId: fileId,
  proofOfAddressFileId: fileId.optional(),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  rateLimit(`kyc:${user.id}`, 5, 60 * 60_000);
  const input = await readJson(req, body);

  if (user.kycStatus === 'APPROVED') throw new ApiError(400, 'Your identity is already verified.', 'ALREADY_VERIFIED');
  if (user.kycStatus === 'SUBMITTED') throw new ApiError(400, 'Your verification is already being reviewed.', 'ALREADY_SUBMITTED');

  const age = (Date.now() - new Date(input.dateOfBirth).getTime()) / (365.25 * 86400_000);
  if (!(age >= 18 && age < 120)) throw new ApiError(400, 'You must be at least 18 years old to use 3JN Fund.', 'UNDERAGE');

  // Every referenced document must be a KYC upload owned by this user.
  const ids = [input.documentFrontFileId, input.documentBackFileId, input.selfieFileId, input.proofOfAddressFileId].filter(Boolean) as string[];
  const db = getDb();
  const owned = await db
    .select({ id: schema.files.id })
    .from(schema.files)
    .where(and(inArray(schema.files.id, ids), eq(schema.files.ownerId, user.id), eq(schema.files.purpose, 'kyc')));
  if (owned.length !== new Set(ids).size) throw new ApiError(400, 'One of the documents could not be found. Please upload it again.', 'BAD_FILE');

  const app = await db.transaction(async (tx) => {
    const [k] = await tx
      .insert(schema.kycApplications)
      .values({ userId: user.id, status: 'SUBMITTED', ...input })
      .returning();
    await tx.update(schema.users).set({ kycStatus: 'SUBMITTED', updatedAt: new Date() }).where(eq(schema.users.id, user.id));
    return k;
  });

  await audit({ actorId: user.id, action: 'kyc.submitted', entityType: 'kyc', entityId: app.id });
  await emit('kyc.submitted', user.id, L('Verification submitted', 'Vérification envoyée', { es: 'Verificación enviada', pt: 'Verificação enviada', sw: 'Uthibitishaji umewasilishwa', ar: 'تم إرسال طلب التحقق' }), L('We are reviewing your documents. This usually takes one to two working days.', 'Nous examinons vos documents. Cela prend généralement un à deux jours ouvrés.', { es: 'Estamos revisando sus documentos. Esto suele tardar de uno a dos días hábiles.', pt: 'Estamos a analisar os seus documentos. Normalmente demora um a dois dias úteis.', sw: 'Tunakagua nyaraka zako. Kwa kawaida huchukua siku moja hadi mbili za kazi.', ar: 'نحن نراجع مستنداتك. يستغرق ذلك عادةً من يوم إلى يومَي عمل.' }), '/kyc');
  onKycSubmitted(app.id);
  return json(toPublicKyc(app, user), 201);
});
