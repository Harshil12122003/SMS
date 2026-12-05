# Sampark Karyakar Portal Architecture

## 1. Identity & Assignment Model Verification
Verified across `0001`–`0006` migrations, RLS policies, and backend middleware:
1. `auth.uid()` (Supabase Auth) → `public.users.id` (1:1 PK).
2. `public.user_mandal_memberships` maps `(user_id, mandal_id)` to `role = 'SAMPARK_KARYAKAR'`, `status = 'ACTIVE'`.
3. `members.assigned_karyakar_id` stores **`public.users.id`** (`auth.uid()`), enforced by composite FK `(mandal_id, assigned_karyakar_id)` → `user_mandal_memberships(mandal_id, user_id)` and trigger `trg_members_validate_karyakar` (requiring `ACTIVE` `SAMPARK_KARYAKAR`).
4. RLS policies (`members_select`, `attendance_select`, `attendance_insert`, `attendance_update`) and `SupabaseKaryakarRepository` both enforce `assigned_karyakar_id = auth.uid()` and `mandal_id`.

## 2. Frontend Portal (`/karyakar/*`)
Protected by `<AuthGuard requiredMandalRoles={['SAMPARK_KARYAKAR']}>` and `KaryakarLayout`:
- `/karyakar` — Team overview, pending attendance alert, upcoming/open Sabha, recent history.
- `/karyakar/members` & `/karyakar/members/[memberId]` — Assigned Haribhakto directory & profile.
- `/karyakar/attendance` — Mobile-first large-button attendance marking (`PRESENT` / `ABSENT` / `PENDING`) for `OPEN` Sabhas with optimistic concurrency (`expectedUpdatedAt`).
- `/karyakar/history` — Team Sabha attendance history.
- `/karyakar/performance` — Own team attendance %, member-wise %, monthly trend, follow-up list.
- `/karyakar/absence-warnings` — Consecutive absence warnings with last `PRESENT` date.
- `/karyakar/profile` — Karyakar identity & active Mandal context.
