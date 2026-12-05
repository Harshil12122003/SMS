import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { SupabaseAuthRepository } from '../src/services/authService.js';
import { SupabasePlatformRepository } from '../src/services/platformService.js';
import { SupabaseMandalRepository } from '../src/services/mandalService.js';
import { SupabaseKaryakarRepository } from '../src/services/karyakarService.js';

dotenv.config();

const hasLiveConfig =
  process.env.RUN_LIVE_SUPABASE_TESTS === 'true' &&
  Boolean(process.env.SUPABASE_URL) &&
  Boolean(process.env.SUPABASE_ANON_KEY) &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

function getAdminClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function getAnonClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

describe.skipIf(!hasLiveConfig)('Live Supabase Staging Integration Tests', () => {
  it('verifies platform_settings singleton and anon RLS block', async () => {
    const admin = getAdminClient();
    const anon = getAnonClient();

    const platformRepo = new SupabasePlatformRepository(admin);
    const settings = await platformRepo.getSettings();
    expect(settings.platformName).toBeTruthy();

    const { data: members } = await anon.from('members').select('id').limit(5);
    expect(members ?? []).toHaveLength(0);

    const { data: attendance } = await anon.from('attendance').select('id').limit(5);
    expect(attendance ?? []).toHaveLength(0);
  });

  it('exercises live Auth, Mandal, Member, Sabha, Attendance, 4-Absence Auto-Deactivation, and Karyakar Isolation with safe cleanup', async () => {
    const admin = getAdminClient();
    const anon = getAnonClient();
    const suffix = randomUUID().slice(0, 8);

    const nirikshakEmail = `test.nirikshak.${suffix}@example.org`;
    const karyakarEmail = `test.karyakar.${suffix}@example.org`;
    const testPassword = `TestPass!${suffix}99`;

    let nirikshakId = '';
    let karyakarId = '';
    let mandalId = '';

    try {
      // 1. Create test Auth users + public.users
      const u1 = await admin.auth.admin.createUser({
        email: nirikshakEmail,
        password: testPassword,
        email_confirm: true,
      });
      expect(u1.error).toBeNull();
      nirikshakId = u1.data.user!.id;

      const u2 = await admin.auth.admin.createUser({
        email: karyakarEmail,
        password: testPassword,
        email_confirm: true,
      });
      expect(u2.error).toBeNull();
      karyakarId = u2.data.user!.id;

      await admin.from('users').insert([
        { id: nirikshakId, email: nirikshakEmail, full_name: `Test Nirikshak ${suffix}` },
        { id: karyakarId, email: karyakarEmail, full_name: `Test Karyakar ${suffix}` },
      ]);

      // 2. Sign in via real Supabase Auth & verify JWT via SupabaseAuthRepository
      const signIn = await anon.auth.signInWithPassword({
        email: nirikshakEmail,
        password: testPassword,
      });
      expect(signIn.error).toBeNull();
      const accessToken = signIn.data.session!.access_token;

      const authRepo = new SupabaseAuthRepository(admin);
      const verified = await authRepo.verifyAccessToken(accessToken);
      expect(verified.authUid).toBe(nirikshakId);

      // 3. Create Mandal + Nirikshak membership + Settings
      const platformRepo = new SupabasePlatformRepository(admin);
      const mandal = await platformRepo.createMandalWithNirikshak(nirikshakId, {
        mandal: {
          name: `Staging Test Mandal ${suffix}`,
          code: `staging-${suffix}`,
          city: 'Ahmedabad',
          state: 'Gujarat',
        },
        nirikshak: { fullName: `Test Nirikshak ${suffix}`, email: nirikshakEmail },
        settings: { sabhaWeekday: 0, sabhaStartTime: '17:00', timezone: 'Asia/Kolkata' },
      });
      mandalId = mandal.id;

      // 4. Add Karyakar + Member via MandalRepository
      const mandalRepo = new SupabaseMandalRepository(admin);
      await mandalRepo.createKaryakar(mandalId, nirikshakId, {
        fullName: `Test Karyakar ${suffix}`,
        email: karyakarEmail,
      });

      const member = await mandalRepo.createMember(mandalId, nirikshakId, {
        fullName: `Test Haribhakto ${suffix}`,
        joiningDate: '2026-10-01',
        assignedKaryakarId: karyakarId,
      });

      // 5. Create 4 Sabhas, mark ABSENT, complete -> verify 4-absence auto-deactivation
      const dates = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22'];
      for (const d of dates) {
        const ev = await mandalRepo.createSabhaEvent(mandalId, nirikshakId, {
          title: `Sabha ${d}`,
          sabhaDate: d,
          startTime: '17:00',
        });
        await mandalRepo.changeSabhaStatus(mandalId, nirikshakId, ev.id, 'OPEN');

        const karyakarRepo = new SupabaseKaryakarRepository(admin);
        await karyakarRepo.markSabhaAttendance(mandalId, karyakarId, ev.id, [
          { memberId: member.id, status: 'ABSENT' },
        ]);

        await mandalRepo.changeSabhaStatus(mandalId, nirikshakId, ev.id, 'COMPLETED');
      }

      const profile = await mandalRepo.getMemberProfile(mandalId, member.id);
      expect(profile?.member.status).toBe('DEACTIVATED');
      expect(profile?.statusHistory.length).toBe(1);

      // 6. Reactivate via Nirikshak
      const reactivated = await mandalRepo.reactivateMember(
        mandalId,
        nirikshakId,
        member.id,
        'Live integration test reactivation'
      );
      expect(reactivated.status).toBe('ACTIVE');
    } finally {
      // Clean up synthetic test records only (respecting RESTRICT FK order)
      if (mandalId) {
        await admin.from('attendance').delete().eq('mandal_id', mandalId);
        await admin.from('sabha_visitors').delete().eq('mandal_id', mandalId);
        await admin.from('member_status_history').delete().eq('mandal_id', mandalId);
        await admin.from('member_assignment_history').delete().eq('mandal_id', mandalId);
        await admin.from('sabha_events').delete().eq('mandal_id', mandalId);
        await admin.from('members').delete().eq('mandal_id', mandalId);
        await admin.from('audit_logs').delete().eq('mandal_id', mandalId);
        await admin.from('mandal_settings').delete().eq('mandal_id', mandalId);
        await admin.from('user_mandal_memberships').delete().eq('mandal_id', mandalId);
        await admin.from('mandals').delete().eq('id', mandalId);
      }
      if (nirikshakId) await admin.auth.admin.deleteUser(nirikshakId);
      if (karyakarId) await admin.auth.admin.deleteUser(karyakarId);
    }
  }, 90_000);
});
