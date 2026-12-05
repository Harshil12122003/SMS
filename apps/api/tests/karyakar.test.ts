import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type {
  AttendanceStatus,
  AuthenticatedUser,
  KaryakarAbsenceWarningItem,
  KaryakarDashboardData,
  KaryakarHistoryItem,
  KaryakarMarkAttendanceInput,
  KaryakarMemberProfileData,
  KaryakarPerformanceData,
  KaryakarSabhaAttendanceData,
  MandalMemberItem,
  MandalMembershipSummary,
  MandalSabhaEventItem,
  PlatformRole,
} from '@baps-sabha/shared';
import { createApp } from '../src/app.js';
import { AppError } from '../src/middleware/errorHandler.js';
import type { AuthRepository, VerifiedTokenIdentity } from '../src/services/authService.js';
import type { KaryakarRepository } from '../src/services/karyakarService.js';
import { computeMemberMetrics, computeTeamMetrics } from '../src/services/attendanceEngine.js';

const MANDAL_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const MANDAL_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const KARYAKAR_A1 = '11111111-1111-1111-1111-111111111111';
const KARYAKAR_A2 = '22222222-2222-2222-2222-222222222222';
const NIRIKSHAK_A = '33333333-3333-3333-3333-333333333333';
const INACTIVE_KARYAKAR = '44444444-4444-4444-4444-444444444444';

const MEMBER_A1 = '77777777-0000-0000-0000-000000000001';
const MEMBER_A2 = '77777777-0000-0000-0000-000000000002';
const MEMBER_UNASSIGNED = '77777777-0000-0000-0000-000000000003';
const MEMBER_TRANSFERRED_IN = '77777777-0000-0000-0000-000000000004';

const EVENT_OPEN = 'eeee0001-0000-0000-0000-000000000001';
const EVENT_COMPLETED = 'eeee0002-0000-0000-0000-000000000002';
const EVENT_CANCELLED = 'eeee0003-0000-0000-0000-000000000003';
const EVENT_MANDAL_B = 'eeee0004-0000-0000-0000-000000000004';

class InMemoryKaryakarStore implements AuthRepository, KaryakarRepository {
  users = new Map<string, AuthenticatedUser>([
    [KARYAKAR_A1, { id: KARYAKAR_A1, email: 'k1@example.org', fullName: 'Karyakar A1', phone: null, isActive: true }],
    [KARYAKAR_A2, { id: KARYAKAR_A2, email: 'k2@example.org', fullName: 'Karyakar A2', phone: null, isActive: true }],
    [NIRIKSHAK_A, { id: NIRIKSHAK_A, email: 'n@example.org', fullName: 'Nirikshak A', phone: null, isActive: true }],
    [INACTIVE_KARYAKAR, { id: INACTIVE_KARYAKAR, email: 'in@example.org', fullName: 'Inactive K', phone: null, isActive: true }],
  ]);

  memberships: { userId: string; summary: MandalMembershipSummary }[] = [
    {
      userId: KARYAKAR_A1,
      summary: {
        membershipId: randomUUID(),
        mandalId: MANDAL_A,
        mandalName: 'Mandal A',
        mandalSlug: 'mandal-a',
        city: 'Ahmedabad',
        state: 'Gujarat',
        mandalStatus: 'ACTIVE',
        role: 'SAMPARK_KARYAKAR',
        membershipStatus: 'ACTIVE',
      },
    },
    {
      userId: KARYAKAR_A2,
      summary: {
        membershipId: randomUUID(),
        mandalId: MANDAL_A,
        mandalName: 'Mandal A',
        mandalSlug: 'mandal-a',
        city: 'Ahmedabad',
        state: 'Gujarat',
        mandalStatus: 'ACTIVE',
        role: 'SAMPARK_KARYAKAR',
        membershipStatus: 'ACTIVE',
      },
    },
    {
      userId: NIRIKSHAK_A,
      summary: {
        membershipId: randomUUID(),
        mandalId: MANDAL_A,
        mandalName: 'Mandal A',
        mandalSlug: 'mandal-a',
        city: 'Ahmedabad',
        state: 'Gujarat',
        mandalStatus: 'ACTIVE',
        role: 'NIRIKSHAK',
        membershipStatus: 'ACTIVE',
      },
    },
    {
      userId: INACTIVE_KARYAKAR,
      summary: {
        membershipId: randomUUID(),
        mandalId: MANDAL_A,
        mandalName: 'Mandal A',
        mandalSlug: 'mandal-a',
        city: 'Ahmedabad',
        state: 'Gujarat',
        mandalStatus: 'ACTIVE',
        role: 'SAMPARK_KARYAKAR',
        membershipStatus: 'INACTIVE',
      },
    },
  ];

