-- 0003_security_hardening_and_audit.sql
-- Additive hardening: support_access_sessions, missing timestamps, composite FKs,
-- immutability triggers, mandal_id lock triggers, and tenant-scoped indexes.

-- ============================================================================
-- 1. TEMPORARY AUDITED SUPPORT ACCESS TABLE (for Platform Super Admin)
-- ============================================================================
CREATE TABLE public.support_access_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  super_admin_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 10),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  CONSTRAINT chk_support_expires_after_grant CHECK (expires_at > granted_at)
);

CREATE INDEX idx_support_access_active
  ON public.support_access_sessions(super_admin_user_id, mandal_id, expires_at)
  WHERE revoked_at IS NULL;

-- ============================================================================
-- 2. MISSING TIMESTAMPS ON EXISTING TABLES
-- ============================================================================
ALTER TABLE public.mandal_settings
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- ============================================================================
-- 3. ADDITIONAL COMPOSITE FOREIGN KEYS FOR SAME-MANDAL INTEGRITY
-- ============================================================================
ALTER TABLE public.member_status_history
  ADD CONSTRAINT fk_status_history_event_same_mandal
  FOREIGN KEY (mandal_id, sabha_event_id)
  REFERENCES public.sabha_events(mandal_id, id)
  ON DELETE RESTRICT;

ALTER TABLE public.member_assignment_history
  ADD CONSTRAINT fk_assignment_history_prev_karyakar_same_mandal
  FOREIGN KEY (mandal_id, previous_karyakar_id)
  REFERENCES public.user_mandal_memberships(mandal_id, user_id)
  ON DELETE RESTRICT;

ALTER TABLE public.member_assignment_history
  ADD CONSTRAINT fk_assignment_history_new_karyakar_same_mandal
  FOREIGN KEY (mandal_id, new_karyakar_id)
  REFERENCES public.user_mandal_memberships(mandal_id, user_id)
  ON DELETE RESTRICT;

-- ============================================================================
-- 4. TRIGGER FUNCTIONS: updated_at, mandal_id IMMUTABILITY, AUDIT IMMUTABILITY
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_mandal_id_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.mandal_id IS DISTINCT FROM OLD.mandal_id THEN
    RAISE EXCEPTION 'mandal_id is immutable and cannot be changed across tenants';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Historical/audit table % is append-only and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_member_karyakar_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_karyakar_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.user_mandal_memberships umm
      WHERE umm.mandal_id = NEW.mandal_id
        AND umm.user_id = NEW.assigned_karyakar_id
        AND umm.role = 'SAMPARK_KARYAKAR'
        AND umm.status = 'ACTIVE'
    ) THEN
      RAISE EXCEPTION 'assigned_karyakar_id must be an ACTIVE SAMPARK_KARYAKAR in the same Mandal';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Attach updated_at triggers
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mandals_updated_at BEFORE UPDATE ON public.mandals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_memberships_updated_at BEFORE UPDATE ON public.user_mandal_memberships FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mandal_settings_updated_at BEFORE UPDATE ON public.mandal_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_members_updated_at BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_sabha_events_updated_at BEFORE UPDATE ON public.sabha_events FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_attendance_updated_at BEFORE UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_sabha_visitors_updated_at BEFORE UPDATE ON public.sabha_visitors FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Attach mandal_id immutability triggers
CREATE TRIGGER trg_memberships_lock_mandal BEFORE UPDATE ON public.user_mandal_memberships FOR EACH ROW EXECUTE FUNCTION public.prevent_mandal_id_change();
CREATE TRIGGER trg_settings_lock_mandal BEFORE UPDATE ON public.mandal_settings FOR EACH ROW EXECUTE FUNCTION public.prevent_mandal_id_change();
CREATE TRIGGER trg_invitations_lock_mandal BEFORE UPDATE ON public.mandal_invitations FOR EACH ROW EXECUTE FUNCTION public.prevent_mandal_id_change();
CREATE TRIGGER trg_members_lock_mandal BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.prevent_mandal_id_change();
CREATE TRIGGER trg_sabha_events_lock_mandal BEFORE UPDATE ON public.sabha_events FOR EACH ROW EXECUTE FUNCTION public.prevent_mandal_id_change();
CREATE TRIGGER trg_attendance_lock_mandal BEFORE UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.prevent_mandal_id_change();
CREATE TRIGGER trg_sabha_visitors_lock_mandal BEFORE UPDATE ON public.sabha_visitors FOR EACH ROW EXECUTE FUNCTION public.prevent_mandal_id_change();

-- Attach append-only immutability triggers
CREATE TRIGGER trg_member_status_history_immutable BEFORE UPDATE OR DELETE ON public.member_status_history FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();
CREATE TRIGGER trg_member_assignment_history_immutable BEFORE UPDATE OR DELETE ON public.member_assignment_history FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();
CREATE TRIGGER trg_audit_logs_immutable BEFORE UPDATE OR DELETE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

-- Attach Karyakar role/status validation trigger on members
CREATE TRIGGER trg_members_validate_karyakar
  BEFORE INSERT OR UPDATE OF assigned_karyakar_id, mandal_id ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.validate_member_karyakar_assignment();

-- ============================================================================
-- 5. ADDITIONAL INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_user_mandal_memberships_user
  ON public.user_mandal_memberships(user_id, status);

CREATE INDEX IF NOT EXISTS idx_user_mandal_memberships_mandal_role
  ON public.user_mandal_memberships(mandal_id, role, status);

CREATE INDEX IF NOT EXISTS idx_sabha_events_mandal_status_date
  ON public.sabha_events(mandal_id, status, sabha_date DESC);

CREATE INDEX IF NOT EXISTS idx_member_status_history_member
  ON public.member_status_history(mandal_id, member_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_member_assignment_history_member
  ON public.member_assignment_history(mandal_id, member_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mandal_invitations_mandal_email
  ON public.mandal_invitations(mandal_id, email);
