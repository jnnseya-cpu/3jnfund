/**
 * Creates (or promotes) a staff account.
 *   npm run create-admin -- --email you@company.com --name "Your Name" [--role SUPER_ADMIN]
 * A strong random password is generated and printed once unless ADMIN_PASSWORD is set.
 */
import '../src/load-env';
import { randomBytes, scrypt as _scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { Pool } from 'pg';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;
const ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER', 'SUPPORT', 'ACCOUNTING_OPERATOR'];

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function hash(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function main() {
  const email = arg('email')?.trim().toLowerCase();
  const name = arg('name') ?? 'Administrator';
  const role = (arg('role') ?? 'SUPER_ADMIN').toUpperCase();
  if (!email || !email.includes('@')) {
    throw new Error('Usage: npm run create-admin -- --email you@company.com --name "Your Name" [--role SUPER_ADMIN]');
  }
  if (!ROLES.includes(role)) throw new Error(`--role must be one of ${ROLES.join(', ')}`);

  const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString('base64url');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  const passwordHash = await hash(password);
  const res = await pool.query(
    `insert into users (email, password_hash, name, role, kyc_status, profile_status)
     values ($1, $2, $3, $4, 'APPROVED', 'COMPLETE')
     on conflict (email) do update set role = excluded.role, password_hash = excluded.password_hash,
       totp_secret_enc = null, totp_pending_enc = null, totp_enabled_at = null, totp_last_step = null, totp_recovery_hashes = null,
       stripe_account_id = null, stripe_connect_status = 'NOT_STARTED', updated_at = now()
     returning id`,
    [email, passwordHash, name, role]
  );
  await pool.end();
  console.log(`\n${role} account ready: ${email} (id ${res.rows[0].id})`);
  if (!process.env.ADMIN_PASSWORD) {
    console.log(`Temporary password: ${password}\nSign in and change it from Account settings.\n`);
  }
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
