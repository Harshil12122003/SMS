# Platform Super Admin Architecture

## 1. Layout & Navigation (`/platform/*`)
Protected by `<AuthGuard requiredPlatformRole="SUPER_ADMIN">` and wrapped in `PlatformLayout` with responsive sidebar navigation:
1. `/platform` — Overview KPIs, recent Mandals, recent platform activities, empty-state CTA.
2. `/platform/mandals` — Searchable/filterable/paginated Mandal directory, 4-step Create Mandal workflow (Mandal Info, Nirikshak Assignment/Invite, Sabha Settings in `Asia/Kolkata`, Confirmation), Activate/Suspend/Archive with confirmation reason.
3. `/platform/mandals/[mandalId]` — Detailed Mandal profile, edit details, assigned Nirikshak, operational metadata.
4. `/platform/nirikshaks` — Nirikshak directory, search, assign/replace primary Nirikshak per Mandal, membership activation/deactivation.
5. `/platform/users` — Global user directory, search, platform roles, Mandal memberships, account activation/deactivation.
6. `/platform/support-access` — Time-bound, Mandal-specific audited support access requests and revocation.
7. `/platform/activity-logs` — Read-only append-only audit log viewer.
8. `/platform/settings` — Platform-wide settings (`platform_name`, `support_session_max_minutes`, `maintenance_mode`).

## 2. Onboarding & Global Identity Reuse
`SupabasePlatformRepository.createMandalWithNirikshak()` checks `public.mandals.slug` uniqueness, resolves an existing `public.users` row by normalized email (or invites via `admin.auth.admin.inviteUserByEmail()` without temporary passwords), initializes `mandal_settings` (`Asia/Kolkata`, 4 consecutive absences), assigns `NIRIKSHAK` membership, and logs `MANDAL_CREATED`.
