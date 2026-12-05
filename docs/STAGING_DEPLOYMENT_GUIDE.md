# Staging Deployment Guide

## 1. Recommended Topology
- **Frontend (`apps/web`)**: Vercel (Root Directory: `apps/web`, Build Command: `npm run build --workspace=@baps-sabha/shared && npm run build --workspace=@baps-sabha/web`).
- **Backend (`apps/api`)**: Dedicated Node.js host (Render / Railway / Fly.io) with `trust proxy` enabled, Build: `npm run build --workspace=@baps-sabha/shared && npm run build --workspace=@baps-sabha/api`, Start: `node apps/api/dist/server.js`.
- **Database & Auth**: Supabase Staging Project (migrations `0001`–`0006` applied).

## 2. Health & Readiness Endpoints
- `GET /api/v1/health` — Process liveness (`200 OK`).
- `GET /api/v1/ready` — Reports `supabaseConfigured` boolean without exposing secrets.

## 3. Environment Separation
- Never share `SUPABASE_SERVICE_ROLE_KEY` with Vercel frontend variables.
- Set `CORS_ORIGIN` on `apps/api` to the exact staging frontend origin (`https://staging.example.org`).
- Configure Supabase Auth Site URL and `/reset-password` redirect URLs for staging.
