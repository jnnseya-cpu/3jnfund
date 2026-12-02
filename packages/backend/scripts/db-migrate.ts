/* Applies pending SQL migrations from ./drizzle. Usage: npm run db:migrate */
import '../src/load-env';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

async function main() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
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
  await pool.end();
  console.log('Migrations applied.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
