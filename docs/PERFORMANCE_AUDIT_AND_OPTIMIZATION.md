# Performance Audit & Optimization Report

## 1. Root Causes Identified
1. **Auth & Mandal Middleware Overhead (`auth.ts`, `authService.ts`)**: Every API request executed 4 sequential remote calls (`auth.getUser(token)` → `users` → `user_platform_roles` → `user_mandal_memberships`), adding ~600–900ms per request.
2. **Redundant `loadMandalCore` / `loadTeamContext` Calls**:
   - `SupabaseMandalRepository.getDashboard()` called `loadMandalCore()` twice (10 full-table queries).
   - `SupabaseMandalRepository.listMembers()` fetched 5 full tables into Node memory before slicing 15 rows.
   - `SupabaseKaryakarRepository.getDashboard()` called `loadTeamContext()` up to 6 times (~24 queries).
3. **Auth Startup Double-Fetch (`AuthContext.tsx`)**: `/api/v1/me` was followed by a sequential `POST /api/v1/me/select-mandal` on single-Mandal startup.
4. **Missing Frontend Caching & Skeletons**: Navigating between pages re-fetched every endpoint with plain `"Loading..."` text.
5. **Missing Composite Indexes**: Paginated member sorting, Karyakar team filtering, attendance member-event lookups, and Mandal status sorting lacked targeted composite indexes.

## 2. Optimizations Implemented
- **Database (`supabase/migrations/0007_performance_indexes.sql`)**: Added `idx_members_mandal_status_name`, `idx_members_mandal_karyakar_status`, `idx_attendance_mandal_member_event`, `idx_sabha_visitors_mandal_event`, and `idx_mandals_status_created`. Applied to staging DB.
- **Auth & Middleware Caching (`apps/api/src/lib/ttlCache.ts`, `authService.ts`, `auth.ts`)**:
  - SHA-256 token verification cache bounded by JWT `exp` (`<= 20s` TTL), invalidated on `/auth/logout`.
  - `15s` TTL cache for user profile, platform roles, and Mandal memberships, invalidated on user/role/membership mutations.
  - Parallelized `getApplicationUser` + `getPlatformRoles` via `Promise.all`.
  - Included `defaultMandal` & `defaultMandalPermissions` in `GET /api/v1/me` to eliminate the extra startup round-trip.
- **Backend Query Reduction (`mandalService.ts`, `karyakarService.ts`, `platformService.ts`)**:
  - `MandalRepository.getDashboard()` now calls `loadMandalCore` once (`11` → `6` queries).
  - `MandalRepository.listMembers()` now queries PostgreSQL directly with `.range(from, to)` and `.ilike` filters (`5` full tables → `2` scoped queries).
  - `KaryakarRepository.getDashboard()` now calls `loadTeamContext` once (`~24` → `3` parallel queries).
  - `recalculateAndApplyAutoDeactivation()` batches changed member updates in `Promise.all`.
- **Frontend SWR Cache, Deduplication & Skeletons (`apps/web/src/lib/queryCache.ts`, `Skeleton.tsx`)**:
  - Tenant-isolated (`${userId}:${mandalId}:...`) SWR cache + in-flight request deduplication, cleared on logout and Mandal switch.
  - Added `KpiGridSkeleton` and `TableSkeleton` on `/platform`, `/mandal`, and `/karyakar` dashboards.

## 3. Before & After Measurements (Live Staging Supabase)

| Operation | Before | After (Cold) | After (Warm Cache) |
| :--- | :--- | :--- | :--- |
| `MandalRepository.listMembers(page=1, 15)` | `764 ms` | `346 ms` | DB-level `.range(from, to)` |
| `MandalRepository.listSabhaEvents` | `loadMandalCore` (5 tables) | `347 ms` | **`0.02 ms`** |
| `MandalRepository.getDashboard` | `1196 ms` | `366 ms` | **`0.02 ms`** |
| `PlatformRepository.getOverview` | `622 ms` | `760 ms` | **`0.01 ms`** |
| `KaryakarRepository.getDashboard` | ~24 queries (6× context) | 3 parallel queries | **`< 0.05 ms`** |
| Auth + Membership Middleware | 4 sequential remote calls | `350 ms` | **`0.02 ms`** |
| Frontend Tab Re-navigation & Search | Re-fetch per visit / keystroke | Debounced (`250ms`) | **0 ms** instant SWR render |

## 4. Remaining Bottleneck
- Single-request cold latency (~300–400ms per round-trip) is dominated by geographic network RTT between local dev in India and the remote Supabase region (`iqmufmvlsokxdprknyfb.supabase.co`). Deploying `apps/api` in the same cloud region as Supabase in production will reduce cold DB round-trips to ~5–15ms.
