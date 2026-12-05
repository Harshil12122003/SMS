# Platform Super Admin API

All endpoints are mounted under `/api/v1/platform` and require `authenticateUser` + `requirePlatformRole('SUPER_ADMIN')` + fine-grained `requirePermission(...)`.

| Method & Path | Permission | Description |
| :--- | :--- | :--- |
| `GET /api/v1/platform/overview` | `platform:mandals:manage` | Platform KPIs, trends, recent Mandals & audit logs |
| `GET /api/v1/platform/mandals` | `platform:mandals:manage` | Search, filter (`status`, `location`), paginate Mandals |
| `POST /api/v1/platform/mandals` | `platform:mandals:manage` | Create Mandal + Nirikshak + `mandal_settings` |
| `GET /api/v1/platform/mandals/:mandalId` | `platform:mandals:manage` | Mandal profile & settings metadata |
| `PATCH /api/v1/platform/mandals/:mandalId` | `platform:mandals:manage` | Update Mandal metadata |
| `POST /api/v1/platform/mandals/:mandalId/activate` | `platform:mandals:manage` | Activate Mandal |
| `POST /api/v1/platform/mandals/:mandalId/suspend` | `platform:mandals:manage` | Suspend Mandal (requires audit `reason`) |
| `POST /api/v1/platform/mandals/:mandalId/archive` | `platform:mandals:manage` | Archive Mandal (requires audit `reason`) |
| `GET /api/v1/platform/nirikshaks` | `platform:mandals:manage` | List/search Nirikshak memberships |
| `POST /api/v1/platform/mandals/:mandalId/nirikshak` | `platform:mandals:manage` | Assign or replace primary Nirikshak for Mandal |
| `PATCH /api/v1/platform/nirikshaks/:membershipId/status` | `platform:mandals:manage` | Activate/deactivate Nirikshak membership |
| `GET /api/v1/platform/users` | `platform:mandals:manage` | List/search global users & memberships |
| `PATCH /api/v1/platform/users/:userId/status` | `platform:mandals:manage` | Activate/deactivate global user (self-deactivation blocked) |
| `GET /api/v1/platform/support-access` | `platform:support:manage` | List support sessions with computed status |
| `POST /api/v1/platform/support-access` | `platform:support:manage` | Create time-bound, Mandal-specific support session |
| `POST /api/v1/platform/support-access/:id/revoke` | `platform:support:manage` | Revoke active support session |
| `GET /api/v1/platform/activity-logs` | `platform:audit:read` | Read-only append-only audit logs |
| `GET / PATCH /api/v1/platform/settings` | `platform:mandals:manage` | Read/update platform-wide settings |
