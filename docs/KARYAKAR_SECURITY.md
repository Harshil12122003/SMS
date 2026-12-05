# Sampark Karyakar Security

1. **Strict Role Separation**: `requireMandalRole('SAMPARK_KARYAKAR')` blocks `NIRIKSHAK`-only users from Karyakar-only endpoints (`403 MANDAL_ROLE_REQUIRED`).
2. **Server-Derived Identity**: `karyakarUserId` is always `req.auth.user.id`; client payloads cannot override `assigned_karyakar_id` or `mandal_id`.
3. **No Cross-Team or Cross-Mandal Access**: Any request targeting another team's `memberId` or another Mandal's `eventId` is rejected with `403 TEAM_ACCESS_DENIED` or `404 SABHA_NOT_FOUND`.
4. **Event State Lock**: `PATCH /attendance/:eventId` rejects `SCHEDULED`, `COMPLETED`, and `CANCELLED` events (`409 SABHA_NOT_OPEN`).
5. **No Mandal-Wide Ranking Leakage**: `/performance` returns strictly own-team metrics.
