import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = resolve(process.cwd(), '../..');

describe('Disaster Recovery Safeguards & Documentation', () => {
  it('dr-verify.mjs blocks missing STAGING_DATABASE_URL and blocks production DATABASE_URL reuse', async () => {
    const mod = await import('../../../scripts/dr-verify.mjs');

    expect(() => mod.validateStagingDbTarget(undefined, 'postgresql://user:pass@prod.supabase.co:5432/postgres')).toThrow(
      /STAGING_DATABASE_URL is required/
    );

    expect(() =>
      mod.validateStagingDbTarget(
        'postgresql://user:pass@db.example.supabase.co:5432/postgres',
        'postgresql://other:pass@db.example.supabase.co:5432/postgres'
      )
    ).toThrow(/SAFETY BLOCK/);

    const valid = mod.validateStagingDbTarget(
      'postgresql://user:pass@db.staging.supabase.co:5432/postgres',
      'postgresql://user:pass@db.prod.supabase.co:5432/postgres'
    );
    expect(valid.hostname).toBe('db.staging.supabase.co');
  });

  it('includes Disaster Recovery runbook and SQL integrity verification script', () => {
    const drDocPath = resolve(repoRoot, 'docs/DISASTER_RECOVERY.md');
    const drSqlPath = resolve(repoRoot, 'supabase/tests/verify_dr_integrity.sql');

    expect(existsSync(drDocPath)).toBe(true);
    expect(existsSync(drSqlPath)).toBe(true);

    const drDoc = readFileSync(drDocPath, 'utf8');
    expect(drDoc).toContain('RPO');
    expect(drDoc).toContain('RTO');
    expect(drDoc).toContain('Point-in-Time Recovery (PITR)');
    expect(drDoc).toContain('Rollback');

    const drSql = readFileSync(drSqlPath, 'utf8');
    expect(drSql).toContain('orphan_attendance_events');
    expect(drSql).toContain('rowsecurity');
  });
});
