# Multi-Mandal Architecture — BAPS Sabha Management System

## 1. Technology Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend** | Next.js (App Router), React, TypeScript, Tailwind CSS | Strong typing, server/client separation, responsive mobile-first UI for Karyakars & Nirikshaks. |
| **Backend** | Node.js, Express, TypeScript, Zod | Explicit REST API layer for business rules (attendance finalization, 4-absence auto-deactivation, rankings, audit logging). |
| **Database** | Supabase PostgreSQL (UUID PKs, Composite FKs, RLS) | Relational integrity, row-level tenant isolation, and built-in auth integration. |
| **Authentication** | Supabase Auth (JWT) | Global user identity without duplicating accounts across Mandals. |
| **Validation** | Zod (`@baps-sabha/shared`) | Single source of truth for request/response schemas shared between Web and API. |
| **Testing** | Vitest / Node test runner + Supertest | Fast unit and integration testing for RBAC, business rules, and API endpoints. |

---

## 2. Project Folder Structure

```text
.
├── package.json                     # npm workspaces root
├── .env.example                     # Environment variable template (no secrets)
├── docs/
│   ├── MULTI_MANDAL_ARCHITECTURE.md
│   ├── RBAC_PERMISSION_MATRIX.md
│   ├── DATABASE_SCHEMA.md
│   └── IMPLEMENTATION_ROADMAP.md
├── packages/
│   └── shared/                      # Shared TypeScript types, enums, Zod schemas
├── apps/
│   ├── api/                         # Express REST API + RBAC + business services
│   │   ├── src/
│   │   │   ├── config/              # Zod-validated env, Supabase clients
│   │   │   ├── middleware/          # Auth JWT, Mandal context, RBAC, error handler
│   │   │   ├── modules/             # Domain modules (mandals, members, sabhas, attendance, reports)
│   │   │   └── app.ts / server.ts
│   │   └── tests/
│   └── web/                         # Next.js App Router frontend
│       └── src/
│           ├── app/                 # Routes (auth, mandal-select, super-admin, nirikshak, karyakar)
│           ├── components/          # Reusable UI components
│           └── lib/                 # API client, Supabase browser client, auth context
└── supabase/
    └── migrations/                  # Versioned SQL schema & RLS policies
```

---

## 3. Organization Hierarchy

```mermaid
flowchart TD
    SA["Platform Super Admin"] --> MA["Mandal A"]
    SA --> MB["Mandal B"]
    MA --> NA["Nirikshak A"]
    NA --> KA1["Sampark Karyakar A1"]
    NA --> KA2["Sampark Karyakar A2"]
    KA1 --> HA1["Haribhakto (Mandal A)"]
    KA2 --> HA2["Haribhakto (Mandal A)"]
    MB --> NB["Nirikshak B"]
    NB --> KB1["Sampark Karyakar B1"]
    KB1 --> HB1["Haribhakto (Mandal B)"]
```

---

## 4. Tenant Isolation Strategy

1. **Global Identity, Scoped Membership**:
   - A user signs in once via Supabase Auth (`auth.users` -> `public.users`).
   - Permissions are never stored globally for Mandal operations; they live in `user_mandal_memberships` keyed by `(user_id, mandal_id)`.
2. **Explicit Mandal Context**:
   - Every Mandal-scoped API endpoint lives under `/api/v1/mandals/:mandalId/...` (or requires `X-Mandal-Id` validated against the route).
   - The backend **never** trusts a `mandal_id` from the request body alone; it derives and verifies `mandalId` from the authenticated user's active membership.
3. **Database-Level Referential Isolation**:
   - Every operational table carries `mandal_id UUID NOT NULL`.
   - Composite unique keys `(mandal_id, id)` on `members`, `sabha_events`, and `user_mandal_memberships` prevent cross-Mandal foreign key references at the database engine level.
4. **Defense-in-Depth with RLS**:
   - PostgreSQL Row Level Security (RLS) policies enforce `mandal_id` and `assigned_karyakar_id` isolation even if queried directly via Supabase client.
   - `SUPABASE_SERVICE_ROLE_KEY` is strictly confined to the backend API and never exposed to `apps/web`.

---

## 5. Authentication & Mandal Selection Flow

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant W as Next.js Web
    participant S as Supabase Auth
    participant A as Express API
    participant DB as PostgreSQL

    U->>W: Sign in (Email/Password)
    W->>S: authenticate()
    S-->>W: Access JWT + Refresh Token
    W->>A: GET /api/v1/me (Bearer JWT)
    A->>DB: Fetch user + platform_roles + active mandal_memberships
    DB-->>A: Profile & memberships
    A-->>W: User context (roles + available Mandals)
    alt Multiple Mandals or Platform Admin
        W->>U: Show Mandal / Console Switcher
    else Single Active Mandal
        W->>U: Redirect to Mandal Dashboard
    end
```

---

## 6. Authorization Flow

Every protected API request passes through an ordered middleware pipeline:
1. **`requireAuth`**: Verifies Supabase JWT and loads `req.auth.userId`.
2. **`requireMandalAccess`**: Reads `:mandalId`, checks `mandals.status = 'ACTIVE'` (unless Platform Super Admin in audited support mode), and loads `req.mandalMembership` (`NIRIKSHAK` or `SAMPARK_KARYAKAR`).
3. **`requireRole(...)`**: Enforces endpoint-level role requirements.
4. **Resource Ownership Check**: For `SAMPARK_KARYAKAR`, queries and mutations on `members` and `attendance` are strictly filtered/checked with `assigned_karyakar_id = req.auth.userId`.
5. **Audit Logging**: Sensitive mutations (attendance edits after completion, member transfers, status changes, support access) write immutable rows to `audit_logs`.
