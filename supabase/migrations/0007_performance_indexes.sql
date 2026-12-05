-- 0007_performance_indexes.sql
-- Targeted composite indexes for paginated member lists, Karyakar team lookups,
-- attendance history, visitor lookups, and Platform Mandal filtering.

CREATE INDEX IF NOT EXISTS idx_members_mandal_status_name
  ON public.members(mandal_id, status, full_name);

CREATE INDEX IF NOT EXISTS idx_members_mandal_karyakar_status
  ON public.members(mandal_id, assigned_karyakar_id, status);

CREATE INDEX IF NOT EXISTS idx_attendance_mandal_member_event
  ON public.attendance(mandal_id, member_id, sabha_event_id);

CREATE INDEX IF NOT EXISTS idx_sabha_visitors_mandal_event
  ON public.sabha_visitors(mandal_id, sabha_event_id);

CREATE INDEX IF NOT EXISTS idx_mandals_status_created
  ON public.mandals(status, created_at DESC);
