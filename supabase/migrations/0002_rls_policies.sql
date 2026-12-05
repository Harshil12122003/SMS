-- 0002_rls_policies.sql
-- Row Level Security (RLS) defense-in-depth for Multi-Mandal isolation

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_platform_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_mandal_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandal_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandal_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sabha_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sabha_visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_assignment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- HELPER FUNCTIONS (SECURITY DEFINER with fixed search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_platform_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_platform_roles upr
    JOIN public.platform_roles pr ON pr.id = upr.platform_role_id
    WHERE upr.user_id = auth.uid()
      AND pr.code = 'SUPER_ADMIN'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_mandal_member(p_mandal_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_mandal_memberships umm
    JOIN public.mandals m ON m.id = umm.mandal_id
    WHERE umm.user_id = auth.uid()
      AND umm.mandal_id = p_mandal_id
      AND umm.status = 'ACTIVE'
      AND m.status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_mandal_role(p_mandal_id UUID, p_role mandal_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_mandal_memberships umm
    JOIN public.mandals m ON m.id = umm.mandal_id
    WHERE umm.user_id = auth.uid()
      AND umm.mandal_id = p_mandal_id
      AND umm.role = p_role
      AND umm.status = 'ACTIVE'
      AND m.status = 'ACTIVE'
  );
$$;

-- ============================================================================
-- POLICIES
-- ============================================================================
-- Users: read own profile or Super Admin
CREATE POLICY users_select_own ON public.users
  FOR SELECT USING (id = auth.uid() OR public.is_platform_super_admin());

-- Mandals: visible to Super Admin or active members of that Mandal
CREATE POLICY mandals_select ON public.mandals
  FOR SELECT USING (
    public.is_platform_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.user_mandal_memberships umm
      WHERE umm.mandal_id = id AND umm.user_id = auth.uid() AND umm.status = 'ACTIVE'
    )
  );

-- Members: Nirikshak sees all in Mandal; Karyakar sees only assigned team
CREATE POLICY members_select ON public.members
  FOR SELECT USING (
    public.is_platform_super_admin()
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
    OR (
      public.has_mandal_role(mandal_id, 'SAMPARK_KARYAKAR')
      AND assigned_karyakar_id = auth.uid()
    )
  );

-- Sabha events: all active Mandal members can read events in their Mandal
CREATE POLICY sabha_events_select ON public.sabha_events
  FOR SELECT USING (
    public.is_platform_super_admin()
    OR public.is_active_mandal_member(mandal_id)
  );

-- Attendance: Nirikshak sees all in Mandal; Karyakar sees only assigned members' attendance
CREATE POLICY attendance_select ON public.attendance
  FOR SELECT USING (
    public.is_platform_super_admin()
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

-- Visitors: Nirikshak and Super Admin only
CREATE POLICY sabha_visitors_select ON public.sabha_visitors
  FOR SELECT USING (
    public.is_platform_super_admin()
    OR public.has_mandal_role(mandal_id, 'NIRIKSHAK')
  );

-- Audit logs: Super Admin globally, Nirikshak within own Mandal
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT USING (
    public.is_platform_super_admin()
    OR (mandal_id IS NOT NULL AND public.has_mandal_role(mandal_id, 'NIRIKSHAK'))
  );
