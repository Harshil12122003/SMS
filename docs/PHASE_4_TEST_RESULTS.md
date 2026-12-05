# Phase 4 Test Results

## 1. Mocked vs. Live Integration Status
- **Mocked Integration Tests (`apps/api/tests/platform.test.ts`)**: Executed via Vitest + Supertest against `InMemoryPlatformStore` implementing `AuthRepository` and `PlatformRepository`.
- **Live Supabase Integration**: **NOT EXECUTED** — No `.env` Supabase project credentials or local PostgreSQL instance are configured in this workspace.

## 2. Automated Test Coverage (`13/13` Scenarios)
1. Platform Super Admin dashboard overview (`GET /api/v1/platform/overview`).
2. Non-platform user blocked from platform APIs (`403 PLATFORM_ROLE_REQUIRED`).
3. Create Mandal workflow (`POST /api/v1/platform/mandals`).
4. Duplicate Mandal code rejected (`409 DUPLICATE_MANDAL_CODE`).
5. Existing global Nirikshak account reused without duplication.
6. `NIRIKSHAK` membership assigned (`ACTIVE`).
7. `mandal_settings` initialized (`Asia/Kolkata`, `autoDeactivateAbsences: 4`).
8. Suspended Mandal blocks operational access (`403 MANDAL_NOT_ACTIVE`).
9. Modifying Mandal A does not affect Mandal B.
10. Support access expires automatically when `expires_at <= now()`.
11. Revoked support access cannot be reused (`403 SUPPORT_ACCESS_REQUIRED`).
12. Audit logs cannot be modified or deleted (`404` on `DELETE`).
13. Private operational data (`members`, `attendance`, `sabhaVisitors`) is not exposed.
