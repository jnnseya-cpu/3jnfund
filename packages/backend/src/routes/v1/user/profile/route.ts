import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@3jn/backend/db';
import { route, json, readJson } from '@3jn/backend/http';
import { requireUser, toPublicUser } from '@3jn/backend/auth';
import { countrySchema } from '@3jn/backend/validation';
import { isCurrency } from '@3jn/shared/currency';
import { LANG_CODES } from '@3jn/shared/i18n';

export const dynamic = 'force-dynamic';

export const GET = route(async () => json({ user: toPublicUser(await requireUser()) }));

const body = z
  .object({
    name: z.string().trim().min(2).max(200),
    displayName: z.string().trim().min(2).max(200),
    country: countrySchema,
    phone: z.string().trim().max(40),
    bio: z.string().trim().max(2000),
    avatarUrl: z.string().trim().max(2000),
    coverImageUrl: z.string().trim().max(2000),
    risk_tolerance: z.enum(['low', 'medium', 'high']),
    preferredCurrency: z.string().trim().toUpperCase().refine(isCurrency, 'Choose a supported currency.'),
    preferredLanguage: z.enum(LANG_CODES),
  })
  .partial();

const PATCH_OR_PUT = route(async (req) => {
  const user = await requireUser();
  const input = await readJson(req, body);
  const name = input.name ?? input.displayName;
  const update = {
    ...(name !== undefined && { name }),
    ...(input.country !== undefined && { country: input.country }),
    ...(input.phone !== undefined && { phone: input.phone || null }),
    ...(input.bio !== undefined && { bio: input.bio || null }),
    ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl || null }),
    ...(input.coverImageUrl !== undefined && { coverImageUrl: input.coverImageUrl || null }),
    ...(input.risk_tolerance !== undefined && { riskTolerance: input.risk_tolerance }),
    ...(input.preferredCurrency !== undefined && { preferredCurrency: input.preferredCurrency }),
    ...(input.preferredLanguage !== undefined && { preferredLanguage: input.preferredLanguage }),
  };
  const merged = { ...user, ...update };
  const complete = Boolean(merged.name && merged.country && merged.phone);
  const [updated] = await getDb()
    .update(schema.users)
    .set({ ...update, profileStatus: complete ? 'COMPLETE' : 'INCOMPLETE', updatedAt: new Date() })
    .where(eq(schema.users.id, user.id))
    .returning();
  return json({ user: toPublicUser(updated) });
});

export const PATCH = PATCH_OR_PUT;
export const PUT = PATCH_OR_PUT;
