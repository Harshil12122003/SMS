-- 0005_platform_admin_enhancements.sql
-- Additive schema enhancements for Platform Super Admin Panel:
-- 1. Optional address & contact metadata on mandals
-- 2. Partial unique index enforcing one active primary NIRIKSHAK per Mandal
-- 3. Platform-wide settings table (strictly non-Mandal settings)

ALTER TABLE public.mandals
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS contact_name TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_nirikshak_per_mandal
  ON public.user_mandal_memberships(mandal_id)
  WHERE role = 'NIRIKSHAK' AND status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key BOOLEAN NOT NULL DEFAULT TRUE UNIQUE CHECK (singleton_key = TRUE),
  platform_name TEXT NOT NULL DEFAULT 'BAPS Sabha Management System',
  support_session_max_minutes INTEGER NOT NULL DEFAULT 120 CHECK (support_session_max_minutes BETWEEN 15 AND 480),
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (singleton_key)
VALUES (TRUE)
ON CONFLICT (singleton_key) DO NOTHING;

CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY platform_settings_select ON public.platform_settings
  FOR SELECT USING (public.is_platform_super_admin());

CREATE POLICY platform_settings_update ON public.platform_settings
  FOR UPDATE
  USING (public.is_platform_super_admin())
  WITH CHECK (public.is_platform_super_admin());
