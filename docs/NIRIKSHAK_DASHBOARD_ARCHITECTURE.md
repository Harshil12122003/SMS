# Nirikshak Dashboard Architecture

## 1. Layout & Routes (`/mandal/*`)
Protected by `<AuthGuard requiredMandalRoles={['NIRIKSHAK']}>` and wrapped in `MandalLayout`:
- `/mandal` — Mandal overview (KPIs, absence warnings, unassigned members, recent Sabhas, recent audit activity, quick actions).
- `/mandal/members` & `/mandal/members/[memberId]` — Paginated Haribhakto directory, search/filter, add/edit, permanent UUID profile, attendance/assignment/status histories, Karyakar transfer, Nirikshak reactivation.
- `/mandal/karyakars` & `/mandal/karyakars/[karyakarId]` — Sampark Karyakar directory, add/invite reusing global user, edit, activate/deactivate (preserving members for reassignment), team attendance % & history.
- `/mandal/sabhas` — Weekly Sabha lifecycle (`SCHEDULED`, `OPEN`, `COMPLETED`, `CANCELLED`).
- `/mandal/attendance` — Event attendance monitoring, `PRESENT`/`ABSENT`/`PENDING` marking, audited post-completion corrections.
- `/mandal/visitors` — Session-only `sabha_visitors` counts.
- `/mandal/reports` — Overall Mandal %, team rankings, member stats, absence warnings.
- `/mandal/audit-logs` — Read-only Mandal audit log viewer.
- `/mandal/settings` — Mandal-specific weekly Sabha weekday, start time, `Asia/Kolkata` timezone.
