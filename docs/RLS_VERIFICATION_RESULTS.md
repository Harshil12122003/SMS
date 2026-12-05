# RLS Verification Results

- **Live PostgreSQL RLS Execution (`supabase/tests/verify_multi_mandal_security.sql`)**: **PASSED (`10/10` scenarios, rolled back cleanly)** against `iqmufmvlsokxdprknyfb.supabase.co`:
  - `RLS Check (16 tables): ALL ENABLED`
  - `Active RLS Policies: 35`
  - `Custom Triggers: 20`
- **Live Anon RLS Integration (`apps/api/tests/live-supabase.integration.test.ts`)**: **PASSED** (unauthenticated `anon` queries on `members` and `attendance` returned `0` rows).
- **Static Migration Contract Tests (`apps/api/tests/database-migrations.test.ts`)**: **PASSED (`5/5`)**.
