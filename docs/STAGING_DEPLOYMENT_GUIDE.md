# Staging Deployment Guide

## 1. Recommended Topology
- **Frontend (`apps/web`)**: Vercel (Root Directory: `apps/web`, Build Command: `npm run build --workspace=@baps-sabha/shared && npm run build --workspace=@baps-sabha/web`).
- **Backend (`apps/api`)**: Dedicated Node.js host (Render / Railway / Fly.io) with `trust proxy` enabled, Build: `npm run build --workspace=@baps-sabha/shared && npm run build --workspace=@baps-sabha/api`, Start: `node apps/api/dist/server.js`.
- **Database & Auth**: Supabase Staging Project (migrations `0001`–`0006` applied).

## 2. Health & Readiness Endpoints
- `GET /api/v1/health` — Process liveness (`200 OK`).
- `GET /api/v1/ready` — Reports `supabaseConfigured` and `redisConfigured` booleans without exposing secrets.

## 3. Upstash Redis (Optional Distributed Cache & Rate Limiting)
- Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on `apps/api` to share rate-limit counters (`rl:*`) and versioned tenant cache entries (`baps:v1:<mandalId>:...`) across multiple API instances.
- If Upstash env variables are unset or Redis is temporarily unreachable, `apps/api` automatically falls back to local in-memory `TtlCache` and per-instance rate limiting without failing requests.
- Never store `UPSTASH_REDIS_REST_TOKEN` in `apps/web` or `NEXT_PUBLIC_*` variables.

## 4. Environment Separation
- Never share `SUPABASE_SERVICE_ROLE_KEY` with Vercel frontend variables.
- Set `CORS_ORIGIN` on `apps/api` to the exact staging frontend origin (`https://staging.example.org`).
- Configure Supabase Auth Site URL and `/reset-password` redirect URLs for staging.
