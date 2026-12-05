# Database Test Results

## 1. Automated Migration & Contract Tests (`apps/api/tests/database-migrations.test.ts`)
Executed via `npm run test --workspace=@baps-sabha/api`:
- Verified all 15 tables exist and have `ENABLE ROW LEVEL SECURITY`.
- Verified all same-Mandal composite foreign keys and unique `(sabha_event_id, member_id)` attendance constraint.
- Verified PostgreSQL enum values match `@baps-sabha/shared` Zod schemas.
- Verified `prevent_mandal_id_change()`, `prevent_audit_mutation()`, and `validate_member_karyakar_assignment()` triggers.
- Verified removal of unconditional `is_platform_super_admin()` operational `SELECT` policies and `REVOKE/GRANT` on `SECURITY DEFINER` helpers.

## 2. Live PostgreSQL / Supabase Security Verification (`supabase/tests/verify_multi_mandal_security.sql`)
Covers all 10 required isolation & integrity scenarios in a `BEGIN; ... ROLLBACK;` transaction:
1. Two independent Mandals (`Mandal A`, `Mandal B`).
2. Users with distinct Mandal roles (`NIRIKSHAK`, `SAMPARK_KARYAKAR`, `SUPER_ADMIN`).
3. Cross-Mandal member assignment blocked.
4. Cross-Mandal attendance blocked.
5. Karyakar RLS restricted to own assigned team.
6. Nirikshak RLS restricted to own Mandal.
7. Suspended Mandal membership blocked.
8. Append-only historical records preserved (`DELETE` blocked).
9. Duplicate attendance blocked (`UNIQUE (sabha_event_id, member_id)`).
10. Unauthorized `mandal_id` modification blocked (`prevent_mandal_id_change()`).

**Execution Status**: **PENDING LIVE DB** — `supabase`, `psql`, and `docker` are not installed in the current local environment, and no remote Supabase connection string is configured. Script is ready to execute against a Supabase/PostgreSQL instance once connected.
