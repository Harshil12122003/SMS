# Sampark Karyakar API Reference

Mounted at `/api/v1/karyakar/*` and `/api/v1/mandals/:mandalId/karyakar/*`. All routes enforce `authenticateUser` → `resolveMandalContext` → `requireMandalRole('SAMPARK_KARYAKAR')` → `requirePermission(...)`.

| Endpoint | Permission | Description |
| :--- | :--- | :--- |
| `GET /dashboard` | `reports:team:read` | Team overview stats, recent history, upcoming/open Sabha |
| `GET /members` | `members:read` | List/search assigned Haribhakto only |
| `POST /members` | `members:create` | Add Haribhakto (server forces `assigned_karyakar_id = req.auth.user.id`) |
| `GET /members/:memberId` | `members:read` | Assigned member profile (filtered to current assignment window) |
| `PATCH /members/:memberId` | `members:update` | Update basic details of assigned member |
| `GET /sabha-events` | `sabha:read` | List Mandal Sabha events |
| `GET /attendance/:eventId` | `attendance:mark_team` | Get assigned team attendance sheet for Sabha |
| `PATCH /attendance/:eventId` | `attendance:mark_team` | Mark `PRESENT`/`ABSENT`/`PENDING` (`OPEN` Sabha only, `expectedUpdatedAt` concurrency check) |
| `GET /history` | `reports:team:read` | Team Sabha attendance history |
| `GET /performance` | `reports:team:read` | Own team % and member-wise % (no other teams or Mandal-wide rankings) |
| `GET /absence-warnings` | `reports:team:read` | Assigned members with consecutive eligible absences |
