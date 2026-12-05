# Phase 5 Test Results

## 1. Mocked vs. Live Integration Status
- **Mocked Integration & Engine Tests (`apps/api/tests/mandal.test.ts`)**: Executed via Vitest + Supertest against `InMemoryMandalStore` and `computeMemberMetrics` / `computeTeamMetrics`.
- **Live Supabase Integration**: **NOT EXECUTED** — No `.env` Supabase project credentials or local PostgreSQL instance are configured in this workspace.

## 2. Automated Test Coverage (`apps/api/tests/mandal.test.ts`)
- Authorization & tenant isolation (own Mandal allowed, cross-Mandal `403`, Karyakar role `403`, inactive membership `403`, header/route `mandalId` tampering `409`).
- Member creation, duplicate ID `409`, transfer + assignment history, Karyakar deactivation preserving active members for reassignment.
- Sabha duplicate date `409`, `PENDING` blocking `COMPLETED` (`409`), 4-consecutive-absence auto-deactivation, idempotency, Nirikshak reactivation.
- Visitors not creating permanent members, read-only audit logs (`404` on `DELETE`), audited settings updates.
- Pure engine verification: `PRESENT` resets streak, `PENDING` ignored, `CANCELLED` excluded, `joiningDate` eligibility enforced.
