# Phase 3 Test Results

## 1. Test Environment Distinction
- **Mocked Unit/Integration Tests (`apps/api/tests/auth.test.ts`)**: Executed via Vitest + Supertest using `MockAuthRepository` (in-memory deterministic tokens, memberships, and support sessions).
- **Live Supabase Auth Integration**: **NOT EXECUTED** — No live Supabase URL/keys are configured in `.env` in this workspace.

## 2. Automated Security Test Coverage (`12/12` Scenarios)
1. Valid login JWT resolves `/api/v1/me`.
2. Invalid/missing Bearer token returns `401 UNAUTHENTICATED`.
3. Expired JWT returns `401 INVALID_OR_EXPIRED_TOKEN`.
4. User with no Mandal membership routes to `/access-denied`.
5. User with one active Mandal auto-selects it (`defaultMandalId` set).
6. User with multiple active Mandals routes to `/select-mandal` and can switch.
7. Selecting an unauthorized Mandal returns `403 MANDAL_ACCESS_DENIED`.
8. Accessing a `SUSPENDED` Mandal returns `403 MANDAL_NOT_ACTIVE`.
9. `SAMPARK_KARYAKAR` accessing `NIRIKSHAK` route returns `403 MANDAL_ROLE_REQUIRED`.
10. `NIRIKSHAK` accessing another Mandal returns `403 MANDAL_ACCESS_DENIED`.
11. Mismatched `X-Mandal-Id` vs route `:mandalId` returns `409 MANDAL_CONTEXT_CONFLICT`.
12. `SUPER_ADMIN` without active support session receives `403 SUPPORT_ACCESS_REQUIRED` on operational data, and `200` with `SUPPORT_SESSION` when active.
