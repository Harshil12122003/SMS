# Sampark Karyakar Workflows

1. **Attendance Marking (`/karyakar/attendance`)**:
   - Karyakar selects an `OPEN` Sabha event.
   - Backend returns only active members assigned to `req.auth.user.id` with `joining_date <= sabha_date`.
   - Karyakar taps `PRESENT` / `ABSENT` / `PENDING` and saves; backend validates `sabha.status === 'OPEN'`, team ownership, and `expectedUpdatedAt` concurrency token.
2. **Member Reassignment Privacy**:
   - When a member is transferred away, `assigned_karyakar_id` updates immediately, revoking the previous Karyakar's access (`403 TEAM_ACCESS_DENIED`).
   - When a member is transferred *to* a Karyakar, `getAssignedMemberProfile()` filters `attendanceHistory` to Sabhas on or after the assignment start date (`member_assignment_history.created_at`) so prior teams' private records are not exposed.
3. **Absence Warnings**:
   - Reuses `computeMemberMetrics()` from `attendanceEngine.ts` (`PENDING` ignored, `CANCELLED` excluded, `PRESENT` resets streak). Reactivation remains Nirikshak-only.
