# Disaster Recovery, PITR & Backup Runbook — BAPS Sabha Management System

> **Safety Rule:** NEVER delete, overwrite, or restore over production data without explicit authorization. Always execute restore drills against an isolated staging/test Supabase project (`STAGING_DATABASE_URL`).

---

## 1. Recovery Objectives
- **RPO (Recovery Point Objective):** `<= 5 minutes` with Supabase **Point-in-Time Recovery (PITR)** enabled (or `<= 24 hours` on daily automated snapshots only).
- **RTO (Recovery Time Objective):** `<= 30 minutes` for restoring a database snapshot/PITR target and redeploying `@baps-sabha/api` and `@baps-sabha/web`.

---

## 2. Production Backup & PITR Checklist (Supabase Cloud)
Because backup schedules and PITR are managed in the Supabase Cloud dashboard (not in local code), verify the following in **Supabase Dashboard -> Project Settings -> Database -> Backups**:
1. **Supabase Pro Plan + PITR Add-on:** Enable Point-in-Time Recovery (WAL archiving) for `<= 5 min` RPO.
2. **Daily Automated Backups:** Verify daily snapshots are active and retention meets organizational policy (recommended >= 7–30 days).
3. **Encrypted Off-Site Exports (Secondary Safeguard):** Schedule encrypted `pg_dump` exports to off-site object storage (S3 / Cloudflare R2 with AES-256 / SSE-KMS) retained for 30+ days:
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl -f "baps_sabha_$(date +%Y%m%d_%H%M%S).dump"
   ```
4. **Immutable Audit & Attendance Preservation:** Never truncate or delete historical `attendance`, `attendance_audit_logs`, `sabha_events`, `sabha_visitors`, or `audit_logs` records during maintenance.

---

## 3. Safe Staging Restore Drill Procedure
1. **Provision Isolated Staging Project:** Create a separate staging/test Supabase project and set `STAGING_DATABASE_URL` (distinct from production `DATABASE_URL`).
2. **Restore Backup or PITR Snapshot to Staging:**
   - Via Supabase Dashboard: restore a PITR timestamp or daily backup to the staging project.
   - Or via `pg_restore` from an encrypted `.dump` file:
     ```bash
     pg_restore --dbname="$STAGING_DATABASE_URL" --clean --if-exists baps_sabha_YYYYMMDD_HHMMSS.dump
     ```
3. **Verify Schema, RLS, Record Counts & Integrity:**
   Run the read-only DR verification script (it automatically aborts if `STAGING_DATABASE_URL` matches `DATABASE_URL`):
   ```bash
   node scripts/dr-verify.mjs
   ```
   Or execute [verify_dr_integrity.sql](file:///d:/Sabha%20Management%20Systm/supabase/tests/verify_dr_integrity.sql) via `psql "$STAGING_DATABASE_URL" -f supabase/tests/verify_dr_integrity.sql`.
4. **Verify Application Smoke Checks Against Staging:**
   - Point staging API to the restored staging database.
   - Verify `GET /api/v1/health` and `GET /api/v1/ready` return `200 OK` (`supabaseConfigured: true`).
   - Run `npm test` and verify multi-Mandal isolation checks.

---

## 4. Production Rollback Procedure
1. **Application Rollback (No DB Destructive Changes):**
   - Re-promote the previous verified Vercel (`@baps-sabha/web`) and API (`@baps-sabha/api`) deployment artifacts.
   - Database migrations `0001`–`0009` are additive and backward-compatible; do not run destructive `DROP` statements during rollback.
2. **Database Recovery (Only After Explicit Approval):**
   - Enable platform maintenance mode via `/platform/settings` to halt writes.
   - Restore from the verified pre-incident PITR timestamp or snapshot in Supabase Cloud.
   - Run `verify_dr_integrity.sql` and `/api/v1/ready` before disabling maintenance mode.
