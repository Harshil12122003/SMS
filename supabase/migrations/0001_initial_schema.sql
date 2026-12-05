-- 0001_initial_schema.sql
-- Multi-tenant, Multi-Mandal BAPS Sabha Management Schema
-- All primary keys are UUIDs. All timestamps are TIMESTAMPTZ (UTC).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- ENUMS
-- ============================================================================
CREATE TYPE mandal_status AS ENUM ('ACTIVE', 'SUSPENDED', 'ARCHIVED');
CREATE TYPE mandal_role AS ENUM ('NIRIKSHAK', 'SAMPARK_KARYAKAR');
CREATE TYPE membership_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE member_status AS ENUM ('ACTIVE', 'DEACTIVATED');
CREATE TYPE sabha_status AS ENUM ('SCHEDULED', 'OPEN', 'COMPLETED', 'CANCELLED');
CREATE TYPE attendance_status AS ENUM ('PRESENT', 'ABSENT', 'PENDING');
CREATE TYPE status_change_trigger AS ENUM ('SYSTEM_AUTO', 'USER');

-- ============================================================================
-- GLOBAL TABLES
-- ============================================================================
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.platform_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.platform_roles (code, description)
VALUES ('SUPER_ADMIN', 'Platform Super Administrator with cross-platform governance')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE public.user_platform_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  platform_role_id UUID NOT NULL REFERENCES public.platform_roles(id) ON DELETE RESTRICT,
  granted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, platform_role_id)
);

-- ============================================================================
-- MANDAL TABLES
-- ============================================================================
CREATE TABLE public.mandals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  status mandal_status NOT NULL DEFAULT 'ACTIVE',
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_mandal_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  role mandal_role NOT NULL,
  status membership_status NOT NULL DEFAULT 'ACTIVE',
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, mandal_id),
  UNIQUE (mandal_id, user_id)
);

CREATE TABLE public.mandal_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL UNIQUE REFERENCES public.mandals(id) ON DELETE RESTRICT,
  sabha_weekday SMALLINT NOT NULL DEFAULT 0 CHECK (sabha_weekday BETWEEN 0 AND 6),
  sabha_start_time TIME NOT NULL DEFAULT '17:00:00',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (timezone = 'Asia/Kolkata'),
  auto_deactivate_absences SMALLINT NOT NULL DEFAULT 4 CHECK (auto_deactivate_absences = 4),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.mandal_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  email TEXT NOT NULL,
  role mandal_role NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- OPERATIONAL TABLES (Strictly scoped by mandal_id + composite FKs)
-- ============================================================================
CREATE TABLE public.members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  assigned_karyakar_id UUID,
  status member_status NOT NULL DEFAULT 'ACTIVE',
  deactivated_at TIMESTAMPTZ,
  deactivation_reason TEXT,
  consecutive_absences INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_absences >= 0),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (mandal_id, id),
  CONSTRAINT fk_member_karyakar_same_mandal
    FOREIGN KEY (mandal_id, assigned_karyakar_id)
    REFERENCES public.user_mandal_memberships(mandal_id, user_id)
    ON DELETE RESTRICT
);

CREATE TABLE public.sabha_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  sabha_date DATE NOT NULL,
  start_time TIME NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (timezone = 'Asia/Kolkata'),
  status sabha_status NOT NULL DEFAULT 'SCHEDULED',
  finalized_at TIMESTAMPTZ,
  finalized_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (mandal_id, id)
);

CREATE TABLE public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  sabha_event_id UUID NOT NULL,
  member_id UUID NOT NULL,
  status attendance_status NOT NULL DEFAULT 'PENDING',
  marked_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  marked_at TIMESTAMPTZ,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sabha_event_id, member_id),
  CONSTRAINT fk_attendance_event_same_mandal
    FOREIGN KEY (mandal_id, sabha_event_id)
    REFERENCES public.sabha_events(mandal_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_attendance_member_same_mandal
    FOREIGN KEY (mandal_id, member_id)
    REFERENCES public.members(mandal_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE public.sabha_visitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  sabha_event_id UUID NOT NULL UNIQUE,
  visitor_count INTEGER NOT NULL DEFAULT 0 CHECK (visitor_count >= 0),
  notes TEXT,
  recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_visitors_event_same_mandal
    FOREIGN KEY (mandal_id, sabha_event_id)
    REFERENCES public.sabha_events(mandal_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE public.member_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL,
  previous_status member_status NOT NULL,
  new_status member_status NOT NULL,
  reason TEXT NOT NULL,
  triggered_by_type status_change_trigger NOT NULL,
  triggered_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sabha_event_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_status_history_member_same_mandal
    FOREIGN KEY (mandal_id, member_id)
    REFERENCES public.members(mandal_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE public.member_assignment_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID NOT NULL REFERENCES public.mandals(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL,
  previous_karyakar_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  new_karyakar_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  transferred_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_assignment_history_member_same_mandal
    FOREIGN KEY (mandal_id, member_id)
    REFERENCES public.members(mandal_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mandal_id UUID REFERENCES public.mandals(id) ON DELETE RESTRICT,
  actor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX idx_members_mandal_karyakar ON public.members(mandal_id, assigned_karyakar_id);
CREATE INDEX idx_members_mandal_status ON public.members(mandal_id, status);
CREATE INDEX idx_sabha_events_mandal_date ON public.sabha_events(mandal_id, sabha_date DESC);
CREATE INDEX idx_attendance_mandal_event ON public.attendance(mandal_id, sabha_event_id);
CREATE INDEX idx_attendance_mandal_member ON public.attendance(mandal_id, member_id);
CREATE INDEX idx_audit_logs_mandal_created ON public.audit_logs(mandal_id, created_at DESC);
