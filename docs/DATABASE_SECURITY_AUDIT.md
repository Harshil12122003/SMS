# Database Security Audit

## 1. Audit Scope
Inspected `supabase/migrations/0001_initial_schema.sql`, `supabase/migrations/0002_rls_policies.sql`, `supabase/config.toml`, and `@baps-sabha/shared` schemas against multi-tenant isolation and RBAC requirements.

## 2. Findings & Remediations

| ID | Severity | Finding | Remediation (Migrations `0003` & `0004`) |
| :--- | :--- | :--- | :--- |
| **SEC-01** | **Critical** | `0002_rls_policies.sql` granted unconditional `is_platform_super_admin()` `SELECT` access on `members`, `sabha_events`, `attendance`, and `sabha_visitors`. | Added `support_access_sessions` table and `has_active_support_access(mandal_id)` helper; replaced unconditional Super Admin policies with time-bounded, audited support-session checks. |
| **SEC-02** | **High** | `0002_rls_policies.sql` only defined `SELECT` policies, leaving `INSERT`/`UPDATE` policies undefined for authenticated RLS flows. | Added explicit `INSERT` and `UPDATE` policies with `WITH CHECK` constraints for all roles across all 15 tables, while omitting `DELETE` policies on operational/historical tables. |
| **SEC-03** | **High** | `members.assigned_karyakar_id` checked composite FK `(mandal_id, assigned_karyakar_id)` against `user_mandal_memberships` without verifying `role = 'SAMPARK_KARYAKAR'` and `status = 'ACTIVE'`. | Added `validate_member_karyakar_assignment()` `BEFORE INSERT OR UPDATE` trigger on `members`. |
| **SEC-04** | **High** | No database-level trigger prevented `UPDATE` of `mandal_id` on operational tables. | Added `prevent_mandal_id_change()` `BEFORE UPDATE` trigger to all Mandal-owned operational tables. |
| **SEC-05** | **Medium** | Historical/audit tables (`audit_logs`, `member_status_history`, `member_assignment_history`) lacked `BEFORE UPDATE OR DELETE` immutability enforcement. | Added `prevent_audit_mutation()` triggers making all three tables strictly append-only. |
| **SEC-06** | **Medium** | `SECURITY DEFINER` helper functions lacked explicit `REVOKE ALL FROM PUBLIC` / `GRANT EXECUTE TO authenticated`. | Revoked `PUBLIC` execute privileges and granted `EXECUTE` strictly to `authenticated`. |

## 3. Verified Security Guarantees
- RLS is enabled on all 15 tables (`0002` + `0004`).
- `SAMPARK_KARYAKAR` attendance writes are restricted at the RLS level to `assigned_karyakar_id = auth.uid()` AND `sabha_events.status = 'OPEN'`.
- Suspended/archived Mandals immediately block `is_active_mandal_member()` and `has_mandal_role()`.
- `SUPABASE_SERVICE_ROLE_KEY` remains strictly server-side (`apps/api` only).
