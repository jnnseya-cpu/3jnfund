import { currencyForCountry } from '@3jn/shared/currency';
import 'server-only';
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { deleteCookie, readCookie, requestHeader, setCookie } from './context';
import { and, eq, gt, lt } from 'drizzle-orm';
import { getDb, schema } from './db';
import type { UserRow } from './db/schema';
import { ApiError, ipFromHeaders } from './http';
import { emailConfirmed } from './email-verify';
import { staffTwoFactorRequired } from './security/totp';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;

export const SESSION_COOKIE = 'jn_session';
const SESSION_DAYS = 30;
/** Sessions are extended when less than this much time is left. */
const SESSION_REFRESH_DAYS = 15;
/** However often it is used, a session ends this long after sign-in: 90 days, or 7 days for staff accounts. */
const SESSION_MAX_DAYS = 90;
const STAFF_SESSION_MAX_DAYS = 7;

/* -------------------------------------------------------------------------- */
/* Passwords                                                                   */
/* -------------------------------------------------------------------------- */

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, keyB64] = parts;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(password.normalize('NFKC'), Buffer.from(saltB64, 'base64'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Used to keep login timing similar whether or not the email exists. */
let dummyHash: Promise<string> | null = null;
export function getDummyHash() {
  dummyHash ??= hashPassword('dummy-password-for-timing');
  return dummyHash;
}

/* -------------------------------------------------------------------------- */
/* Sessions                                                                    */
/* -------------------------------------------------------------------------- */

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

async function clientMeta() {
  return {
    userAgent: requestHeader('user-agent')?.slice(0, 500) ?? null,
    ip: ipFromHeaders(requestHeader),
  };
}

export async function createSession(userId: string) {
  const db = getDb();
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  const meta = await clientMeta();
  await db.insert(schema.sessions).values({ id: hashToken(token), userId, expiresAt, ...meta });
  // Opportunistic cleanup of this user's expired sessions.
  await db.delete(schema.sessions).where(and(eq(schema.sessions.userId, userId), lt(schema.sessions.expiresAt, new Date())));
  await setSessionCookie(token, expiresAt);
  return token;
}

async function setSessionCookie(token: string, expiresAt: Date) {
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== 'true',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function destroySession() {
  const token = readCookie(SESSION_COOKIE);
  if (token) {
    await getDb().delete(schema.sessions).where(eq(schema.sessions.id, hashToken(token)));
  }
  deleteCookie(SESSION_COOKIE);
}

export async function destroyAllSessionsForUser(userId: string) {
  await getDb().delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

/** Returns the signed-in user, or null. Never throws for a missing/expired session. */
export async function getCurrentUser(): Promise<UserRow | null> {
  const token = readCookie(SESSION_COOKIE);
  if (!token) return null;
  const db = getDb();
  const rows = await db
    .select({ user: schema.users, expiresAt: schema.sessions.expiresAt, sessionId: schema.sessions.id, createdAt: schema.sessions.createdAt })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.id, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.user.accountStatus !== 'ACTIVE') return null;
  const hardEnd = row.createdAt.getTime() + (hasStaffRole(row.user) ? STAFF_SESSION_MAX_DAYS : SESSION_MAX_DAYS) * 86400_000;
  if (hardEnd <= Date.now()) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, row.sessionId));
    return null;
  }

  // Sliding expiry, never past the session's absolute end.
  if (row.expiresAt.getTime() - Date.now() < SESSION_REFRESH_DAYS * 86400_000 && row.expiresAt.getTime() < hardEnd) {
    const expiresAt = new Date(Math.min(Date.now() + SESSION_DAYS * 86400_000, hardEnd));
    await db.update(schema.sessions).set({ expiresAt }).where(eq(schema.sessions.id, row.sessionId));
    try {
      await setSessionCookie(token, expiresAt);
    } catch {
      // Cookies cannot be set while rendering a server component; that's fine.
    }
  }
  return row.user;
}

/* -------------------------------------------------------------------------- */
/* Authorisation helpers                                                       */
/* -------------------------------------------------------------------------- */

export type Role = UserRow['role'];

export const STAFF_ROLES: Role[] = ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'SUPPORT', 'ACCOUNTING_OPERATOR'];
export const ADMIN_ROLES: Role[] = ['ADMIN', 'SUPER_ADMIN'];

/** True for a staff account that may use staff powers: two-step sign-in must be on (see staffTwoFactorRequired). */
export function isStaff(user: Pick<UserRow, 'role' | 'totpEnabledAt'>) {
  return hasStaffRole(user) && (!!user.totpEnabledAt || !staffTwoFactorRequired());
}

/** The role alone, whatever the sign-in setup (e.g. staff may never invest). */
export function hasStaffRole(user: Pick<UserRow, 'role'>) {
  return STAFF_ROLES.includes(user.role);
}

export async function requireUser(): Promise<UserRow> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, 'Please sign in to continue.', 'UNAUTHENTICATED');
  return user;
}

export async function requireRole(...roles: Role[]): Promise<UserRow> {
  const user = await requireUser();
  // Super admins can do everything an admin can.
  const allowed = roles.includes(user.role) || (user.role === 'SUPER_ADMIN' && roles.includes('ADMIN'));
  if (!allowed) throw new ApiError(403, 'You do not have permission to do this.', 'FORBIDDEN');
  if (roles.some((r) => STAFF_ROLES.includes(r)) && hasStaffRole(user) && !isStaff(user)) {
    throw new ApiError(403, 'Turn on two-step sign-in in your account security settings to use staff tools.', 'TWO_FACTOR_REQUIRED');
  }
  return user;
}

/* -------------------------------------------------------------------------- */
/* Public representation                                                       */
/* -------------------------------------------------------------------------- */

/** Shape the frontend expects (see src/lib/types.ts `User`). Never includes the password hash. */
export function toPublicUser(u: UserRow) {
  return {
    id: u.id,
    uid: u.id,
    email: u.email,
    name: u.name,
    displayName: u.name,
    role: u.role,
    accountStatus: u.accountStatus,
    profileStatus: u.profileStatus,
    kycStatus: u.kycStatus,
    /** False only while the site can send email and the person has not yet clicked the confirmation link. */
    emailVerified: emailConfirmed(u),
    twoFactorEnabled: !!u.totpEnabledAt,
    twoFactorRequired: hasStaffRole(u) && staffTwoFactorRequired(),
    stripeConnectStatus: u.stripeConnectStatus,
    stripeConnectedAccountId: u.stripeAccountId,
    wallet: {
      totalAcuBalance: u.acuPaidBalance + u.acuPromoBalance,
      paidAcuBalance: u.acuPaidBalance,
      promoAcuBalance: u.acuPromoBalance,
    },
    country: u.country ?? undefined,
    /** Amounts are always USD; this is the currency the user sees equivalents and pays by card in. */
    preferredCurrency: u.preferredCurrency ?? currencyForCountry(u.country),
    preferredLanguage: u.preferredLanguage,
    phone: u.phone ?? undefined,
    bio: u.bio ?? undefined,
    avatarUrl: u.avatarUrl ?? undefined,
    coverImageUrl: u.coverImageUrl ?? undefined,
    risk_tolerance: (u.riskTolerance as 'low' | 'medium' | 'high' | null) ?? undefined,
    createdAt: u.createdAt.toISOString(),
  };
}

export type PublicUser = ReturnType<typeof toPublicUser>;
