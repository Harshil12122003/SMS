# Nirikshak API Reference

Mounted at `/api/v1/mandal/*` (via `X-Mandal-Id`) and `/api/v1/mandals/:mandalId/*`. All routes enforce `authenticateUser` -> `resolveMandalContext` -> `requireMandalRole('NIRIKSHAK')` -> `requirePermission(...)`.

| Endpoint | Permission | Description |
| :--- | :--- | :--- |
| `GET /dashboard` | `reports:mandal:read` | Mandal overview stats, warnings, unassigned members, recent Sabhas & logs |
| `GET /members` | `members:read` | Paginated, searchable, filterable Haribhakto list |
| `POST /members` | `members:create` | Register Haribhakto (validates same-Mandal active Karyakar) |
| `GET /members/:memberId` | `members:read` | Full profile with attendance, assignment, and status histories |
| `PATCH /members/:memberId` | `members:update` | Update Haribhakto details |
| `POST /members/:memberId/transfer` | `members:transfer` | Transfer Haribhakto to another active Karyakar in same Mandal |
| `POST /members/:memberId/reactivate` | `members:reactivate` | Reactivate deactivated Haribhakto (Nirikshak only, audited) |
| `GET /karyakars`, `POST /karyakars` | `mandal:karyakars:manage` | List or invite/assign Sampark Karyakars |
| `GET /karyakars/:id`, `PATCH /karyakars/:id`, `PATCH /karyakars/:id/status` | `mandal:karyakars:manage` | Profile, edit, activate/deactivate Karyakar |
| `GET /sabha-events`, `POST /sabha-events`, `PATCH /sabha-events/:id`, `POST /sabha-events/:id/status` | `sabha:read` / `sabha:manage` | Weekly Sabha CRUD & status transitions |
| `GET /attendance/:sabhaEventId`, `PUT /attendance` | `attendance:manage_all` | View and mark/correct attendance |
| `GET /visitors`, `PUT /visitors/:sabhaEventId` | `visitors:manage` | Session-only visitor counts |
| `GET /reports` | `reports:mandal:read` | Mandal rankings, team/member stats, monthly trends, warnings |
| `GET /audit-logs` | `reports:mandal:read` | Read-only Mandal audit trail |
| `GET /settings`, `PATCH /settings` | `mandal:settings:manage` | Mandal Sabha weekday, start time, `Asia/Kolkata` |
