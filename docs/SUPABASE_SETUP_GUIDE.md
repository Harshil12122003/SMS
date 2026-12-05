# Supabase Staging & Local Setup Guide

## 1. Prerequisites
- Dedicated **staging** Supabase project (never connect to production during testing) OR local Docker + Supabase CLI (`npm install -g supabase` / Scoop / Homebrew).

## 2. Environment Variables (Do Not Commit Secrets)
1. **Backend (`apps/api/.env` or root `.env`)**:
   - `SUPABASE_URL` — Staging project URL
   - `SUPABASE_ANON_KEY` — Staging anon key
   - `SUPABASE_SERVICE_ROLE_KEY` — Server-side only (NEVER expose to `apps/web`)
   - `PORT=4000`, `NODE_ENV=development`, `CORS_ORIGIN=http://localhost:3000`
2. **Frontend (`apps/web/.env.local`)**:
   - `NEXT_PUBLIC_SUPABASE_URL` — Staging project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Staging anon key
   - `NEXT_PUBLIC_API_URL=http://localhost:4000`

## 3. Applying Migrations (`0001`–`0006`)
Apply in strict numerical order via `supabase db push` or SQL Editor:
1. `0001_initial_schema.sql`
2. `0002_rls_policies.sql`
3. `0003_security_hardening_and_audit.sql`
4. `0004_rls_complete_policies.sql`
5. `0005_platform_admin_enhancements.sql`
6. `0006_mandal_nirikshak_constraints.sql`

## 4. Supabase Auth Configuration
- Enable **Email** provider.
- Add Redirect URLs: `http://localhost:3000/reset-password` (and staging/production domain equivalents).
- Provision staging test identities: Platform Super Admin, Mandal A Nirikshak, Mandal A Karyakar A & B, Mandal B Nirikshak & Karyakar.
