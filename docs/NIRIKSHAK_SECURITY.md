# Nirikshak Security Model

1. **Mandal Isolation**: Every query and mutation in `SupabaseMandalRepository` filters strictly by `mandal_id = req.mandalContext.mandalId`, backed by PostgreSQL RLS and composite FKs (`0001`–`0006`).
2. **Role & Context Enforcement**: All `/api/v1/mandal/*` and `/api/v1/mandals/:mandalId/*` routes pass through `authenticateUser`, `resolveMandalContext`, `requireMandalRole('NIRIKSHAK')`, and `requirePermission(...)`.
3. **No Duplicate Sabha Sessions**: Enforced at both service level and database level (`idx_unique_active_sabha_per_date` in `0006_mandal_nirikshak_constraints.sql`).
4. **Audited Post-Completion Edits**: Editing attendance on a `COMPLETED` Sabha requires `correctionReason` and writes `ATTENDANCE_CORRECTED` to `audit_logs`.
5. **Immutable Audit Trail**: No `PUT`/`PATCH`/`DELETE` endpoints exist for `/audit-logs`.
