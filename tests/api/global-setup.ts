import { spawn, type ChildProcess } from 'node:child_process';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

export const TEST_PORT = 3100;
const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://jnfund:jnfund_dev@localhost:5432/jnfund_test';

let server: ChildProcess | undefined;

export async function setup() {
  // Fresh schema for every run.
  const pool = new Pool({ connectionString: TEST_DB });
  await pool.query('drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade;');
  await migrate(drizzle(pool), { migrationsFolder: './packages/backend/drizzle' });
  await pool.end();

  server = spawn('npx', ['next', 'start', '-p', String(TEST_PORT)], {
    cwd: 'apps/web',
    env: {
      ...process.env,
      DATABASE_URL: TEST_DB,
      PAYMENTS_SIMULATE: 'true',
      AI_FAKE_PROVIDER_FILE: new URL('./ai-fixtures.json', import.meta.url).pathname,
      ANTHROPIC_API_KEY: '',
      OPENAI_API_KEY: '',
      CRON_SECRET: 'test-cron-secret',
      STRIPE_SECRET_KEY: '',
      GEMINI_API_KEY: '',
      WELCOME_BONUS_ACU: '100',
      NODE_ENV: 'production',
      TRUST_PROXY: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  server.stdout?.on('data', (d) => (log += d));
  server.stderr?.on('data', (d) => (log += d));

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://localhost:${TEST_PORT}/api/v1/auth/me`);
      if (r.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Test server did not start. Did you run "npm run build"?\n${log}`);
}

export async function teardown() {
  if (server?.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      server.kill('SIGTERM');
    }
  }
}
