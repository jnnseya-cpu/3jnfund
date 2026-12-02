import { spawn, type ChildProcess } from 'node:child_process';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { writeFileSync } from 'node:fs';
import { Pool } from 'pg';
import { OUTBOX } from './helpers';
import { startFakePlaid, FAKE_PLAID_PORT } from './fake-plaid';
import type { Server } from 'node:http';

export const TEST_PORT = 3100;
export const WEB_PORT = 3101;
const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://jnfund:jnfund_dev@localhost:5432/jnfund_test';

let server: ChildProcess | undefined;
let web: ChildProcess | undefined;
let fakePlaid: Server | undefined;

export async function setup() {
  // Fresh schema for every run.
  const pool = new Pool({ connectionString: TEST_DB });
  await pool.query('drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade;');
  await migrate(drizzle(pool), { migrationsFolder: './packages/backend/drizzle' });
  await pool.end();
  writeFileSync(OUTBOX, '');
  fakePlaid = await startFakePlaid();

  const env = {
      ...process.env,
      DATABASE_URL: TEST_DB,
      PAYMENTS_SIMULATE: 'true',
      AI_FAKE_PROVIDER_FILE: new URL('./ai-fixtures.json', import.meta.url).pathname,
      FX_RATES_FILE: new URL('./fx-rates.json', import.meta.url).pathname,
      EMAIL_OUTBOX_FILE: OUTBOX,
      PLAID_CLIENT_ID: 'test-client',
      PLAID_SECRET: 'test-secret',
      PLAID_BASE_URL: `http://127.0.0.1:${FAKE_PLAID_PORT}`,
      ANTHROPIC_API_KEY: '',
      OPENAI_API_KEY: '',
      CRON_SECRET: 'test-cron-secret',
      NICHEFINDER_API_KEY: 'test-nichefinder-key',
      INTERNAL_BASE_URL: 'http://127.0.0.1:3100',
      STRIPE_SECRET_KEY: '',
      GEMINI_API_KEY: '',
      WELCOME_BONUS_ACU: '100',
      NODE_ENV: 'production',
      TRUST_PROXY: 'true',
  };

  // Single-service mode (as on Vercel): the website alone, running the backend inside it,
  // serves the whole API on the test port. `npm run test:api:combined`.
  if (process.env.API_TEST_TARGET === 'web') {
    web = spawn('npx', ['next', 'start', '-p', String(TEST_PORT)], {
      cwd: 'apps/web',
      env: { ...env, BACKEND_URL: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    let combinedLog = '';
    web.stdout?.on('data', (d) => (combinedLog += d));
    web.stderr?.on('data', (d) => (combinedLog += d));
    await waitFor(`http://localhost:${TEST_PORT}/api/v1/auth/me`, () => `Web app did not start. Did you run "npm run build:web"?\n${combinedLog}`);
    return;
  }

  // The API tests talk to the standalone backend service directly (built by `npm run test:api`).
  server = spawn(process.execPath, ['packages/backend/dist/server.mjs'], {
    env: { ...env, PORT: String(TEST_PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  server.stdout?.on('data', (d) => (log += d));
  server.stderr?.on('data', (d) => (log += d));
  await waitFor(`http://localhost:${TEST_PORT}/api/v1/auth/me`, () => `Backend did not start. Did you run "npm run build:backend"?\n${log}`);

  // The web app, pointed at the backend, to test pages and the /api proxy end to end.
  web = spawn('npx', ['next', 'start', '-p', String(WEB_PORT)], {
    cwd: 'apps/web',
    env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${TEST_PORT}`, NODE_ENV: 'production', DATABASE_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let webLog = '';
  web.stdout?.on('data', (d) => (webLog += d));
  web.stderr?.on('data', (d) => (webLog += d));
  await waitFor(`http://localhost:${WEB_PORT}/api/v1/auth/me`, () => `Web app did not start. Did you run "npm run build:web"?\n${webLog}`);
}

async function waitFor(url: string, fail: () => string) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(fail());
}

function stop(p?: ChildProcess) {
  if (!p?.pid) return;
  try {
    process.kill(-p.pid, 'SIGTERM');
  } catch {
    p.kill('SIGTERM');
  }
}

export async function teardown() {
  fakePlaid?.close();
  stop(web);
  stop(server);
}
