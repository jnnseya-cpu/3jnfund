/*
 * Applies pending SQL migrations from ./drizzle. Usage: npm run db:migrate
 * Runs on every deployment. When ADMIN_EMAIL and ADMIN_PASSWORD are set, it also
 * makes sure that super-admin account exists (see ensureAdmin).
 */
import '../src/load-env';
import { randomBytes, scrypt as _scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

async function main() {
  // Migrations use the direct connection when the host provides one (Neon's pooler can
  // interfere with the locks migrations take); the app itself uses the pooled DATABASE_URL.
  const url =
    process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    if (process.env.VERCEL) {
      // Let the first deployment succeed; tables are created on the next deployment after a database is connected.
      console.warn('\n⚠ No database connected yet: skipping migrations. In Vercel: Storage > Create Database (Neon) > connect it to this project, then redeploy.\n');
      return;
    }
    throw new Error('DATABASE_URL is not set');
  }
  const pool = new Pool({ connectionString: url, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined });
  await migrate(drizzle(pool), { migrationsFolder: './drizzle' });
  console.log('Migrations applied.');
  await ensureAdmin(pool);
  await pool.end();
}

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;

/** Same format as the app's own password hashing (packages/backend/src/auth.ts). */
async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
}

/**
 * The first admin, from settings: ADMIN_EMAIL, ADMIN_PASSWORD, optional ADMIN_NAME.
 * - No account with that email: created as SUPER_ADMIN.
 * - An existing non-admin account (e.g. someone registered that email first): made
 *   SUPER_ADMIN with ADMIN_PASSWORD, and all its sessions are signed out.
 * - Already SUPER_ADMIN: left alone, so a password changed later on the site is kept.
 */
async function ensureAdmin(pool: Pool) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password) return;
  if (!email || !email.includes('@') || !password) {
    console.warn('⚠ Admin account not set up: set both ADMIN_EMAIL and ADMIN_PASSWORD.');
    return;
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    console.warn('⚠ Admin account not set up: ADMIN_PASSWORD needs at least 8 characters, with a letter and a number.');
    return;
  }
  const name = process.env.ADMIN_NAME?.trim() || 'Administrator';
  const { rows } = await pool.query<{ id: string; role: string }>('select id, role from users where email = $1', [email]);
  if (rows[0]?.role === 'SUPER_ADMIN') {
    console.log(`Admin account ${email} already exists (password unchanged).`);
    return;
  }
  const hash = await hashPassword(password);
  if (rows[0]) {
    await pool.query(
      // Whoever registered this email before keeps nothing that could control the admin account: no two-step
      // sign-in of theirs, no payout account, no reset link.
      `update users set role = 'SUPER_ADMIN', password_hash = $2, kyc_status = 'APPROVED', account_status = 'ACTIVE',
         totp_secret_enc = null, totp_pending_enc = null, totp_enabled_at = null, totp_last_step = null, totp_recovery_hashes = null,
         stripe_account_id = null, stripe_connect_status = 'NOT_STARTED', updated_at = now() where id = $1`,
      [rows[0].id, hash]
    );
    // Sign out every device of the account that held this email before.
    await pool.query('delete from sessions where user_id = $1', [rows[0].id]);
    await pool.query('delete from password_resets where user_id = $1', [rows[0].id]);
    console.log(`Existing account ${email} is now the super admin (password set from ADMIN_PASSWORD).`);
  } else {
    await pool.query(
      `insert into users (email, password_hash, name, role, kyc_status, profile_status) values ($1, $2, $3, 'SUPER_ADMIN', 'APPROVED', 'COMPLETE')`,
      [email, hash, name]
    );
    console.log(`Admin account created: ${email}. Sign in with ADMIN_PASSWORD.`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
