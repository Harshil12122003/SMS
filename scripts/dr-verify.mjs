#!/usr/bin/env node
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');

const REQUIRED_TABLES = [
  'users',
  'platform_roles',
  'mandals',
  'user_mandal_memberships',
  'members',
  'member_karyakar_assignments',
  'member_status_history',
  'sabha_events',
  'attendance',
  'attendance_audit_logs',
  'sabha_visitors',
  'audit_logs',
  'support_access_sessions',
  'platform_settings',
  'mandal_settings',
];

export function validateStagingDbTarget(stagingUrl, prodUrl) {
  if (!stagingUrl || !stagingUrl.trim()) {
    throw new Error('STAGING_DATABASE_URL is required. Refusing to run DR verification.');
  }
  let parsedStaging;
  try {
    parsedStaging = new URL(stagingUrl);
  } catch {
    throw new Error('STAGING_DATABASE_URL is not a valid URL.');
  }
  if (prodUrl && prodUrl.trim()) {
    try {
      const parsedProd = new URL(prodUrl);
      if (
        parsedStaging.hostname === parsedProd.hostname &&
        parsedStaging.pathname === parsedProd.pathname
      ) {
        throw new Error(
          'SAFETY BLOCK: STAGING_DATABASE_URL points to the same database host/name as DATABASE_URL (production).'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('SAFETY BLOCK:')) throw err;
    }
  }
  return parsedStaging;
}

export async function runDrVerification(stagingUrl, prodUrl) {
  validateStagingDbTarget(stagingUrl, prodUrl);

  const client = new Client({
    connectionString: stagingUrl,
    ssl: stagingUrl.includes('localhost') || stagingUrl.includes('127.0.0.1')
      ? false
      : { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    const tablesRes = await client.query(
      `SELECT tablename, rowsecurity
       FROM pg_tables
       WHERE schemaname = 'public'
         AND tablename = ANY($1::text[])`,
      [REQUIRED_TABLES]
    );

    const foundMap = new Map(tablesRes.rows.map((r) => [r.tablename, Boolean(r.rowsecurity)]));
    const missingTables = REQUIRED_TABLES.filter((t) => !foundMap.has(t));
    const rlsDisabled = REQUIRED_TABLES.filter((t) => foundMap.get(t) === false);

    const counts = {};
    for (const table of REQUIRED_TABLES) {
      if (!foundMap.has(table)) continue;
      const res = await client.query(`SELECT count(*)::int AS total FROM public."${table}"`);
      counts[table] = res.rows[0]?.total ?? 0;
    }

    const integrityRes = await client.query(`
      SELECT
        (SELECT count(*)::int FROM public.attendance a
         LEFT JOIN public.sabha_events se ON se.id = a.sabha_event_id
         WHERE se.id IS NULL) AS orphan_attendance_events,
        (SELECT count(*)::int FROM public.attendance a
         LEFT JOIN public.members m ON m.id = a.member_id
         WHERE m.id IS NULL) AS orphan_attendance_members,
        (SELECT count(*)::int FROM public.members m
         LEFT JOIN public.mandals md ON md.id = m.mandal_id
         WHERE md.id IS NULL) AS orphan_member_mandals
    `);

    const integrity = integrityRes.rows[0];
    const ok =
      missingTables.length === 0 &&
      rlsDisabled.length === 0 &&
      integrity.orphan_attendance_events === 0 &&
      integrity.orphan_attendance_members === 0 &&
      integrity.orphan_member_mandals === 0;

    return {
      ok,
      checkedTables: REQUIRED_TABLES.length,
      missingTables,
      rlsDisabled,
      counts,
      integrity,
    };
  } finally {
    await client.end();
  }
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  runDrVerification(process.env.STAGING_DATABASE_URL, process.env.DATABASE_URL)
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) process.exit(1);
    })
    .catch((err) => {
      console.error('[DR Verify Error]', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
