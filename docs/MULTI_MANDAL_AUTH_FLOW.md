# Multi-Mandal Authentication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant W as Next.js (/login)
    participant S as Supabase Auth
    participant A as Express API (/api/v1/me)
    participant DB as PostgreSQL

    U->>W: Enter email & password
    W->>S: signInWithPassword()
    S-->>W: Access JWT + Session
    W->>A: GET /api/v1/me (Bearer JWT)
    A->>S: auth.getUser(JWT)
    A->>DB: Load public.users + platform_roles + user_mandal_memberships
    A-->>W: MeResponse (recommendedRoute, defaultMandalId)
    alt 0 active Mandals & SUPER_ADMIN
        W->>U: Redirect to /platform
    else 1 active Mandal & not SUPER_ADMIN
        W->>A: POST /api/v1/me/select-mandal
        W->>U: Redirect to /mandal or /karyakar
    else Multiple active Mandals (or SUPER_ADMIN + Mandal)
        W->>U: Redirect to /select-mandal
    else No permitted access
        W->>U: Redirect to /access-denied
    end
```

## API Endpoints
- `GET /api/v1/me` — Returns verified user profile, `platformRoles`, `mandalMemberships`, `recommendedRoute`, and `defaultMandalId`.
- `GET /api/v1/me/mandals` — Returns user's Mandal memberships.
- `POST /api/v1/me/select-mandal` — Validates `mandalId`, checks `membershipStatus = 'ACTIVE'` and `mandalStatus = 'ACTIVE'`, and returns database-derived role and permissions.
- `POST /api/v1/auth/logout` — Records `AUTH_LOGOUT` in `audit_logs`.
