# API Integration Test Results

- **Mocked API Integration Tests (`vitest run`)**: **PASSED (`32/32`)** — `health.test.ts` (2), `auth.test.ts` (12), `platform.test.ts` (9), `mandal.test.ts` (5), `karyakar.test.ts` (4).
- **Live Supabase Staging Integration (`RUN_LIVE_SUPABASE_TESTS=true npm run test --workspace=@baps-sabha/api`)**: **PASSED (`2/2`, exit code 0)** — verified `platform_settings`, anon RLS block, live Auth, Mandal + Nirikshak + Karyakar + Member creation, 4 Sabhas `OPEN` -> Karyakar `ABSENT` -> `COMPLETED` -> 4-absence auto-deactivation, Nirikshak reactivation, and clean synthetic record teardown.
