# Platform Super Admin Security

1. **Strict Role Enforcement**: Every `/api/v1/platform/*` route requires `SUPER_ADMIN` in `user_platform_roles` verified from the database after JWT verification.
2. **One Primary Nirikshak per Mandal**: Enforced at the database level via partial unique index `idx_one_active_nirikshak_per_mandal` (`0005_platform_admin_enhancements.sql`) and in `assignOrReplaceNirikshak()` scoped strictly to `mandal_id`.
3. **No Cross-Mandal Side Effects**: Replacing a Nirikshak or updating/suspending one Mandal never modifies the user's memberships in other Mandals.
4. **Audited Support Access**: Super Admin cannot access operational Mandal data (`members`, `attendance`, `sabha_visitors`) without an active, non-expired, non-revoked `support_access_sessions` row, capped by `platform_settings.support_session_max_minutes`.
5. **Immutable Audit Logs**: `audit_logs` has no update/delete API endpoints and is protected by `trg_audit_logs_immutable` in PostgreSQL.
6. **No Temporary Passwords**: New Nirikshaks are onboarded via Supabase `inviteUserByEmail()`, never via plaintext temporary passwords.
