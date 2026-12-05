# Playwright E2E Test Results

- **Command**: `$env:E2E_STAGING_ENABLED='true'; npm run test:e2e --workspace=@baps-sabha/web`
- **Exit Code**: `0` (**`8/8` passed in `1.5m`** in Chromium against live Express API `:4000` + Next.js `:3100` + staging Supabase):
  1–5. `auth-and-routing.spec.ts` (`5/5` passed): Home, `/login`, `/forgot-password`, `/reset-password`, `/access-denied`, unauthenticated redirects.
  6. `Platform Super Admin`: Sign in -> `/platform` -> `/platform/mandals` -> Sign out.
  7. `Mandal Nirikshak`: Sign in -> `/mandal` -> `/mandal/members` -> Sign out.
  8. `Sampark Karyakar`: Sign in -> `/karyakar` -> `/karyakar/attendance` -> mark `PRESENT` -> `Save Attendance` (`Saved 1 attendance update`) -> `/mandal` blocked (`/access-denied`).
