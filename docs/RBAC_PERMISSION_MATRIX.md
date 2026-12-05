# RBAC Permission Matrix

## 1. Roles Overview

| Role | Scope | Login Account | Description |
| :--- | :--- | :--- | :--- |
| **Platform Super Admin** | Global (Platform) | Yes | Manages Mandals, Nirikshak assignments, platform settings, global audit logs, and temporary audited support access. |
| **Mandal Nirikshak** | Single Mandal (multi-Mandal possible via separate memberships) | Yes | Full administrative control within their assigned Mandal: Karyakars, Haribhakto, Sabhas, attendance, visitors, rankings, settings, reactivation. |
| **Sampark Karyakar** | Assigned Team within Single Mandal | Yes | Manages assigned Haribhakto, marks attendance for assigned members, views team percentage, team leaderboard, and absence warnings. |
| **Haribhakto** | Single Mandal | No (V1) | Member record only in Version 1. |

---

## 2. Permission Matrix

Legend: **Allow** = Permitted within scope | **Own Team** = Only where `member.assigned_karyakar_id = currentUserId` | **Audited** = Requires explicit support session + audit log | **Deny** = Forbidden (403)

| Resource / Action | Platform Super Admin | Mandal Nirikshak | Sampark Karyakar | Haribhakto |
| :--- | :--- | :--- | :--- | :--- |
| **Mandals: Create / Activate / Suspend / Archive** | Allow | Deny | Deny | Deny |
| **Mandals: Assign Nirikshak** | Allow | Deny | Deny | Deny |
| **Platform Settings & Global Stats** | Allow | Deny | Deny | Deny |
| **Platform Audit Logs** | Allow | Deny | Deny | Deny |
| **Mandal Support Access (Temporary)** | Audited | Deny | Deny | Deny |
| **Mandal Sabha Settings (weekday, time)** | Audited | Allow (Own Mandal) | Deny | Deny |
| **Karyakars: Create / Deactivate / Manage** | Audited | Allow (Own Mandal) | Deny | Deny |
| **Haribhakto: Create** | Audited | Allow (Own Mandal) | Allow (Auto-assigned to self) | Deny |
| **Haribhakto: View / Edit** | Audited | Allow (Own Mandal) | Own Team Only | Deny |
| **Haribhakto: Transfer between Karyakars** | Audited | Allow (Own Mandal) | Deny | Deny |
| **Haribhakto: Reactivate Deactivated** | Audited | Allow (Own Mandal) | Deny | Deny |
| **Sabha Events: Create / Open / Complete / Cancel** | Audited | Allow (Own Mandal) | Deny (Read-only) | Deny |
| **Attendance: Mark / Update (OPEN Sabha)** | Audited | Allow (Own Mandal) | Own Team Only | Deny |
| **Attendance: Modify (COMPLETED Sabha)** | Audited | Allow (Audited) | Deny | Deny |
| **Visitors: Record Count for Sabha** | Audited | Allow (Own Mandal) | Deny | Deny |
| **Rankings: Mandal-wide Leaderboard** | Audited | Allow (Own Mandal) | Deny | Deny |
| **Rankings: Team Leaderboard & %** | Audited | Allow (Own Mandal) | Own Team Only | Deny |
| **Absence Warnings** | Audited | Allow (Own Mandal) | Own Team Only | Deny |

---

## 3. Cross-Mandal & Security Invariants

1. **No Cross-Mandal Leakage**: A user with `NIRIKSHAK` in Mandal A and no membership in Mandal B receives `403 Forbidden` on any `/api/v1/mandals/:mandalB/...` request.
2. **No Cross-Team Leakage**: A `SAMPARK_KARYAKAR` attempting to read, edit, or mark attendance for a member whose `assigned_karyakar_id` is another Karyakar receives `403 Forbidden`.
3. **No Self-Privilege Escalation**: Users cannot modify their own `user_platform_roles` or `user_mandal_memberships` role via profile endpoints.
4. **No Client-Supplied Tenant Override**: Request payloads cannot override `mandal_id`; `mandal_id` is always bound from the validated route context.
5. **Suspended/Archived Mandal Lockout**: When a Mandal is `SUSPENDED` or `ARCHIVED`, Mandal-level logins/operations are blocked with `403` for Nirikshaks and Karyakars (read-only/support access remains audited for Super Admin).
