# Production Readiness Checklist

- [x] Shared Zod validation & TypeScript strict mode across all workspaces
- [x] Rate limiting (`120 req/min/IP`), `helmet()`, `cors()`, `trust proxy`, sanitized 500 logging
- [x] Full Next.js + Express production build passing (`32` Next.js routes)
- [x] `37` mocked unit/API/migration contract tests passing
- [x] Migrations `0001`–`0006` applied to staging Supabase project (`iqmufmvlsokxdprknyfb.supabase.co`)
- [x] `supabase/tests/verify_multi_mandal_security.sql` passed (`10/10`, `16/16` tables RLS-enabled, `35` policies, `20` triggers)
- [x] `RUN_LIVE_SUPABASE_TESTS=true npm run test --workspace=@baps-sabha/api` passed (`39/39` total)
- [x] `E2E_STAGING_ENABLED=true npm run test:e2e --workspace=@baps-sabha/web` passed (`8/8` in Chromium)
- [ ] **Production Cutover (Requires Explicit User Approval)**: Provision separate production Supabase project, enable daily backups/PITR, set production hosting env vars, apply `0001`–`0006`, and configure HTTPS/CORS/alerts.
