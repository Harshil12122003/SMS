# Database Migration Plan

## 1. Migration Sequence (Ordered, Additive Only)
1. `supabase/migrations/0001_initial_schema.sql` — Core enums, 14 tables, composite FKs, unique constraints, and base indexes.
2. `supabase/migrations/0002_rls_policies.sql` — Initial RLS enablement, helper functions, and base `SELECT` policies.
3. `supabase/migrations/0003_security_hardening_and_audit.sql` — `support_access_sessions` table, missing `created_at` columns, additional composite FKs, `updated_at`/`mandal_id` lock/append-only/Karyakar validation triggers, and performance indexes.
4. `supabase/migrations/0004_rls_complete_policies.sql` — `has_active_support_access()`, function `EXECUTE` hardening, replacement of permissive Super Admin operational policies, and complete `SELECT`/`INSERT`/`UPDATE` RLS policies.

## 2. Migration Safety Rules
- Never modify or delete previously applied migrations (`0001`–`0004`); all future changes must be new numbered migrations (`0005+`).
- Never use `ON DELETE CASCADE` on operational or historical tables (`ON DELETE RESTRICT` preserves audit history).
- Never reset or seed fake data into production databases.

## 3. Verification & Rollback
- **Pre-apply check**: Run `supabase/tests/verify_multi_mandal_security.sql` inside a `BEGIN; ... ROLLBACK;` transaction on a staging/local Supabase instance.
- **Rollback**: Since `0001`–`0004` are greenfield schema migrations, rollback before production data ingestion is a clean schema drop in a disposable local/staging DB; once live data exists, use forward-only corrective migrations.
- **Remote Execution Status**: Not yet applied to a remote Supabase project (no `.env` database credentials or local `supabase`/`psql` CLI present in this environment).
