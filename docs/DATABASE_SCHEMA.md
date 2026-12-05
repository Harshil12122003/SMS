# Multi-Tenant Database Schema

All primary keys use `UUID` (`gen_random_uuid()`). All timestamps use `TIMESTAMPTZ` (stored in UTC; Sabha scheduling and display rules operate in `Asia/Kolkata`).

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ user_platform_roles : has
    platform_roles ||--o{ user_platform_roles : grants
    users ||--o{ support_access_sessions : requests
    mandals ||--o{ support_access_sessions : audited_for
    users ||--o{ user_mandal_memberships : belongs_to
    mandals ||--o{ user_mandal_memberships : has
    mandals ||--|| mandal_settings : configures
    mandals ||--o{ mandal_invitations : issues
    mandals ||--o{ members : owns
    users ||--o{ members : assigned_karyakar
    mandals ||--o{ sabha_events : schedules
    sabha_events ||--o{ attendance : tracks
    members ||--o{ attendance : has
    sabha_events ||--o| sabha_visitors : records
    members ||--o{ member_status_history : logs
    members ||--o{ member_assignment_history : logs
    mandals ||--o{ audit_logs : records
```

---

## 2. Table Groups (15 Tables)

### Global Tables
1. **`users`**: Global identity profile (`id UUID PK` linked to `auth.users(id)`, `email`, `full_name`, `phone`, `is_active`, `created_at`, `updated_at`).
2. **`platform_roles`**: Lookup table (`SUPER_ADMIN`).
3. **`user_platform_roles`**: Maps `user_id` to `platform_role_id`, `granted_by`, `created_at`.
4. **`support_access_sessions`**: Temporary audited support sessions (`id UUID PK`, `super_admin_user_id`, `mandal_id`, `reason`, `granted_at`, `expires_at`, `revoked_at`).

### Mandal Tables
5. **`mandals`**: `id UUID PK`, `name`, `slug UNIQUE`, `city`, `state`, `status` (`ACTIVE`, `SUSPENDED`, `ARCHIVED`), `created_by`, `created_at`, `updated_at`.
6. **`user_mandal_memberships`**: `id UUID PK`, `user_id`, `mandal_id`, `role` (`NIRIKSHAK`, `SAMPARK_KARYAKAR`), `status` (`ACTIVE`, `INACTIVE`), `created_at`, `updated_at`. Unique `(user_id, mandal_id)` and `(mandal_id, user_id)`.
7. **`mandal_settings`**: `id UUID PK`, `mandal_id UNIQUE`, `sabha_weekday` (`0..6`), `sabha_start_time` (`TIME`), `timezone` (`'Asia/Kolkata'`), `auto_deactivate_absences` (`4`), `updated_by`, `created_at`, `updated_at`.
8. **`mandal_invitations`**: `id UUID PK`, `mandal_id`, `email`, `role`, `token_hash UNIQUE`, `invited_by`, `expires_at`, `accepted_at`, `created_at`.

### Operational Tables (All carry `mandal_id NOT NULL`)
9. **`members`**: Permanent `id UUID PK`, `mandal_id`, `full_name`, `phone`, `email`, `address`, `joining_date`, `assigned_karyakar_id`, `status` (`ACTIVE`, `DEACTIVATED`), `deactivated_at`, `deactivation_reason`, `consecutive_absences`, `created_at`, `updated_at`. Composite FK `(mandal_id, assigned_karyakar_id)` -> `user_mandal_memberships(mandal_id, user_id)`. Trigger `trg_members_validate_karyakar` enforces `ACTIVE` `SAMPARK_KARYAKAR` role.
10. **`sabha_events`**: `id UUID PK`, `mandal_id`, `title`, `sabha_date`, `start_time`, `timezone` (`'Asia/Kolkata'`), `status` (`SCHEDULED`, `OPEN`, `COMPLETED`, `CANCELLED`), `finalized_at`, `finalized_by`, `created_at`, `updated_at`. Unique `(mandal_id, id)`.
11. **`attendance`**: `id UUID PK`, `mandal_id`, `sabha_event_id`, `member_id`, `status` (`PRESENT`, `ABSENT`, `PENDING`), `marked_by`, `marked_at`, `updated_by`, `created_at`, `updated_at`. Unique `(sabha_event_id, member_id)`. Composite FKs to `sabha_events(mandal_id, id)` and `members(mandal_id, id)`.
12. **`sabha_visitors`**: `id UUID PK`, `mandal_id`, `sabha_event_id UNIQUE`, `visitor_count >= 0`, `notes`, `recorded_by`, `created_at`, `updated_at`. Composite FK to `sabha_events(mandal_id, id)`.
13. **`member_status_history`**: Append-only (`trg_member_status_history_immutable`). Composite FKs to `members(mandal_id, id)` and `sabha_events(mandal_id, id)`.
14. **`member_assignment_history`**: Append-only (`trg_member_assignment_history_immutable`). Composite FKs to `members(mandal_id, id)` and `user_mandal_memberships(mandal_id, user_id)` for previous/new Karyakar.
15. **`audit_logs`**: Append-only (`trg_audit_logs_immutable`). `mandal_id NULL` for platform events, `NOT NULL` for Mandal events.

---

## 3. Database-Level Invariants & Triggers
- **`prevent_mandal_id_change()`**: Blocks any `UPDATE` attempting to change `mandal_id` on tenant-scoped tables.
- **`prevent_audit_mutation()`**: Blocks `UPDATE` and `DELETE` on `audit_logs`, `member_status_history`, and `member_assignment_history`.
- **`validate_member_karyakar_assignment()`**: Ensures `assigned_karyakar_id` is an `ACTIVE` `SAMPARK_KARYAKAR` in the same Mandal.
- **`set_updated_at()`**: Automatically maintains `updated_at` on mutable tables.
