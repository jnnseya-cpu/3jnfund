/* Applies pending SQL migrations from ./drizzle. Usage: npm run db:migrate */
import '../src/load-env';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

async function main() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    throw new Error(
      process.env.VERCEL
        ? 'No database is connected. In Vercel: Storage > Create Database (Neon Postgres) > connect it to this project, then redeploy.'
        : 'DATABASE_URL is not set'
    );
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
