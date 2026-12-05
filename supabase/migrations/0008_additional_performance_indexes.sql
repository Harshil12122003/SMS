-- 0008_additional_performance_indexes.sql
-- Additional composite and partial indexes for Sabha event queries,
-- user membership/role resolution, attendance summaries, and support sessions.

CREATE INDEX IF NOT EXISTS idx_sabha_events_mandal_date_status
  ON public.sabha_events(mandal_id, sabha_date DESC, status);

CREATE INDEX IF NOT EXISTS idx_user_mandal_memberships_mandal_role_status
  ON public.user_mandal_memberships(mandal_id, role, status);

CREATE INDEX IF NOT EXISTS idx_user_mandal_memberships_user_status
  ON public.user_mandal_memberships(user_id, status);

CREATE INDEX IF NOT EXISTS idx_attendance_mandal_event_status
  ON public.attendance(mandal_id, sabha_event_id, status);

CREATE INDEX IF NOT EXISTS idx_support_access_active_lookup
  ON public.support_access_sessions(super_admin_user_id, mandal_id, expires_at)
  WHERE revoked_at IS NULL;
