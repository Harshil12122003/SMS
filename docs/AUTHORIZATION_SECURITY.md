# Authorization Security

## 1. Middleware Pipeline (`apps/api/src/middleware/auth.ts`)
Every protected endpoint executes in strict order:
1. `authenticateUser` — Verifies Bearer JWT (`401` on missing/invalid/expired), resolves `public.users` (`403` if `is_active = false`).
2. `resolveMandalContext` — Resolves `mandalId` from `:mandalId` or `X-Mandal-Id`:
   - Rejects conflicting route param vs `X-Mandal-Id` header with `409 MANDAL_CONTEXT_CONFLICT`.
   - Rejects conflicting `req.body.mandalId` / `mandal_id` with `409 MANDAL_ID_TAMPERING`.
   - Verifies active membership (`403 MEMBERSHIP_INACTIVE`) and active Mandal (`403 MANDAL_NOT_ACTIVE`).
   - For `SUPER_ADMIN` without Mandal membership, requires an active `support_access_sessions` row (`403 SUPPORT_ACCESS_REQUIRED`).
3. `requirePlatformRole(...roles)` / `requireMandalRole(...roles)` — Enforces role (`403`).
4. `requirePermission(permission)` — Enforces fine-grained permission from `@baps-sabha/shared` (`403`).

## 2. Frontend Route Protection (`apps/web/src/components/AuthGuard.tsx`)
- `/platform/*`: Requires `SUPER_ADMIN` platform role.
- `/mandal/*`: Requires active Mandal context with `NIRIKSHAK` role.
- `/karyakar/*`: Requires active Mandal context with `SAMPARK_KARYAKAR` or `NIRIKSHAK` role.
- Haribhakto have no login dashboard in V1.
