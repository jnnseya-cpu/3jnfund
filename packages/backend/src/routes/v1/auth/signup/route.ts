import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson, rateLimitIp, clientIp, ApiError } from '@3jn/backend/http';
import { createSession, hashPassword, toPublicUser } from '@3jn/backend/auth';
import { adjustAcu, WELCOME_BONUS_ACU } from '@3jn/backend/wallet';
import { audit } from '@3jn/backend/audit';
import { emit, L } from '@3jn/backend/comms';
import { emailSchema, passwordSchema, countrySchema } from '@3jn/backend/validation';
import { requestLang } from '@3jn/backend/request-lang';
import { assertHuman } from '@3jn/backend/human-check';
import { sendVerificationEmail } from '@3jn/backend/email-verify';

const body = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().trim().min(2, 'Enter your full name.').max(200),
  // Staff roles can never be self-assigned.
  role: z.enum(['INVESTOR', 'PROJECT_OWNER']).default('INVESTOR'),
  country: countrySchema,
  phone: z.string().trim().max(40).optional(),
  /** The answer from the "I am human" widget (when the check is set up). */
  humanToken: z.string().max(4096).optional(),
});

export const POST = route(async (req) => {
  await rateLimitIp(req, 'signup', 10, 60 * 60_000);
  const input = await readJson(req, body);
  await assertHuman(req, input.humanToken);
  const db = getDb();

  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, input.email)).limit(1);
  if (existing.length) {
    throw new ApiError(409, 'An account with this email already exists. Try signing in instead.', 'EMAIL_TAKEN');
  }

  const passwordHash = await hashPassword(input.password);
  const user = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(schema.users)
      .values({
        email: input.email,
        passwordHash,
        name: input.name,
        role: input.role,
        country: input.country ?? null,
        phone: input.phone || null,
        // Emails and notices follow the language the person signed up in.
        preferredLanguage: requestLang(req),
      })
      .returning();
    if (WELCOME_BONUS_ACU > 0) {
      await adjustAcu({ userId: u.id, amount: WELCOME_BONUS_ACU, type: 'WELCOME_BONUS', note: 'Welcome bonus' }, tx);
    }
    return u;
  }).catch((e) => {
    // Unique violation from a concurrent signup with the same email.
    if (e?.code === '23505') throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
    throw e;
  });

  await createSession(user.id);
  await audit({ actorId: user.id, action: 'user.signup', entityType: 'user', entityId: user.id, details: { role: user.role }, ip: clientIp(req) });
  await emit('account.welcome', user.id, L('Welcome to 3JN Fund', 'Bienvenue sur 3JN Fund', { es: 'Bienvenido a 3JN Fund', pt: 'Bem-vindo à 3JN Fund', sw: 'Karibu 3JN Fund', ar: 'مرحبًا بك في 3JN Fund' }), L('Complete identity verification to start investing or raising.', 'Vérifiez votre identité pour commencer à investir ou à lever des fonds.', { es: 'Complete la verificación de identidad para empezar a invertir o recaudar fondos.', pt: 'Conclua a verificação de identidade para começar a investir ou angariar fundos.', sw: 'Kamilisha uthibitishaji wa utambulisho ili uanze kuwekeza au kuchangisha mtaji.', ar: 'أكمل التحقق من هويتك لبدء الاستثمار أو جمع التمويل.' }), '/kyc');

  // The link to confirm the email address (needed to submit a raise or invest). A failure here never blocks sign-up.
  await sendVerificationEmail(user).catch(() => false);
  const [fresh] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
  return json({ user: toPublicUser(fresh) }, 201);
});
