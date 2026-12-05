-- verify_multi_mandal_security.sql
-- Safe transactional verification script for Supabase / PostgreSQL.
-- Wraps all test fixtures in BEGIN ... ROLLBACK so zero test data persists.

BEGIN;

-- ============================================================================
-- SETUP: Two independent Mandals & users with distinct roles
-- ============================================================================
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'superadmin@example.org'),
  ('22222222-2222-2222-2222-222222222222', 'nirikshak.a@example.org'),
  ('33333333-3333-3333-3333-333333333333', 'karyakar.a1@example.org'),
  ('44444444-4444-4444-4444-444444444444', 'karyakar.a2@example.org'),
  ('55555555-5555-5555-5555-555555555555', 'nirikshak.b@example.org');

INSERT INTO public.users (id, email, full_name) VALUES
  ('11111111-1111-1111-1111-111111111111', 'superadmin@example.org', 'Super Admin'),
  ('22222222-2222-2222-2222-222222222222', 'nirikshak.a@example.org', 'Nirikshak A'),
  ('33333333-3333-3333-3333-333333333333', 'karyakar.a1@example.org', 'Karyakar A1'),
  ('44444444-4444-4444-4444-444444444444', 'karyakar.a2@example.org', 'Karyakar A2'),
  ('55555555-5555-5555-5555-555555555555', 'nirikshak.b@example.org', 'Nirikshak B');

INSERT INTO public.user_platform_roles (user_id, platform_role_id)
SELECT '11111111-1111-1111-1111-111111111111', id FROM public.platform_roles WHERE code = 'SUPER_ADMIN';

-- Test 1: Create two independent Mandals
INSERT INTO public.mandals (id, name, slug, city, state) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mandal A', 'mandal-a', 'Ahmedabad', 'Gujarat'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Mandal B', 'mandal-b', 'Surat', 'Gujarat');

-- Test 2: Assign Mandal roles
INSERT INTO public.user_mandal_memberships (user_id, mandal_id, role, status) VALUES
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'NIRIKSHAK', 'ACTIVE'),
  ('33333333-3333-3333-3333-333333333333', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAMPARK_KARYAKAR', 'ACTIVE'),
  ('44444444-4444-4444-4444-444444444444', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAMPARK_KARYAKAR', 'ACTIVE'),
  ('55555555-5555-5555-5555-555555555555', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'NIRIKSHAK', 'ACTIVE');

-- Valid members in Mandal A and Mandal B
INSERT INTO public.members (id, mandal_id, full_name, assigned_karyakar_id) VALUES
  ('aaaa0001-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Haribhakto A1', '33333333-3333-3333-3333-333333333333'),
  ('aaaa0002-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Haribhakto A2', '44444444-4444-4444-4444-444444444444'),
  ('bbbb0001-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Haribhakto B1', NULL);

-- Valid Sabha events
INSERT INTO public.sabha_events (id, mandal_id, title, sabha_date, start_time, status) VALUES
  ('eeee0001-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sabha A1', '2026-12-06', '17:00', 'OPEN'),
  ('eeee0002-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Sabha B1', '2026-12-06', '17:00', 'OPEN');

-- ============================================================================
-- TEST 3: Prevent cross-Mandal member assignment
-- ============================================================================
DO $$
BEGIN
  INSERT INTO public.members (mandal_id, full_name, assigned_karyakar_id)
  VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cross Mandal Member', '33333333-3333-3333-3333-333333333333');
  RAISE EXCEPTION 'TEST 3 FAILED: Cross-Mandal Karyakar assignment was allowed';
EXCEPTION
  WHEN foreign_key_violation OR raise_exception THEN
    IF SQLERRM LIKE 'TEST 3 FAILED%' THEN RAISE; END IF;
END $$;

-- ============================================================================
-- TEST 4: Prevent cross-Mandal attendance
-- ============================================================================
DO $$
BEGIN
  INSERT INTO public.attendance (mandal_id, sabha_event_id, member_id, status)
  VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeee0001-0000-0000-0000-000000000001', 'bbbb0001-0000-0000-0000-000000000001', 'PRESENT');
  RAISE EXCEPTION 'TEST 4 FAILED: Cross-Mandal attendance was allowed';
EXCEPTION
  WHEN foreign_key_violation THEN
    NULL;
END $$;

-- ============================================================================
-- TEST 5 & 6: RLS Isolation (Karyakar own team vs Nirikshak own Mandal)
-- ============================================================================
SET LOCAL ROLE authenticated;

-- As Karyakar A1: should see only Haribhakto A1 (1 row)
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
DO $$
DECLARE cnt INT;
BEGIN
  SELECT count(*) INTO cnt FROM public.members;
  IF cnt <> 1 THEN
    RAISE EXCEPTION 'TEST 5 FAILED: Karyakar A1 saw % members instead of 1', cnt;
  END IF;
END $$;

-- As Nirikshak A: should see both Mandal A members (2 rows), zero from Mandal B
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
DO $$
DECLARE cnt INT;
BEGIN
  SELECT count(*) INTO cnt FROM public.members;
  IF cnt <> 2 THEN
    RAISE EXCEPTION 'TEST 6 FAILED: Nirikshak A saw % members instead of 2', cnt;
  END IF;
END $$;

RESET ROLE;

-- ============================================================================
-- TEST 7: Block suspended Mandal membership
-- ============================================================================
UPDATE public.mandals SET status = 'SUSPENDED' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
DO $$
DECLARE cnt INT;
BEGIN
  SELECT count(*) INTO cnt FROM public.members;
  IF cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 7 FAILED: Suspended Mandal still allowed % rows', cnt;
  END IF;
END $$;
RESET ROLE;
UPDATE public.mandals SET status = 'ACTIVE' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- ============================================================================
-- TEST 8: Preserve historical records (append-only audit_logs)
-- ============================================================================
INSERT INTO public.audit_logs (mandal_id, actor_user_id, action, entity_type)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'TEST_ACTION', 'MEMBER');

DO $$
BEGIN
  DELETE FROM public.audit_logs WHERE action = 'TEST_ACTION';
  RAISE EXCEPTION 'TEST 8 FAILED: audit_logs DELETE was allowed';
EXCEPTION
  WHEN raise_exception THEN
    IF SQLERRM LIKE 'TEST 8 FAILED%' THEN RAISE; END IF;
END $$;

-- ============================================================================
-- TEST 9: Prevent duplicate attendance
-- ============================================================================
INSERT INTO public.attendance (mandal_id, sabha_event_id, member_id, status)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeee0001-0000-0000-0000-000000000001', 'aaaa0001-0000-0000-0000-000000000001', 'PRESENT');

DO $$
BEGIN
  INSERT INTO public.attendance (mandal_id, sabha_event_id, member_id, status)
  VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeee0001-0000-0000-0000-000000000001', 'aaaa0001-0000-0000-0000-000000000001', 'ABSENT');
  RAISE EXCEPTION 'TEST 9 FAILED: Duplicate attendance was allowed';
EXCEPTION
  WHEN unique_violation THEN
    NULL;
END $$;

-- ============================================================================
-- TEST 10: Prevent unauthorized mandal_id modification
-- ============================================================================
DO $$
BEGIN
  UPDATE public.members
  SET mandal_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
  WHERE id = 'aaaa0001-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'TEST 10 FAILED: mandal_id mutation was allowed';
EXCEPTION
  WHEN raise_exception THEN
    IF SQLERRM LIKE 'TEST 10 FAILED%' THEN RAISE; END IF;
END $$;

ROLLBACK;
