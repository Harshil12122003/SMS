import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  AttendanceStatusSchema,
  MandalRoleSchema,
  MandalStatusSchema,
  MemberStatusSchema,
  MembershipStatusSchema,
  SabhaStatusSchema,
} from '@baps-sabha/shared';

const migrationsDir = resolve(import.meta.dirname, '../../../supabase/migrations');

function readMigration(filename: string): string {
  return readFileSync(resolve(migrationsDir, filename), 'utf-8');
}

describe('Supabase SQL Migrations & Security Contract', () => {
  const m1 = readMigration('0001_initial_schema.sql');
  const m2 = readMigration('0002_rls_policies.sql');
  const m3 = readMigration('0003_security_hardening_and_audit.sql');
  const m4 = readMigration('0004_rls_complete_policies.sql');
  const allSql = `${m1}\n${m2}\n${m3}\n${m4}`;

  it('defines all 15 required tables across global, mandal, and operational layers', () => {
    const requiredTables = [
      'users',
      'platform_roles',
      'user_platform_roles',
      'mandals',
      'user_mandal_memberships',
      'mandal_settings',
      'mandal_invitations',
      'members',
      'sabha_events',
      'attendance',
      'sabha_visitors',
      'member_status_history',
      'member_assignment_history',
      'audit_logs',
      'support_access_sessions',
    ];

    for (const table of requiredTables) {
      expect(allSql).toContain(`CREATE TABLE public.${table}`);
      expect(allSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
    }
  });

  it('enforces same-Mandal composite foreign keys and unique attendance constraint', () => {
    expect(m1).toContain('CONSTRAINT fk_member_karyakar_same_mandal');
    expect(m1).toContain('CONSTRAINT fk_attendance_event_same_mandal');
    expect(m1).toContain('CONSTRAINT fk_attendance_member_same_mandal');
    expect(m1).toContain('CONSTRAINT fk_visitors_event_same_mandal');
    expect(m1).toContain('UNIQUE (sabha_event_id, member_id)');
    expect(m3).toContain('CONSTRAINT fk_status_history_event_same_mandal');
    expect(m3).toContain('CONSTRAINT fk_assignment_history_prev_karyakar_same_mandal');
    expect(m3).toContain('CONSTRAINT fk_assignment_history_new_karyakar_same_mandal');
  });

  it('keeps PostgreSQL enums aligned with @baps-sabha/shared Zod schemas', () => {
    for (const val of MandalStatusSchema.options) expect(m1).toContain(`'${val}'`);
    for (const val of MandalRoleSchema.options) expect(m1).toContain(`'${val}'`);
    for (const val of MembershipStatusSchema.options) expect(m1).toContain(`'${val}'`);
    for (const val of MemberStatusSchema.options) expect(m1).toContain(`'${val}'`);
    for (const val of SabhaStatusSchema.options) expect(m1).toContain(`'${val}'`);
    for (const val of AttendanceStatusSchema.options) expect(m1).toContain(`'${val}'`);
  });

  it('enforces mandal_id immutability and append-only audit triggers', () => {
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.prevent_mandal_id_change()');
    expect(m3).toContain('CREATE TRIGGER trg_members_lock_mandal');
    expect(m3).toContain('CREATE TRIGGER trg_attendance_lock_mandal');
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()');
    expect(m3).toContain('CREATE TRIGGER trg_audit_logs_immutable');
    expect(m3).toContain('CREATE TRIGGER trg_members_validate_karyakar');
  });

  it('removes unconditional Super Admin operational access and secures SECURITY DEFINER functions', () => {
    expect(m4).toContain('DROP POLICY IF EXISTS members_select ON public.members');
    expect(m4).toContain('DROP POLICY IF EXISTS sabha_events_select ON public.sabha_events');
    expect(m4).toContain('DROP POLICY IF EXISTS attendance_select ON public.attendance');
    expect(m4).toContain('DROP POLICY IF EXISTS sabha_visitors_select ON public.sabha_visitors');
    expect(m4).toContain('public.has_active_support_access(mandal_id)');
    expect(m4).toContain('REVOKE ALL ON FUNCTION public.has_active_support_access(UUID) FROM PUBLIC');
    expect(m4).toContain('GRANT EXECUTE ON FUNCTION public.has_active_support_access(UUID) TO authenticated');
  });
});
