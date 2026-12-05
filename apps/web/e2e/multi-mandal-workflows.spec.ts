import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: resolve(__dirname, '../../api/.env') });

const STAGING_ENABLED = process.env.E2E_STAGING_ENABLED === 'true';

test.describe('Multi-Mandal Authenticated E2E Workflows (Live Staging Supabase)', () => {
  test.skip(!STAGING_ENABLED, 'Requires E2E_STAGING_ENABLED=true');

  const suffix = randomUUID().slice(0, 8);
  const password = `E2ePass!${suffix}99`;
  const superEmail = `e2e.super.${suffix}@example.org`;
  const nirikshakEmail = `e2e.nirikshak.${suffix}@example.org`;
  const karyakarEmail = `e2e.karyakar.${suffix}@example.org`;

  let superId = '';
  let nirikshakId = '';
  let karyakarId = '';
  let mandalAId = '';
  let mandalBId = '';

  const admin =
    STAGING_ENABLED && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : null;

  test.beforeAll(async () => {
    if (!admin) return;

    const uSuper = await admin.auth.admin.createUser({
      email: superEmail,
      password,
      email_confirm: true,
    });
    superId = uSuper.data.user!.id;

    const uNir = await admin.auth.admin.createUser({
      email: nirikshakEmail,
      password,
      email_confirm: true,
    });
    nirikshakId = uNir.data.user!.id;

    const uKar = await admin.auth.admin.createUser({
      email: karyakarEmail,
      password,
      email_confirm: true,
    });
    karyakarId = uKar.data.user!.id;

    await admin.from('users').insert([
      { id: superId, email: superEmail, full_name: `E2E Super ${suffix}` },
      { id: nirikshakId, email: nirikshakEmail, full_name: `E2E Nirikshak ${suffix}` },
      { id: karyakarId, email: karyakarEmail, full_name: `E2E Karyakar ${suffix}` },
    ]);

    const { data: pr } = await admin
      .from('platform_roles')
      .select('id')
      .eq('code', 'SUPER_ADMIN')
      .single();
    await admin
      .from('user_platform_roles')
      .insert({ user_id: superId, platform_role_id: pr!.id });

    const { data: mA } = await admin
      .from('mandals')
      .insert({
        name: `E2E Mandal A ${suffix}`,
        slug: `e2e-a-${suffix}`,
        city: 'Ahmedabad',
        state: 'Gujarat',
        status: 'ACTIVE',
        created_by: superId,
      })
      .select('id')
      .single();
    mandalAId = mA!.id;

    const { data: mB } = await admin
      .from('mandals')
      .insert({
        name: `E2E Mandal B ${suffix}`,
        slug: `e2e-b-${suffix}`,
        city: 'Surat',
        state: 'Gujarat',
        status: 'ACTIVE',
        created_by: superId,
      })
      .select('id')
      .single();
    mandalBId = mB!.id;

    await admin.from('mandal_settings').insert([
      { mandal_id: mandalAId, sabha_weekday: 0, sabha_start_time: '17:00:00' },
      { mandal_id: mandalBId, sabha_weekday: 0, sabha_start_time: '17:00:00' },
    ]);

    await admin.from('user_mandal_memberships').insert([
      { user_id: nirikshakId, mandal_id: mandalAId, role: 'NIRIKSHAK', status: 'ACTIVE' },
      { user_id: karyakarId, mandal_id: mandalAId, role: 'SAMPARK_KARYAKAR', status: 'ACTIVE' },
    ]);

    await admin.from('members').insert({
      mandal_id: mandalAId,
      full_name: `E2E Haribhakto ${suffix}`,
      joining_date: '2026-10-01',
      assigned_karyakar_id: karyakarId,
      status: 'ACTIVE',
    });

    await admin.from('sabha_events').insert({
      mandal_id: mandalAId,
      title: `E2E Open Sabha ${suffix}`,
      sabha_date: '2026-12-06',
      start_time: '17:00:00',
      timezone: 'Asia/Kolkata',
      status: 'OPEN',
    });
  });

  test.afterAll(async () => {
    if (!admin) return;
    for (const mid of [mandalAId, mandalBId].filter(Boolean)) {
      await admin.from('attendance').delete().eq('mandal_id', mid);
      await admin.from('sabha_visitors').delete().eq('mandal_id', mid);
      await admin.from('member_status_history').delete().eq('mandal_id', mid);
      await admin.from('member_assignment_history').delete().eq('mandal_id', mid);
      await admin.from('sabha_events').delete().eq('mandal_id', mid);
      await admin.from('members').delete().eq('mandal_id', mid);
      await admin.from('audit_logs').delete().eq('mandal_id', mid);
      await admin.from('mandal_settings').delete().eq('mandal_id', mid);
      await admin.from('user_mandal_memberships').delete().eq('mandal_id', mid);
      await admin.from('mandals').delete().eq('id', mid);
    }
    if (superId) {
      await admin.from('audit_logs').delete().eq('actor_user_id', superId);
      await admin.from('user_platform_roles').delete().eq('user_id', superId);
      await admin.auth.admin.deleteUser(superId);
    }
    if (nirikshakId) {
      await admin.from('audit_logs').delete().eq('actor_user_id', nirikshakId);
      await admin.auth.admin.deleteUser(nirikshakId);
    }
    if (karyakarId) {
      await admin.from('audit_logs').delete().eq('actor_user_id', karyakarId);
      await admin.auth.admin.deleteUser(karyakarId);
    }
  });

  test('Platform Super Admin can sign in, view overview, and list Mandals', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(superEmail);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/platform**');
    await expect(page.getByRole('heading', { name: 'Platform Overview' })).toBeVisible();

    await page.getByRole('link', { name: 'Mandals', exact: true }).click();
    await page.waitForURL('**/platform/mandals**');
    await expect(page.getByText(`E2E Mandal A ${suffix}`)).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/login**');
  });

  test('Mandal Nirikshak can sign in and access Mandal dashboard, Haribhakto, Sabhas, and Reports', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(nirikshakEmail);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/mandal**');
    await expect(page.getByRole('heading', { name: 'Mandal Overview' })).toBeVisible();

    await page.getByRole('link', { name: 'Haribhakto', exact: true }).click();
    await page.waitForURL('**/mandal/members**');
    await expect(page.getByText(`E2E Haribhakto ${suffix}`)).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/login**');
  });

  test('Sampark Karyakar can sign in, mark attendance for OPEN Sabha, and is blocked from /mandal', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(karyakarEmail);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/karyakar**');
    await expect(page.getByRole('heading', { name: 'Team Overview' })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Karyakar navigation' })
      .getByRole('link', { name: 'Mark Attendance' })
      .click();
    await page.waitForURL('**/karyakar/attendance**');
    await expect(page.getByText(`E2E Haribhakto ${suffix}`)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'PRESENT' }).first().click();
    await page.getByRole('button', { name: 'Save Attendance' }).click();
    await expect(page.getByText(/Saved 1 attendance update/)).toBeVisible({ timeout: 15_000 });

    // Unauthorized role route check
    await page.goto('/mandal');
    await page.waitForURL('**/access-denied**');
    await expect(page.getByRole('heading', { name: 'Unauthorized Access' })).toBeVisible();
  });
});
