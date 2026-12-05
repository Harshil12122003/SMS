# Nirikshak Operational Workflows

1. **Sabha Lifecycle**: `SCHEDULED` -> `OPEN` (auto-creates `PENDING` attendance rows for eligible active members where `joining_date <= sabha_date`) -> `COMPLETED` (blocked with `409 PENDING_ATTENDANCE_EXISTS` if any row is still `PENDING`). `CANCELLED` events are excluded from percentages and streaks.
2. **Four-Absence Auto-Deactivation (`attendanceEngine.ts`)**:
   - Evaluates eligible `COMPLETED` Sabhas (`sabha_date >= joining_date`) in reverse chronological order.
   - `PRESENT` resets/stops the streak; `PENDING` is skipped; `ABSENT` increments.
   - At 4 consecutive `ABSENT` records, active members transition to `DEACTIVATED` idempotently, recording `member_status_history` (`SYSTEM_AUTO`) and `audit_logs` (`MEMBER_AUTO_DEACTIVATED`).
   - Only Nirikshak can reactivate via `POST /members/:memberId/reactivate`.
3. **Karyakar Deactivation**: Deactivating a Karyakar sets `user_mandal_memberships.status = 'INACTIVE'` without deactivating their assigned Haribhakto; those members appear under `unassignedOnly=true` for reassignment.
4. **Visitors**: Stored only in `sabha_visitors` keyed by `sabha_event_id`; never creates `members` or `users`.
