# Production Cutover Plan

**Prerequisite**: All Phase 8 Staging Verification checks (migrations `0001`–`0006`, `verify_multi_mandal_security.sql`, live Supabase Auth, `RUN_LIVE_SUPABASE_TESTS=true`, and `E2E_STAGING_ENABLED=true`) must pass before executing this plan.

## 1. Pre-Cutover Checklist
1. Initialize Git repository and tag the verified release commit.
2. Create a dedicated **production** Supabase project (separate from staging).
3. Enable daily automated backups and point-in-time recovery (PITR) on production Supabase.
4. Configure production secrets in hosting providers only (never commit `.env`):
   - Express API host (Render/Railway/Fly): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGIN=https://<prod-web-domain>`, `NODE_ENV=production`.
   - Next.js host (Vercel): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL=https://<prod-api-domain>`.

## 2. Database & Auth Cutover
1. Apply `supabase/migrations/0001_initial_schema.sql` through `0006_mandal_nirikshak_constraints.sql` in order.
2. Configure Supabase Auth Site URL and `/reset-password` redirect URL for the production domain.
3. Provision the initial Platform Super Admin user in Supabase Auth, `public.users`, and `public.user_platform_roles` (`SUPER_ADMIN`).

## 3. Post-Cutover Smoke Checks
1. Verify `GET /api/v1/health` (`200 OK`) and `GET /api/v1/ready` (`supabaseConfigured: true`).
2. Sign in as Platform Super Admin on `/login` and verify `/platform` loads.
3. Confirm uptime monitoring on `/api/v1/health`.
