-- 0004_rls_complete_policies.sql
-- Complete, least-privilege RLS policies for all tables.
-- Removes unconditional Super Admin access to private operational data;
-- requires an active audited support_access_sessions record instead.

ALTER TABLE public.support_access_sessions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. HELPER FUNCTIONS & EXECUTE PERMISSIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.has_active_support_access(p_mandal_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_platform_super_admin() AND EXISTS (
    SELECT 1
    FROM public.support_access_sessions sas
    WHERE sas.super_admin_user_id = auth.uid()
      AND sas.mandal_id = p_mandal_id
      AND sas.revoked_at IS NULL
      AND sas.expires_at > now()
  );
$$;

REVOKE ALL ON FUNCTION public.is_platform_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_platform_super_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.is_active_mandal_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_mandal_member(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.has_mandal_role(UUID, mandal_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_mandal_role(UUID, mandal_role) TO authenticated;

REVOKE ALL ON FUNCTION public.has_active_support_access(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_active_support_access(UUID) TO authenticated;

-- ============================================================================
-- 2. REPLACE OVERLY PERMISSIVE SELECT POLICIES FROM 0002
-- ============================================================================
DROP POLICY IF EXISTS members_select ON public.members;
DROP POLICY IF EXISTS sabha_events_select ON public.sabha_events;
DROP POLICY IF EXISTS attendance_select ON public.attendance;
DROP POLICY IF EXISTS sabha_visitors_select ON public.sabha_visitors;

-- ============================================================================
-- 3. GLOBAL TABLES POLICIES
-- ============================================================================
CREATE POLICY users_update_own ON public.users
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY platform_roles_select ON public.platform_roles
  FOR SELECT USING (public.is_platform_super_admin());

CREATE POLICY user_platform_roles_select ON public.user_platform_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_platform_super_admin());

-- ============================================================================
-- 4. MANDAL TABLES POLICIES
-- ============================================================================
CREATE POLICY mandals_insert_super_admin ON public.mandals
  FOR INSERT WITH CHECK (public.is_platform_super_admin());

CREATE POLICY mandals_update_super_admin ON public.mandals
  FOR UPDATE
  USING (public.is_platform_super_admin())
  WITH CHECK (public.is_platform_super_admin());

CREATE POLICY memberships_select ON public.user_mandal_memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_platform_super_admin()
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
  );

CREATE POLICY memberships_insert ON public.user_mandal_memberships
  FOR INSERT WITH CHECK (
    public.is_platform_super_admin()
    OR (
      public.has_mandal_role(mandal_id, 'NIRIKSHAK')
      AND role = 'SAMPARK_KARYAKAR'
    )
  );

CREATE POLICY memberships_update ON public.user_mandal_memberships
  FOR UPDATE
  USING (
    public.is_platform_super_admin()
    OR (
      public.has_mandal_role(mandal_id, 'NIRIKSHAK')
      AND role = 'SAMPARK_KARYAKAR'
    )
  )
  WITH CHECK (
    public.is_platform_super_admin()
    OR (
      public.has_mandal_role(mandal_id, 'NIRIKSHAK')
      AND role = 'SAMPARK_KARYAKAR'
    )
  );

CREATE POLICY mandal_settings_select ON public.mandal_settings
  FOR SELECT USING (
    public.is_active_mandal_member(mandal_id)
    OR public.has_active_support_access(mandal_id)
  );

CREATE POLICY mandal_settings_update ON public.mandal_settings
  FOR UPDATE
  USING (public.has_mandal_role(mandal_id, 'NIRIKSHAK'))
  WITH CHECK (public.has_mandal_role(mandal_id, 'NIRIKSHAK'));

CREATE POLICY mandal_invitations_select ON public.mandal_invitations
  FOR SELECT USING (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR public.is_platform_super_admin()
  );

CREATE POLICY mandal_invitations_insert ON public.mandal_invitations
  FOR INSERT WITH CHECK (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR public.is_platform_super_admin()
  );

-- ============================================================================
-- 5. OPERATIONAL TABLES POLICIES (Scoped by mandal_id + audited support)
-- ============================================================================
-- MEMBERS
CREATE POLICY members_select ON public.members
  FOR SELECT USING (
    public.has_active_support_access(mandal_id)
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND assigned_karyakar_id = auth.uid()
    )
  );

CREATE POLICY members_insert ON public.members
  FOR INSERT WITH CHECK (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND assigned_karyakar_id = auth.uid()
    )
  );

CREATE POLICY members_update ON public.members
  FOR UPDATE
  USING (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND assigned_karyakar_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND assigned_karyakar_id = auth.uid()
    )
  );

-- SABHA EVENTS
CREATE POLICY sabha_events_select ON public.sabha_events
  FOR SELECT USING (
    public.has_active_support_access(mandal_id)
    OR public.is_active_mandal_member(mandal_id)
  );

