import 'server-only';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

declare global {
  // Reuse the pool across hot reloads in development.
  // eslint-disable-next-line no-var
  var __jnPool: Pool | undefined;
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. See .env.example.');
  }
  return new Pool({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
}

let _db: Database | undefined;

export function getDb(): Database {
  if (!_db) {
    const pool = globalThis.__jnPool ?? createPool();
    if (process.env.NODE_ENV !== 'production') globalThis.__jnPool = pool;
    _db = drizzle(pool, { schema });
  }
  return _db;
}

export { schema };
