# Authentication Architecture

## 1. Overview
Authentication is powered by **Supabase Auth** with JWT verification enforced on the Express REST API (`apps/api`) and session management on the Next.js frontend (`apps/web`).

- **Frontend (`apps/web`)**: Uses `@supabase/supabase-js` with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` only. `SUPABASE_SERVICE_ROLE_KEY` is never exposed to browser code.
- **Backend (`apps/api`)**: Verifies every incoming `Authorization: Bearer <jwt>` token via `adminClient.auth.getUser(token)` in `SupabaseAuthRepository.verifyAccessToken()`, then maps `auth.uid()` to `public.users` (`is_active = true`).

## 2. Identity Mapping
| Layer | Identifier | Source of Truth |
| :--- | :--- | :--- |
| Supabase Auth | `auth.users.id` (`auth.uid()`) | Verified JWT via Supabase Auth API |
| Application User | `public.users.id` | Linked 1:1 to `auth.users(id)` |
| Platform Roles | `public.user_platform_roles` -> `platform_roles.code` | Resolved server-side on every request |
| Mandal Roles | `public.user_mandal_memberships` (`role`, `status`) | Resolved server-side per `mandal_id` |

## 3. Password Reset & Session Lifecycle
- **Login**: `/login` calls `supabase.auth.signInWithPassword()`, then hydrates `/api/v1/me`.
- **Forgot Password**: `/forgot-password` calls `supabase.auth.resetPasswordForEmail()` targeting `/reset-password`.
- **Reset Password**: `/reset-password` calls `supabase.auth.updateUser({ password })`.
- **Session Expiration**: `apiFetch` detects `401` responses and `AuthContext` redirects to `/login?reason=expired`.
- **Logout**: `POST /api/v1/auth/logout` writes an `AUTH_LOGOUT` audit log entry and clears the Supabase + local Mandal state.