CREATE POLICY sabha_events_insert ON public.sabha_events
  FOR INSERT WITH CHECK (public.has_mandal_role(mandal_id, 'NIRIKSHAK'));

CREATE POLICY sabha_events_update ON public.sabha_events
  FOR UPDATE
  USING (public.has_mandal_role(mandal_id, 'NIRIKSHAK'))
  WITH CHECK (public.has_mandal_role(mandal_id, 'NIRIKSHAK'));

-- ATTENDANCE
CREATE POLICY attendance_select ON public.attendance
  FOR SELECT USING (
    public.has_active_support_access(mandal_id)
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND EXISTS (
        SELECT 1 FROM public.members m
        WHERE m.id = attendance.member_id
          AND m.mandal_id = attendance.mandal_id
          AND m.assigned_karyakar_id = auth.uid()
      )
    )
  );

CREATE POLICY attendance_insert ON public.attendance
  FOR INSERT WITH CHECK (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND EXISTS (
        SELECT 1 FROM public.members m
        WHERE m.id = attendance.member_id
          AND m.mandal_id = attendance.mandal_id
          AND m.assigned_karyakar_id = auth.uid()
      )
      AND EXISTS (
        SELECT 1 FROM public.sabha_events se
        WHERE se.id = attendance.sabha_event_id
          AND se.mandal_id = attendance.mandal_id
          AND se.status = 'OPEN'
      )
    )
  );

CREATE POLICY attendance_update ON public.attendance
  FOR UPDATE
  USING (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND EXISTS (
        SELECT 1 FROM public.members m
        WHERE m.id = attendance.member_id
          AND m.mandal_id = attendance.mandal_id
          AND m.assigned_karyakar_id = auth.uid()
      )
      AND EXISTS (
        SELECT 1 FROM public.sabha_events se
        WHERE se.id = attendance.sabha_event_id
          AND se.mandal_id = attendance.mandal_id
          AND se.status = 'OPEN'
      )
    )
  )
  WITH CHECK (
    public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND EXISTS (
        SELECT 1 FROM public.members m
        WHERE m.id = attendance.member_id
          AND m.mandal_id = attendance.mandal_id
          AND m.assigned_karyakar_id = auth.uid()
      )
      AND EXISTS (
        SELECT 1 FROM public.sabha_events se
        WHERE se.id = attendance.sabha_event_id
          AND se.mandal_id = attendance.mandal_id
          AND se.status = 'OPEN'
      )
    )
  );

-- SABHA VISITORS
CREATE POLICY sabha_visitors_select ON public.sabha_visitors
  FOR SELECT USING (
    public.has_active_support_access(mandal_id)
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
  );

CREATE POLICY sabha_visitors_insert ON public.sabha_visitors
  FOR INSERT WITH CHECK (public.has_mandal_role(mandal_id, 'NIRIKSHAK'));

CREATE POLICY sabha_visitors_update ON public.sabha_visitors
  FOR UPDATE
  USING (public.has_mandal_role(mandal_id, 'NIRIKSHAK'))
  WITH CHECK (public.has_mandal_role(mandal_id, 'NIRIKSHAK'));

-- HISTORICAL & AUDIT TABLES (Append-only)
CREATE POLICY member_status_history_select ON public.member_status_history
  FOR SELECT USING (
    public.has_active_support_access(mandal_id)
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND EXISTS (
        SELECT 1 FROM public.members m
        WHERE m.id = member_status_history.member_id
          AND m.mandal_id = member_status_history.mandal_id
          AND m.assigned_karyakar_id = auth.uid()
      )
    )
  );

CREATE POLICY member_assignment_history_select ON public.member_assignment_history
  FOR SELECT USING (
    public.has_active_support_access(mandal_id)
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
  );

CREATE POLICY audit_logs_insert ON public.audit_logs
  FOR INSERT WITH CHECK (
    actor_user_id = auth.uid()
    AND (
      (mandal_id IS NULL AND public.is_platform_super_admin())
      OR (mandal_id IS NOT NULL AND public.is_active_mandal_member(mandal_id))
      OR (mandal_id IS NOT NULL AND public.has_active_support_access(mandal_id))
    )
  );

CREATE POLICY support_access_sessions_select ON public.support_access_sessions
  FOR SELECT USING (public.is_platform_super_admin());

CREATE POLICY support_access_sessions_insert ON public.support_access_sessions
  FOR INSERT WITH CHECK (
    public.is_platform_super_admin()
    AND super_admin_user_id = auth.uid()
  );

CREATE POLICY support_access_sessions_update ON public.support_access_sessions
  FOR UPDATE
  USING (public.is_platform_super_admin() AND super_admin_user_id = auth.uid())
  WITH CHECK (public.is_platform_super_admin() AND super_admin_user_id = auth.uid());
