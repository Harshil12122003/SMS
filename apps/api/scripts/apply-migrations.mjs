import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: resolve(import.meta.dirname, '../.env') });

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('DATABASE_URL is missing in apps/api/.env');
  process.exit(1);
}

const migrationsDir = resolve(import.meta.dirname, '../../../supabase/migrations');
const files = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const client = new pg.Client({
  connectionString: dbUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
  console.log('Connected to PostgreSQL staging database.');

  await client.query(`
    CREATE TABLE IF NOT EXISTS public._app_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const appliedRes = await client.query('SELECT filename FROM public._app_migrations');
  const appliedSet = new Set(appliedRes.rows.map((r) => r.filename));

  for (const file of files) {
    if (appliedSet.has(file)) {
      console.log(`SKIP (already applied): ${file}`);
      continue;
    }

    const sql = readFileSync(resolve(migrationsDir, file), 'utf-8');
    console.log(`APPLYING: ${file} ...`);
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO public._app_migrations (filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`APPLIED OK: ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      console.error(`FAILED on ${file}:`, err instanceof Error ? err.message : err);
      process.exit(1);
    }
  }

  // Reload PostgREST schema cache so supabase-js immediately sees all new tables
  await client.query(`NOTIFY pgrst, 'reload schema';`);
  console.log('All migrations verified and PostgREST schema cache reload notified.');
} finally {
  await client.end();
}
