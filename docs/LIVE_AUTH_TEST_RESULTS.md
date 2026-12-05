# Live Authentication Test Results

- **Live Supabase Auth (`apps/api/tests/live-supabase.integration.test.ts` & Playwright E2E)**: **PASSED**:
  - Real `admin.auth.admin.createUser` + `anon.auth.signInWithPassword` + `SupabaseAuthRepository.verifyAccessToken` verified against `iqmufmvlsokxdprknyfb.supabase.co`.
  - Real browser sign-in, `/api/v1/me` hydration, role-based routing (`/platform`, `/mandal`, `/karyakar`), unauthorized role redirect (`/access-denied`), and sign-out verified in Chromium.
- **Mocked Auth Security Tests (`apps/api/tests/auth.test.ts`)**: **PASSED (`12/12`)**.