  members: MandalMemberItem[] = [
    {
      id: MEMBER_A1,
      mandalId: MANDAL_A,
      fullName: 'Haribhakto A1',
      phone: '9999900001',
      email: null,
      address: null,
      joiningDate: '2026-10-01',
      assignedKaryakarId: KARYAKAR_A1,
      assignedKaryakarName: 'Karyakar A1',
      assignedKaryakarActive: true,
      status: 'ACTIVE',
      deactivatedAt: null,
      deactivationReason: null,
      consecutiveAbsences: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      id: MEMBER_A2,
      mandalId: MANDAL_A,
      fullName: 'Haribhakto A2 (Other Team)',
      phone: '9999900002',
      email: null,
      address: null,
      joiningDate: '2026-10-01',
      assignedKaryakarId: KARYAKAR_A2,
      assignedKaryakarName: 'Karyakar A2',
      assignedKaryakarActive: true,
      status: 'ACTIVE',
      deactivatedAt: null,
      deactivationReason: null,
      consecutiveAbsences: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      id: MEMBER_UNASSIGNED,
      mandalId: MANDAL_A,
      fullName: 'Unassigned Member',
      phone: null,
      email: null,
      address: null,
      joiningDate: '2026-10-01',
      assignedKaryakarId: null,
      assignedKaryakarName: null,
      assignedKaryakarActive: false,
      status: 'ACTIVE',
      deactivatedAt: null,
      deactivationReason: null,
      consecutiveAbsences: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      id: MEMBER_TRANSFERRED_IN,
      mandalId: MANDAL_A,
      fullName: 'Transferred Member',
      phone: null,
      email: null,
      address: null,
      joiningDate: '2026-10-01',
      assignedKaryakarId: KARYAKAR_A1,
      assignedKaryakarName: 'Karyakar A1',
      assignedKaryakarActive: true,
      status: 'ACTIVE',
      deactivatedAt: null,
      deactivationReason: null,
      consecutiveAbsences: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
  ];

  // Transferred member was assigned to KARYAKAR_A1 only from 2026-11-20
  assignmentStartDates = new Map<string, string>([
    [`${MEMBER_TRANSFERRED_IN}:${KARYAKAR_A1}`, '2026-11-20'],
  ]);

  events: MandalSabhaEventItem[] = [
    {
      id: EVENT_OPEN,
      mandalId: MANDAL_A,
      title: 'Open Sabha',
      sabhaDate: '2026-12-06',
      startTime: '17:00',
      timezone: 'Asia/Kolkata',
      status: 'OPEN',
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      visitorCount: 0,
      finalizedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
    },
    {
      id: EVENT_COMPLETED,
      mandalId: MANDAL_A,
      title: 'Completed Sabha (Prior Team)',
      sabhaDate: '2026-11-15',
      startTime: '17:00',
      timezone: 'Asia/Kolkata',
      status: 'COMPLETED',
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      visitorCount: 0,
      finalizedAt: '2026-11-15T20:00:00Z',
      createdAt: '2026-11-10T00:00:00Z',
    },
    {
      id: EVENT_CANCELLED,
      mandalId: MANDAL_A,
      title: 'Cancelled Sabha',
      sabhaDate: '2026-11-22',
      startTime: '17:00',
      timezone: 'Asia/Kolkata',
      status: 'CANCELLED',
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      visitorCount: 0,
      finalizedAt: null,
      createdAt: '2026-11-18T00:00:00Z',
    },
    {
      id: EVENT_MANDAL_B,
      mandalId: MANDAL_B,
      title: 'Mandal B Sabha',
      sabhaDate: '2026-12-06',
      startTime: '17:00',
      timezone: 'Asia/Kolkata',
      status: 'OPEN',
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      visitorCount: 0,
      finalizedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];

  attendance: {
    id: string;
    mandalId: string;
    sabhaEventId: string;
    memberId: string;
    status: AttendanceStatus;
    markedBy: string | null;
    updatedAt: string;
  }[] = [
    // Prior team record for MEMBER_TRANSFERRED_IN before 2026-11-20 (marked by KARYAKAR_A2)
    {
      id: randomUUID(),
      mandalId: MANDAL_A,
      sabhaEventId: EVENT_COMPLETED,
      memberId: MEMBER_TRANSFERRED_IN,
      status: 'ABSENT',
      markedBy: KARYAKAR_A2,
      updatedAt: '2026-11-15T19:00:00Z',
    },
    {
      id: randomUUID(),
      mandalId: MANDAL_A,
      sabhaEventId: EVENT_COMPLETED,
      memberId: MEMBER_A1,
      status: 'PRESENT',
      markedBy: KARYAKAR_A1,
      updatedAt: '2026-11-15T19:00:00Z',
    },
    {
      id: randomUUID(),
      mandalId: MANDAL_A,
      sabhaEventId: EVENT_OPEN,
      memberId: MEMBER_A1,
      status: 'PENDING',
      markedBy: null,
      updatedAt: '2026-12-01T10:00:00Z',
    },
  ];

  async verifyAccessToken(token: string): Promise<VerifiedTokenIdentity> {
    if (token === 'k1') return { authUid: KARYAKAR_A1, email: 'k1@example.org' };
    if (token === 'k2') return { authUid: KARYAKAR_A2, email: 'k2@example.org' };
    if (token === 'nirikshak') return { authUid: NIRIKSHAK_A, email: 'n@example.org' };
    if (token === 'inactive') return { authUid: INACTIVE_KARYAKAR, email: 'in@example.org' };
    throw new AppError(401, 'INVALID_OR_EXPIRED_TOKEN', 'Invalid token');
  }

  async getApplicationUser(authUid: string): Promise<AuthenticatedUser | null> {
    return this.users.get(authUid) ?? null;
  }

  async getPlatformRoles(): Promise<PlatformRole[]> {
    return [];
  }

  async getMandalMemberships(userId: string): Promise<MandalMembershipSummary[]> {
    return this.memberships.filter((m) => m.userId === userId).map((m) => m.summary);
  }

  async hasActiveSupportAccess(): Promise<boolean> {
    return false;
  }

  async writeAuditLog(): Promise<void> {
    return;
  }

  async getDashboard(mandalId: string, karyakarUserId: string): Promise<KaryakarDashboardData> {
    const members = await this.listAssignedMembers(mandalId, karyakarUserId);
    const history = await this.getHistory(mandalId, karyakarUserId);
    return {
      stats: {
        assignedActiveMembers: members.filter((m) => m.status === 'ACTIVE').length,
        latestSabhaDate: EVENT_COMPLETED,
        latestTeamAttendancePercentage: 100,
        membersWithAbsenceWarnings: 0,
        pendingAttendanceCount: 1,
      },
      monthlyTrend: [],
      recentSabhas: history,
      upcomingSabha: this.events.find((e) => e.mandalId === mandalId && e.status === 'OPEN') ?? null,
    };
  }

  async listAssignedMembers(mandalId: string, karyakarUserId: string): Promise<MandalMemberItem[]> {
    return this.members.filter(
      (m) => m.mandalId === mandalId && m.assignedKaryakarId === karyakarUserId
    );
  }

  async getAssignedMemberProfile(
    mandalId: string,
    karyakarUserId: string,
    memberId: string
  ): Promise<KaryakarMemberProfileData | null> {
    const member = this.members.find(
      (m) => m.mandalId === mandalId && m.assignedKaryakarId === karyakarUserId && m.id === memberId
    );
    if (!member) return null;

    const assignedSince =
      this.assignmentStartDates.get(`${memberId}:${karyakarUserId}`) ?? member.joiningDate;
    const mandalEvents = this.events.filter((e) => e.mandalId === mandalId);
    const attMap = new Map<string, AttendanceStatus>();
    const history = this.attendance
      .filter((a) => a.memberId === memberId)
      .filter((a) => {
        const ev = mandalEvents.find((e) => e.id === a.sabhaEventId);
        return ev && (ev.sabhaDate >= assignedSince || a.markedBy === karyakarUserId);
      })
      .map((a) => {
        attMap.set(a.sabhaEventId, a.status);
        const ev = mandalEvents.find((e) => e.id === a.sabhaEventId)!;
        return {
          attendanceId: a.id,
          sabhaEventId: a.sabhaEventId,
          sabhaTitle: ev.title,
          sabhaDate: ev.sabhaDate,
          sabhaStatus: ev.status,
          status: a.status,
          markedAt: a.updatedAt,
        };
      });

    const metrics = computeMemberMetrics(assignedSince, member.status, mandalEvents, attMap);
    return {
      member,
      attendancePercentage: metrics.attendancePercentage,
      eligibleCompletedCount: metrics.eligibleCompletedCount,
      presentCount: metrics.presentCount,
      attendanceHistory: history,
    };
  }

  async createAssignedMember(
    mandalId: string,
    karyakarUserId: string,
    input: { fullName: string; joiningDate: string }
  ): Promise<MandalMemberItem> {
    const m: MandalMemberItem = {
      id: randomUUID(),
      mandalId,
      fullName: input.fullName,
      phone: null,
      email: null,
      address: null,
      joiningDate: input.joiningDate,
      assignedKaryakarId: karyakarUserId,
      assignedKaryakarName: 'Karyakar',
      assignedKaryakarActive: true,
      status: 'ACTIVE',
      deactivatedAt: null,
      deactivationReason: null,
      consecutiveAbsences: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.members.push(m);
    return m;
  }

  async updateAssignedMember(
    mandalId: string,
    karyakarUserId: string,
    memberId: string,
    input: { fullName?: string }
  ): Promise<MandalMemberItem> {
    const m = this.members.find(
      (x) => x.mandalId === mandalId && x.assignedKaryakarId === karyakarUserId && x.id === memberId
    );
    if (!m) throw new AppError(403, 'TEAM_ACCESS_DENIED', 'Not in your team');
    if (input.fullName) m.fullName = input.fullName;
    return m;
  }

  async listSabhaEvents(mandalId: string): Promise<MandalSabhaEventItem[]> {
    return this.events.filter((e) => e.mandalId === mandalId);
  }

  async getSabhaAttendance(
    mandalId: string,
    karyakarUserId: string,
    sabhaEventId: string
  ): Promise<KaryakarSabhaAttendanceData> {
    const sabha = this.events.find((e) => e.mandalId === mandalId && e.id === sabhaEventId);
    if (!sabha) throw new AppError(404, 'SABHA_NOT_FOUND', 'Not found');
    const team = await this.listAssignedMembers(mandalId, karyakarUserId);
    const rows = team
      .filter((m) => m.status === 'ACTIVE' && m.joiningDate <= sabha.sabhaDate)
      .map((m) => {
        const att = this.attendance.find(
          (a) => a.sabhaEventId === sabhaEventId && a.memberId === m.id
        );
        return {
          memberId: m.id,
          memberName: m.fullName,
          phone: m.phone,
          joiningDate: m.joiningDate,
          status: att?.status ?? ('PENDING' as AttendanceStatus),
          updatedAt: att?.updatedAt ?? null,
        };
      });
    return {
      sabha,
      isEditable: sabha.status === 'OPEN',
      rows,
      summary: {
        totalEligible: rows.length,
        present: rows.filter((r) => r.status === 'PRESENT').length,
        absent: rows.filter((r) => r.status === 'ABSENT').length,
        pending: rows.filter((r) => r.status === 'PENDING').length,
      },
    };
  }

  async markSabhaAttendance(
    mandalId: string,
    karyakarUserId: string,
    sabhaEventId: string,
    records: KaryakarMarkAttendanceInput['records']
  ): Promise<KaryakarSabhaAttendanceData> {
    const sabha = this.events.find((e) => e.mandalId === mandalId && e.id === sabhaEventId);
    if (!sabha) throw new AppError(404, 'SABHA_NOT_FOUND', 'Not found');
    if (sabha.status !== 'OPEN') {
      throw new AppError(409, 'SABHA_NOT_OPEN', `Cannot mark attendance on ${sabha.status} Sabha`);
    }

    const teamIds = new Set(
      (await this.listAssignedMembers(mandalId, karyakarUserId)).map((m) => m.id)
    );
    for (const r of records) {
      if (!teamIds.has(r.memberId)) {
        throw new AppError(403, 'TEAM_ACCESS_DENIED', 'Member is not in your team');
      }
      const existing = this.attendance.find(
        (a) => a.sabhaEventId === sabhaEventId && a.memberId === r.memberId
      );
      if (r.expectedUpdatedAt !== undefined) {
        const cur = existing?.updatedAt ?? null;
        if (cur !== r.expectedUpdatedAt) {
          throw new AppError(409, 'CONCURRENT_MODIFICATION', 'Concurrent modification detected');
        }
      }
      if (existing) {
        existing.status = r.status;
        existing.updatedAt = new Date().toISOString();
      } else {
        this.attendance.push({
          id: randomUUID(),
          mandalId,
          sabhaEventId,
          memberId: r.memberId,
          status: r.status,
          markedBy: karyakarUserId,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    return this.getSabhaAttendance(mandalId, karyakarUserId, sabhaEventId);
  }

  async getHistory(mandalId: string, karyakarUserId: string): Promise<KaryakarHistoryItem[]> {
    const team = await this.listAssignedMembers(mandalId, karyakarUserId);
    return this.events
      .filter((e) => e.mandalId === mandalId && e.status !== 'CANCELLED')
      .map((ev) => ({
        sabhaEventId: ev.id,
        title: ev.title,
        sabhaDate: ev.sabhaDate,
        status: ev.status,
        totalEligible: team.length,
        presentCount: 0,
        absentCount: 0,
        pendingCount: team.length,
        attendancePercentage: 0,
      }));
  }

  async getPerformance(mandalId: string, karyakarUserId: string): Promise<KaryakarPerformanceData> {
    const team = await this.listAssignedMembers(mandalId, karyakarUserId);
    const completed = this.events.filter((e) => e.mandalId === mandalId && e.status === 'COMPLETED');
    const stats = computeTeamMetrics(team, completed, this.attendance);
    return {
      teamAttendancePercentage: stats.attendancePercentage,
      presentMemberEvents: stats.presentMemberEvents,
      eligibleMemberEvents: stats.eligibleMemberEvents,
      memberPerformance: [],
      sabhaPerformance: [],
      monthlyTrend: [],
      followUpNeeded: [],
    };
  }

  async getAbsenceWarnings(): Promise<KaryakarAbsenceWarningItem[]> {
    return [];
  }
}

describe('Phase 6 Sampark Karyakar Portal & Security Hardening (Mocked)', () => {
  const store = new InMemoryKaryakarStore();
  const app = createApp({
    corsOrigin: 'http://localhost:3000',
    authRepo: store,
    karyakarRepo: store,
  });

  it('Authentication & role isolation: active Karyakar allowed, inactive rejected (403), Nirikshak-only rejected (403), Mandal tampering rejected (409)', async () => {
    const ok = await request(app)
      .get('/api/v1/karyakar/dashboard')
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A);
    expect(ok.status).toBe(200);

    const inactive = await request(app)
      .get('/api/v1/karyakar/dashboard')
      .set('Authorization', 'Bearer inactive')
      .set('X-Mandal-Id', MANDAL_A);
    expect(inactive.status).toBe(403);

    const nirikshak = await request(app)
      .get('/api/v1/karyakar/dashboard')
      .set('Authorization', 'Bearer nirikshak')
      .set('X-Mandal-Id', MANDAL_A);
    expect(nirikshak.status).toBe(403);
    expect(nirikshak.body.error.code).toBe('MANDAL_ROLE_REQUIRED');

    const crossMandal = await request(app)
      .get('/api/v1/karyakar/dashboard')
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_B);
    expect(crossMandal.status).toBe(403);

    const tampered = await request(app)
      .get(`/api/v1/mandals/${MANDAL_A}/karyakar/dashboard`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_B);
    expect(tampered.status).toBe(409);
  });

  it('Team isolation & historical privacy: hides unassigned/other-team members, rejects direct member URL, hides prior team history after transfer', async () => {
    const listRes = await request(app)
      .get('/api/v1/karyakar/members')
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A);

    const ids = listRes.body.items.map((m: MandalMemberItem) => m.id);
    expect(ids).toContain(MEMBER_A1);
    expect(ids).not.toContain(MEMBER_A2);
    expect(ids).not.toContain(MEMBER_UNASSIGNED);

    const otherMember = await request(app)
      .get(`/api/v1/karyakar/members/${MEMBER_A2}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A);
    expect(otherMember.status).toBe(403);
    expect(otherMember.body.error.code).toBe('TEAM_ACCESS_DENIED');

    // Transferred-in member must NOT expose prior team's 2026-11-15 private attendance record
    const transferredProf = await request(app)
      .get(`/api/v1/karyakar/members/${MEMBER_TRANSFERRED_IN}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A);
    expect(transferredProf.status).toBe(200);
    expect(transferredProf.body.attendanceHistory).toHaveLength(0);
  });

  it('Attendance marking: allows PRESENT/ABSENT on OPEN Sabha, rejects other team, rejects COMPLETED/CANCELLED/other-Mandal, detects concurrent edits', async () => {
    // Rejects other team's member
    const otherTeamAtt = await request(app)
      .patch(`/api/v1/karyakar/attendance/${EVENT_OPEN}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ records: [{ memberId: MEMBER_A2, status: 'PRESENT' }] });
    expect(otherTeamAtt.status).toBe(403);

    // Rejects COMPLETED and CANCELLED events
    const completedAtt = await request(app)
      .patch(`/api/v1/karyakar/attendance/${EVENT_COMPLETED}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ records: [{ memberId: MEMBER_A1, status: 'PRESENT' }] });
    expect(completedAtt.status).toBe(409);
    expect(completedAtt.body.error.code).toBe('SABHA_NOT_OPEN');

    const cancelledAtt = await request(app)
      .patch(`/api/v1/karyakar/attendance/${EVENT_CANCELLED}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ records: [{ memberId: MEMBER_A1, status: 'PRESENT' }] });
    expect(cancelledAtt.status).toBe(409);

    // Rejects Mandal B's event
    const crossEvent = await request(app)
      .patch(`/api/v1/karyakar/attendance/${EVENT_MANDAL_B}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ records: [{ memberId: MEMBER_A1, status: 'PRESENT' }] });
    expect(crossEvent.status).toBe(404);

    // Concurrent modification check
    const staleUpdate = await request(app)
      .patch(`/api/v1/karyakar/attendance/${EVENT_OPEN}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A)
      .send({
        records: [
          {
            memberId: MEMBER_A1,
            status: 'PRESENT',
            expectedUpdatedAt: '2020-01-01T00:00:00Z',
          },
        ],
      });
    expect(staleUpdate.status).toBe(409);
    expect(staleUpdate.body.error.code).toBe('CONCURRENT_MODIFICATION');

    // Valid optimistic update succeeds
    const validUpdate = await request(app)
      .patch(`/api/v1/karyakar/attendance/${EVENT_OPEN}`)
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A)
      .send({
        records: [
          {
            memberId: MEMBER_A1,
            status: 'PRESENT',
            expectedUpdatedAt: '2026-12-01T10:00:00Z',
          },
        ],
      });
    expect(validUpdate.status).toBe(200);
    expect(validUpdate.body.summary.present).toBe(1);
  });

  it('Team performance: returns own team metrics only and never exposes Mandal-wide rankings or other teams', async () => {
    const perf = await request(app)
      .get('/api/v1/karyakar/performance')
      .set('Authorization', 'Bearer k1')
      .set('X-Mandal-Id', MANDAL_A);

    expect(perf.status).toBe(200);
    expect(perf.body.teamRankings).toBeUndefined();
    expect(perf.body.teamAttendancePercentage).toBeDefined();
  });
});
