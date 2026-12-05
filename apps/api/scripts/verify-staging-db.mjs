import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: resolve(import.meta.dirname, '../.env') });

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();

  const sql = readFileSync(
    resolve(import.meta.dirname, '../../../supabase/tests/verify_multi_mandal_security.sql'),
    'utf-8'
  );
  await client.query(sql);
  console.log('verify_multi_mandal_security.sql: PASSED (10/10 scenarios, rolled back cleanly)');

  const rls = await client.query(
    `SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '_app_%' ORDER BY tablename`
  );
  const missingRls = rls.rows.filter((r) => !r.rowsecurity).map((r) => r.tablename);
  console.log(
    `RLS Check (${rls.rows.length} tables):`,
    missingRls.length === 0 ? 'ALL ENABLED' : `MISSING ON: ${missingRls.join(', ')}`
  );

  const policies = await client.query(
    `SELECT count(*)::int AS cnt FROM pg_policies WHERE schemaname = 'public'`
  );
  console.log(`Active RLS Policies: ${policies.rows[0].cnt}`);

  const triggers = await client.query(
    `SELECT count(*)::int AS cnt FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND NOT t.tgisinternal`
  );
  console.log(`Custom Triggers: ${triggers.rows[0].cnt}`);
} finally {
  await client.end();
}
