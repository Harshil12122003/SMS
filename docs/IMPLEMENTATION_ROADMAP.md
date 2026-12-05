# Implementation Roadmap (0 to 1)

## Phases 1–7 (Completed)
- [x] Phase 1: Monorepo foundation, architecture & RBAC docs
- [x] Phase 2: Database hardening (`0003`–`0004`), SQL verification & contract tests
- [x] Phase 3: Supabase Auth, JWT/Mandal middleware, login/reset/switcher UI
- [x] Phase 4: Platform Super Admin Panel (`0005`, `/platform/*`)
- [x] Phase 5: Mandal Nirikshak Dashboard (`0006`, 4-absence engine, `/mandal/*`)
- [x] Phase 6: Sampark Karyakar Portal (`/karyakar/*`) & identity model verification
- [x] Phase 7: Migration audit, API hardening, Playwright E2E & readiness docs

## Phase 8: Live Staging Verification & Production Preparation (Completed)
- [x] Applied migrations `0001`–`0006` to staging Supabase (`iqmufmvlsokxdprknyfb.supabase.co`)
- [x] Executed live SQL RLS verification (`verify_multi_mandal_security.sql`: 10/10 passed)
- [x] Executed `RUN_LIVE_SUPABASE_TESTS=true` (`39/39` passed)
- [x] Executed `E2E_STAGING_ENABLED=true` Playwright suite (`8/8` passed)
- [x] Fixed PostgREST ambiguous FK embeds & `AuthContext` `useEffect` loop

## Phase 9: Production Cutover & Monitoring (Awaiting Explicit Approval)
- [ ] Apply verified migrations to production Supabase, provision initial Super Admin, and enable backups/monitoring.
