-- Safe, read-only Disaster Recovery integrity verification queries
-- Run ONLY against a restored staging/test Supabase database.

-- 1. Verify all 15 core public tables exist and have RLS enabled
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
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
    'mandal_settings'
  )
ORDER BY tablename;

-- 2. Verify record counts for critical operational & audit tables
SELECT 'mandals' AS table_name, count(*) AS row_count FROM public.mandals
UNION ALL
SELECT 'users', count(*) FROM public.users
UNION ALL
SELECT 'members', count(*) FROM public.members
UNION ALL
SELECT 'sabha_events', count(*) FROM public.sabha_events
UNION ALL
SELECT 'attendance', count(*) FROM public.attendance
UNION ALL
SELECT 'sabha_visitors', count(*) FROM public.sabha_visitors
UNION ALL
SELECT 'audit_logs', count(*) FROM public.audit_logs;

-- 3. Verify zero orphan records after restore
SELECT
  (SELECT count(*) FROM public.attendance a LEFT JOIN public.sabha_events se ON se.id = a.sabha_event_id WHERE se.id IS NULL) AS orphan_attendance_events,
  (SELECT count(*) FROM public.attendance a LEFT JOIN public.members m ON m.id = a.member_id WHERE m.id IS NULL) AS orphan_attendance_members,
  (SELECT count(*) FROM public.members m LEFT JOIN public.mandals md ON md.id = m.mandal_id WHERE md.id IS NULL) AS orphan_member_mandals;
