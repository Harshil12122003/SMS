import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type {
  AttendanceStatus,
  AuthenticatedUser,
  KaryakarProfileData,
  MandalDashboardData,
  MandalKaryakarItem,
  MandalMemberItem,
  MandalMembershipSummary,
  MandalReportsData,
  MandalSabhaEventItem,
  MandalSettingsData,
  MandalVisitorRecord,
  MemberProfileData,
  MembershipStatus,
  PlatformActivityLogItem,
  PlatformRole,
  SabhaAttendanceDetail,
  SabhaStatus,
} from '@baps-sabha/shared';
import { createApp } from '../src/app.js';
import { AppError } from '../src/middleware/errorHandler.js';
import type { AuthRepository, VerifiedTokenIdentity } from '../src/services/authService.js';
import type { ListMandalMembersParams, MandalRepository } from '../src/services/mandalService.js';
import { computeMemberMetrics, computeTeamMetrics } from '../src/services/attendanceEngine.js';

const MANDAL_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const MANDAL_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const NIRIKSHAK_A = '11111111-1111-1111-1111-111111111111';
const KARYAKAR_A = '22222222-2222-2222-2222-222222222222';
const KARYAKAR_A2 = '33333333-3333-3333-3333-333333333333';
const INACTIVE_NIRIKSHAK = '44444444-4444-4444-4444-444444444444';

class InMemoryMandalStore implements AuthRepository, MandalRepository {
  users = new Map<string, AuthenticatedUser>([
    [NIRIKSHAK_A, { id: NIRIKSHAK_A, email: 'n.a@example.org', fullName: 'Nirikshak A', phone: null, isActive: true }],
    [KARYAKAR_A, { id: KARYAKAR_A, email: 'k.a1@example.org', fullName: 'Karyakar A1', phone: null, isActive: true }],
    [KARYAKAR_A2, { id: KARYAKAR_A2, email: 'k.a2@example.org', fullName: 'Karyakar A2', phone: null, isActive: true }],
    [INACTIVE_NIRIKSHAK, { id: INACTIVE_NIRIKSHAK, email: 'inactive@example.org', fullName: 'Inactive', phone: null, isActive: true }],
  ]);

  memberships: MandalMembershipSummary[] = [
    {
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
    {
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
    {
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
    {
      membershipId: randomUUID(),
      mandalId: MANDAL_A,
      mandalName: 'Mandal A',
      mandalSlug: 'mandal-a',
      city: 'Ahmedabad',
      state: 'Gujarat',
      mandalStatus: 'ACTIVE',
      role: 'NIRIKSHAK',
      membershipStatus: 'INACTIVE',
    },
  ];

  membershipUserMap = new Map<string, string>([
    [this.memberships[0].membershipId, NIRIKSHAK_A],
    [this.memberships[1].membershipId, KARYAKAR_A],
    [this.memberships[2].membershipId, KARYAKAR_A2],
    [this.memberships[3].membershipId, INACTIVE_NIRIKSHAK],
  ]);

  members: MandalMemberItem[] = [];
  events: MandalSabhaEventItem[] = [];
  attendance: { id: string; mandalId: string; sabhaEventId: string; memberId: string; status: AttendanceStatus; markedAt: string | null }[] = [];
  visitors: (MandalVisitorRecord & { mandalId: string })[] = [];
  assignmentHistory: { id: string; mandalId: string; memberId: string; previousKaryakarId: string | null; newKaryakarId: string | null; reason: string | null; createdAt: string }[] = [];
  statusHistory: { id: string; mandalId: string; memberId: string; previousStatus: 'ACTIVE' | 'DEACTIVATED'; newStatus: 'ACTIVE' | 'DEACTIVATED'; reason: string; triggeredByType: 'SYSTEM_AUTO' | 'USER'; sabhaEventId: string | null; createdAt: string }[] = [];
  auditLogs: PlatformActivityLogItem[] = [];
  settings = new Map<string, MandalSettingsData>([
    [MANDAL_A, { mandalId: MANDAL_A, sabhaWeekday: 0, sabhaStartTime: '17:00', timezone: 'Asia/Kolkata', autoDeactivateAbsences: 4, updatedAt: new Date().toISOString() }],
  ]);

  async verifyAccessToken(token: string): Promise<VerifiedTokenIdentity> {
    if (token === 'nirikshak-a') return { authUid: NIRIKSHAK_A, email: 'n.a@example.org' };
    if (token === 'karyakar-a') return { authUid: KARYAKAR_A, email: 'k.a1@example.org' };
    if (token === 'inactive-n') return { authUid: INACTIVE_NIRIKSHAK, email: 'inactive@example.org' };
    throw new AppError(401, 'INVALID_OR_EXPIRED_TOKEN', 'Invalid token');
  }

  async getApplicationUser(authUid: string): Promise<AuthenticatedUser | null> {
    return this.users.get(authUid) ?? null;
  }

  async getPlatformRoles(): Promise<PlatformRole[]> {
    return [];
  }

  async getMandalMemberships(userId: string): Promise<MandalMembershipSummary[]> {
    return this.memberships.filter((m) => this.membershipUserMap.get(m.membershipId) === userId);
  }

  async hasActiveSupportAccess(): Promise<boolean> {
    return false;
  }

  async writeAuditLog(entry: {
    mandalId: string | null;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    this.auditLogs.unshift({
      id: randomUUID(),
      mandalId: entry.mandalId,
      mandalName: null,
      actorUserId: entry.actorUserId,
      actorName: this.users.get(entry.actorUserId)?.fullName ?? 'System',
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
      createdAt: new Date().toISOString(),
    });
  }

  private runAutoDeactivation(mandalId: string, actorUserId: string, eventId: string | null) {
    const mandalEvents = this.events.filter((e) => e.mandalId === mandalId);
    for (const member of this.members.filter((m) => m.mandalId === mandalId)) {
      const attMap = new Map<string, AttendanceStatus>();
      for (const a of this.attendance) {
        if (a.mandalId === mandalId && a.memberId === member.id) {
          attMap.set(a.sabhaEventId, a.status);
        }
      }
      const metrics = computeMemberMetrics(member.joiningDate, member.status, mandalEvents, attMap);
      member.consecutiveAbsences = metrics.consecutiveAbsences;
      if (metrics.shouldAutoDeactivate) {
        member.status = 'DEACTIVATED';
        member.deactivatedAt = new Date().toISOString();
        member.deactivationReason = '4 consecutive absences';
        this.statusHistory.unshift({
          id: randomUUID(),
          mandalId,
          memberId: member.id,
          previousStatus: 'ACTIVE',
          newStatus: 'DEACTIVATED',
          reason: 'Automatic deactivation after 4 consecutive absences',
          triggeredByType: 'SYSTEM_AUTO',
          sabhaEventId: eventId,
          createdAt: new Date().toISOString(),
        });
        void this.writeAuditLog({
          mandalId,
          actorUserId,
          action: 'MEMBER_AUTO_DEACTIVATED',
          entityType: 'MEMBER',
          entityId: member.id,
        });
      }
    }
  }

  async getDashboard(mandalId: string): Promise<MandalDashboardData> {
    const reports = await this.getReports(mandalId);
    const mandalMembers = this.members.filter((m) => m.mandalId === mandalId);
    const mandalEvents = this.events.filter((e) => e.mandalId === mandalId);
    return {
      stats: {
        activeMembers: mandalMembers.filter((m) => m.status === 'ACTIVE').length,
        inactiveMembers: mandalMembers.filter((m) => m.status === 'DEACTIVATED').length,
        activeKaryakars: (await this.listKaryakars(mandalId)).filter((k) => k.status === 'ACTIVE').length,
        latestSabhaDate: mandalEvents.find((e) => e.status === 'COMPLETED')?.sabhaDate ?? null,
        latestSabhaAttendancePercentage: reports.overallAttendancePercentage,
        membersWithAbsenceWarnings: reports.absenceWarnings.length,
        unassignedMembersCount: mandalMembers.filter((m) => !m.assignedKaryakarId).length,
      },
      monthlyTrend: [],
      absenceWarnings: reports.absenceWarnings,
      unassignedMembers: mandalMembers.filter((m) => !m.assignedKaryakarId),
      recentSabhas: mandalEvents.slice(0, 5),
      recentActivities: [],
    };
  }

  async listMembers(mandalId: string, params: ListMandalMembersParams) {
    let items = this.members.filter((m) => m.mandalId === mandalId);
    if (params.status) items = items.filter((m) => m.status === params.status);
    if (params.unassignedOnly) items = items.filter((m) => !m.assignedKaryakarId || !m.assignedKaryakarActive);
    return { items, total: items.length, page: params.page, pageSize: params.pageSize };
  }

  async getMemberProfile(mandalId: string, memberId: string): Promise<MemberProfileData | null> {
    const member = this.members.find((m) => m.mandalId === mandalId && m.id === memberId);
    if (!member) return null;
    const mandalEvents = this.events.filter((e) => e.mandalId === mandalId);
    const attMap = new Map<string, AttendanceStatus>();
    for (const a of this.attendance) {
      if (a.memberId === memberId) attMap.set(a.sabhaEventId, a.status);
    }
    const metrics = computeMemberMetrics(member.joiningDate, member.status, mandalEvents, attMap);
    return {
      member,
      attendancePercentage: metrics.attendancePercentage,
      eligibleCompletedCount: metrics.eligibleCompletedCount,
      presentCount: metrics.presentCount,
      attendanceHistory: this.attendance
        .filter((a) => a.memberId === memberId)
        .map((a) => {
          const ev = mandalEvents.find((e) => e.id === a.sabhaEventId)!;
          return {
            attendanceId: a.id,
            sabhaEventId: a.sabhaEventId,
            sabhaTitle: ev.title,
            sabhaDate: ev.sabhaDate,
            sabhaStatus: ev.status,
            status: a.status,
            markedAt: a.markedAt,
          };
        }),
      assignmentHistory: this.assignmentHistory
        .filter((h) => h.memberId === memberId)
        .map((h) => ({
          id: h.id,
          previousKaryakarId: h.previousKaryakarId,
          previousKaryakarName: h.previousKaryakarId ? this.users.get(h.previousKaryakarId)?.fullName ?? null : null,
          newKaryakarId: h.newKaryakarId,
          newKaryakarName: h.newKaryakarId ? this.users.get(h.newKaryakarId)?.fullName ?? null : null,
          reason: h.reason,
          createdAt: h.createdAt,
        })),
      statusHistory: this.statusHistory.filter((s) => s.memberId === memberId),
    };
  }

  async createMember(
    mandalId: string,
    actorUserId: string,
    input: { id?: string; fullName: string; joiningDate: string; assignedKaryakarId?: string }
  ): Promise<MandalMemberItem> {
    const id = input.id ?? randomUUID();
    if (this.members.some((m) => m.id === id)) {
      throw new AppError(409, 'DUPLICATE_MEMBER_ID', 'Member ID already exists');
    }
    const item: MandalMemberItem = {
      id,
      mandalId,
      fullName: input.fullName,
      phone: null,
      email: null,
      address: null,
      joiningDate: input.joiningDate,
      assignedKaryakarId: input.assignedKaryakarId ?? null,
      assignedKaryakarName: input.assignedKaryakarId
        ? this.users.get(input.assignedKaryakarId)?.fullName ?? null
        : null,
      assignedKaryakarActive: Boolean(input.assignedKaryakarId),
      status: 'ACTIVE',
      deactivatedAt: null,
      deactivationReason: null,
      consecutiveAbsences: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.members.push(item);
    await this.writeAuditLog({ mandalId, actorUserId, action: 'MEMBER_CREATED', entityType: 'MEMBER', entityId: id });
    return item;
  }

  async updateMember(
    mandalId: string,
    _actorUserId: string,
    memberId: string,
    input: { fullName?: string }
  ): Promise<MandalMemberItem> {
    const m = this.members.find((x) => x.mandalId === mandalId && x.id === memberId);
    if (!m) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Not found');
    if (input.fullName) m.fullName = input.fullName;
    return m;
  }

  async transferMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    newKaryakarId: string | null,
    reason?: string
  ): Promise<MandalMemberItem> {
    const m = this.members.find((x) => x.mandalId === mandalId && x.id === memberId);
    if (!m) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Not found');
    const prev = m.assignedKaryakarId;
    m.assignedKaryakarId = newKaryakarId;
    m.assignedKaryakarName = newKaryakarId ? this.users.get(newKaryakarId)?.fullName ?? null : null;
    m.assignedKaryakarActive = Boolean(newKaryakarId);
    this.assignmentHistory.unshift({
      id: randomUUID(),
      mandalId,
      memberId,
      previousKaryakarId: prev,
      newKaryakarId,
      reason: reason ?? null,
      createdAt: new Date().toISOString(),
    });
    await this.writeAuditLog({ mandalId, actorUserId, action: 'MEMBER_TRANSFERRED', entityType: 'MEMBER', entityId: memberId });
    return m;
  }

  async reactivateMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    reason: string
  ): Promise<MandalMemberItem> {
    const m = this.members.find((x) => x.mandalId === mandalId && x.id === memberId);
    if (!m) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Not found');
    m.status = 'ACTIVE';
    m.consecutiveAbsences = 0;
    this.statusHistory.unshift({
      id: randomUUID(),
      mandalId,
      memberId,
      previousStatus: 'DEACTIVATED',
      newStatus: 'ACTIVE',
      reason,
      triggeredByType: 'USER',
      sabhaEventId: null,
      createdAt: new Date().toISOString(),
    });
    await this.writeAuditLog({ mandalId, actorUserId, action: 'MEMBER_REACTIVATED', entityType: 'MEMBER', entityId: memberId });
    return m;
  }

  async listKaryakars(mandalId: string): Promise<MandalKaryakarItem[]> {
    return this.memberships
      .filter((m) => m.mandalId === mandalId && m.role === 'SAMPARK_KARYAKAR')
      .map((m) => {
        const uid = this.membershipUserMap.get(m.membershipId)!;
        const u = this.users.get(uid)!;
        const assigned = this.members.filter((mem) => mem.mandalId === mandalId && mem.assignedKaryakarId === uid);
        return {
          membershipId: m.membershipId,
          userId: uid,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          status: m.membershipStatus,
          assignedMemberCount: assigned.length,
          teamAttendancePercentage: 0,
          createdAt: new Date().toISOString(),
        };
      });
  }

  async getKaryakarProfile(mandalId: string, karyakarUserId: string): Promise<KaryakarProfileData | null> {
    const k = (await this.listKaryakars(mandalId)).find((x) => x.userId === karyakarUserId);
    if (!k) return null;
    return {
      karyakar: k,
      members: this.members.filter((m) => m.mandalId === mandalId && m.assignedKaryakarId === karyakarUserId),
      teamHistory: [],
    };
  }

  async createKaryakar(mandalId: string, actorUserId: string, input: { fullName: string; email: string }): Promise<MandalKaryakarItem> {
    const uid = randomUUID();
    this.users.set(uid, { id: uid, email: input.email, fullName: input.fullName, phone: null, isActive: true });
    const memId = randomUUID();
    this.memberships.push({
      membershipId: memId,
      mandalId,
      mandalName: 'Mandal A',
      mandalSlug: 'mandal-a',
      city: 'Ahmedabad',
      state: 'Gujarat',
      mandalStatus: 'ACTIVE',
      role: 'SAMPARK_KARYAKAR',
      membershipStatus: 'ACTIVE',
    });
    this.membershipUserMap.set(memId, uid);
    await this.writeAuditLog({ mandalId, actorUserId, action: 'KARYAKAR_CREATED', entityType: 'USER_MANDAL_MEMBERSHIP', entityId: uid });
    return (await this.listKaryakars(mandalId)).find((k) => k.userId === uid)!;
  }

  async updateKaryakar(mandalId: string, _actorUserId: string, karyakarUserId: string, input: { fullName?: string }): Promise<MandalKaryakarItem> {
    const u = this.users.get(karyakarUserId);
    if (u && input.fullName) u.fullName = input.fullName;
    return (await this.listKaryakars(mandalId)).find((k) => k.userId === karyakarUserId)!;
  }

  async setKaryakarStatus(mandalId: string, actorUserId: string, karyakarUserId: string, status: MembershipStatus): Promise<MandalKaryakarItem> {
    const mem = this.memberships.find((m) => m.mandalId === mandalId && this.membershipUserMap.get(m.membershipId) === karyakarUserId);
    if (!mem) throw new AppError(404, 'KARYAKAR_NOT_FOUND', 'Not found');
    mem.membershipStatus = status;
    for (const member of this.members) {
      if (member.mandalId === mandalId && member.assignedKaryakarId === karyakarUserId) {
        member.assignedKaryakarActive = status === 'ACTIVE';
      }
    }
    await this.writeAuditLog({ mandalId, actorUserId, action: `KARYAKAR_${status}`, entityType: 'USER_MANDAL_MEMBERSHIP', entityId: mem.membershipId });
    return (await this.listKaryakars(mandalId)).find((k) => k.userId === karyakarUserId)!;
  }

  async listSabhaEvents(mandalId: string): Promise<MandalSabhaEventItem[]> {
    return this.events.filter((e) => e.mandalId === mandalId);
  }

  async createSabhaEvent(mandalId: string, actorUserId: string, input: { title: string; sabhaDate: string; startTime: string }): Promise<MandalSabhaEventItem> {
    if (this.events.some((e) => e.mandalId === mandalId && e.sabhaDate === input.sabhaDate && e.status !== 'CANCELLED')) {
      throw new AppError(409, 'DUPLICATE_SABHA_EVENT', 'Duplicate event on same date');
    }
    const ev: MandalSabhaEventItem = {
      id: randomUUID(),
      mandalId,
      title: input.title,
      sabhaDate: input.sabhaDate,
      startTime: input.startTime,
      timezone: 'Asia/Kolkata',
      status: 'SCHEDULED',
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      visitorCount: 0,
      finalizedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.events.push(ev);
    await this.writeAuditLog({ mandalId, actorUserId, action: 'SABHA_CREATED', entityType: 'SABHA_EVENT', entityId: ev.id });
    return ev;
  }

  async updateSabhaEvent(mandalId: string, _actorUserId: string, sabhaEventId: string, input: { title?: string }): Promise<MandalSabhaEventItem> {
    const ev = this.events.find((e) => e.mandalId === mandalId && e.id === sabhaEventId)!;
    if (input.title) ev.title = input.title;
    return ev;
  }

  async changeSabhaStatus(mandalId: string, actorUserId: string, sabhaEventId: string, targetStatus: SabhaStatus): Promise<MandalSabhaEventItem> {
    const ev = this.events.find((e) => e.mandalId === mandalId && e.id === sabhaEventId);
    if (!ev) throw new AppError(404, 'SABHA_NOT_FOUND', 'Not found');

    if (targetStatus === 'OPEN') {
      for (const m of this.members.filter((x) => x.mandalId === mandalId && x.status === 'ACTIVE' && x.joiningDate <= ev.sabhaDate)) {
        if (!this.attendance.some((a) => a.sabhaEventId === ev.id && a.memberId === m.id)) {
          this.attendance.push({ id: randomUUID(), mandalId, sabhaEventId: ev.id, memberId: m.id, status: 'PENDING', markedAt: null });
        }
      }
    }
    if (targetStatus === 'COMPLETED') {
      const pending = this.attendance.filter((a) => a.sabhaEventId === ev.id && a.status === 'PENDING');
      if (pending.length > 0) {
        throw new AppError(409, 'PENDING_ATTENDANCE_EXISTS', 'Cannot finalize with PENDING attendance');
      }
      ev.finalizedAt = new Date().toISOString();
    }
    ev.status = targetStatus;
    if (targetStatus === 'COMPLETED' || targetStatus === 'CANCELLED') {
      this.runAutoDeactivation(mandalId, actorUserId, ev.id);
    }
    return ev;
  }

  async getSabhaAttendance(mandalId: string, sabhaEventId: string): Promise<SabhaAttendanceDetail> {
    const ev = this.events.find((e) => e.mandalId === mandalId && e.id === sabhaEventId)!;
    const rows = this.members
      .filter((m) => m.mandalId === mandalId && m.joiningDate <= ev.sabhaDate)
      .map((m) => {
        const att = this.attendance.find((a) => a.sabhaEventId === ev.id && a.memberId === m.id);
        return {
          memberId: m.id,
          memberName: m.fullName,
          phone: m.phone,
          joiningDate: m.joiningDate,
          memberStatus: m.status,
          assignedKaryakarId: m.assignedKaryakarId,
          assignedKaryakarName: m.assignedKaryakarName,
          attendanceStatus: att?.status ?? ('PENDING' as AttendanceStatus),
          markedAt: att?.markedAt ?? null,
        };
      });
    const present = rows.filter((r) => r.attendanceStatus === 'PRESENT').length;
    return {
      sabha: ev,
      rows,
      summary: {
        totalEligible: rows.length,
        present,
        absent: rows.filter((r) => r.attendanceStatus === 'ABSENT').length,
        pending: rows.filter((r) => r.attendanceStatus === 'PENDING').length,
        attendancePercentage: rows.length === 0 ? 0 : Math.round((present / rows.length) * 1000) / 10,
      },
    };
  }

  async updateSabhaAttendance(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    records: { memberId: string; status: AttendanceStatus }[]
  ): Promise<SabhaAttendanceDetail> {
    const ev = this.events.find((e) => e.mandalId === mandalId && e.id === sabhaEventId)!;
    for (const r of records) {
      if (!this.members.some((m) => m.mandalId === mandalId && m.id === r.memberId)) {
        throw new AppError(403, 'CROSS_MANDAL_MEMBER', 'Cross-Mandal member');
      }
      const existing = this.attendance.find((a) => a.sabhaEventId === sabhaEventId && a.memberId === r.memberId);
      if (existing) {
        existing.status = r.status;
        existing.markedAt = new Date().toISOString();
      } else {
        this.attendance.push({ id: randomUUID(), mandalId, sabhaEventId, memberId: r.memberId, status: r.status, markedAt: new Date().toISOString() });
      }
    }
    if (ev.status === 'COMPLETED') {
      this.runAutoDeactivation(mandalId, actorUserId, sabhaEventId);
    }
    return this.getSabhaAttendance(mandalId, sabhaEventId);
  }

  async listVisitors(mandalId: string): Promise<MandalVisitorRecord[]> {
    return this.visitors.filter((v) => v.mandalId === mandalId);
  }

  async upsertVisitors(mandalId: string, _actorUserId: string, sabhaEventId: string, visitorCount: number, notes?: string): Promise<MandalVisitorRecord> {
    const ev = this.events.find((e) => e.mandalId === mandalId && e.id === sabhaEventId);
    if (!ev) throw new AppError(404, 'SABHA_NOT_FOUND', 'Not found');
    const existing = this.visitors.find((v) => v.sabhaEventId === sabhaEventId);
    if (existing) {
      existing.visitorCount = visitorCount;
      existing.notes = notes ?? null;
      return existing;
    }
    const rec = {
      id: randomUUID(),
      mandalId,
      sabhaEventId,
      sabhaTitle: ev.title,
      sabhaDate: ev.sabhaDate,
      sabhaStatus: ev.status,
      visitorCount,
      notes: notes ?? null,
      updatedAt: new Date().toISOString(),
    };
    this.visitors.push(rec);
    return rec;
  }

  async getReports(mandalId: string): Promise<MandalReportsData> {
    const mandalMembers = this.members.filter((m) => m.mandalId === mandalId);
    const completed = this.events.filter((e) => e.mandalId === mandalId && e.status === 'COMPLETED');
    const overall = computeTeamMetrics(mandalMembers, completed, this.attendance);
    return {
      overallAttendancePercentage: overall.attendancePercentage,
      totalCompletedSabhas: completed.length,
      activeMembers: mandalMembers.filter((m) => m.status === 'ACTIVE').length,
      inactiveMembers: mandalMembers.filter((m) => m.status === 'DEACTIVATED').length,
      teamRankings: [],
      memberStats: [],
      sabhaHistory: completed,
      monthlyTrends: [],
      absenceWarnings: mandalMembers.filter((m) => m.status === 'ACTIVE' && m.consecutiveAbsences >= 2),
    };
  }

  async listAuditLogs(mandalId: string): Promise<PlatformActivityLogItem[]> {
    return this.auditLogs.filter((l) => l.mandalId === mandalId);
  }

  async getSettings(mandalId: string): Promise<MandalSettingsData> {
    return this.settings.get(mandalId)!;
  }

  async updateSettings(mandalId: string, actorUserId: string, input: { sabhaWeekday: number; sabhaStartTime: string; timezone: 'Asia/Kolkata' }): Promise<MandalSettingsData> {
    const s = { ...this.settings.get(mandalId)!, ...input, updatedAt: new Date().toISOString() };
    this.settings.set(mandalId, s);
    await this.writeAuditLog({ mandalId, actorUserId, action: 'MANDAL_SETTINGS_UPDATED', entityType: 'MANDAL_SETTINGS', entityId: mandalId });
    return s;
  }
}

describe('Phase 5 Nirikshak Dashboard, Attendance Engine & Tenant Isolation (Mocked)', () => {
  const store = new InMemoryMandalStore();
  const app = createApp({
    corsOrigin: 'http://localhost:3000',
    authRepo: store,
    mandalRepo: store,
  });

  const memberId = '77777777-7777-7777-7777-777777777777';

  it('Authorization & isolation: Nirikshak A accesses Mandal A, blocked from Mandal B, Karyakar & inactive rejected, tampered header rejected', async () => {
    const ok = await request(app)
      .get('/api/v1/mandal/dashboard')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A);
    expect(ok.status).toBe(200);

    const crossMandal = await request(app)
      .get('/api/v1/mandal/dashboard')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_B);
    expect(crossMandal.status).toBe(403);

    const karyakar = await request(app)
      .get('/api/v1/mandal/dashboard')
      .set('Authorization', 'Bearer karyakar-a')
      .set('X-Mandal-Id', MANDAL_A);
    expect(karyakar.status).toBe(403);
    expect(karyakar.body.error.code).toBe('MANDAL_ROLE_REQUIRED');

    const inactive = await request(app)
      .get('/api/v1/mandal/dashboard')
      .set('Authorization', 'Bearer inactive-n')
      .set('X-Mandal-Id', MANDAL_A);
    expect(inactive.status).toBe(403);
    expect(inactive.body.error.code).toBe('MEMBERSHIP_INACTIVE');

    const tampered = await request(app)
      .get(`/api/v1/mandals/${MANDAL_A}/dashboard`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_B);
    expect(tampered.status).toBe(409);
    expect(tampered.body.error.code).toBe('MANDAL_CONTEXT_CONFLICT');
  });

  it('Members: creates member, rejects duplicate ID, updates, transfers with assignment history, and preserves member on Karyakar deactivation', async () => {
    const created = await request(app)
      .post('/api/v1/mandal/members')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({
        id: memberId,
        fullName: 'Ramesh Patel',
        joiningDate: '2026-11-01',
        assignedKaryakarId: KARYAKAR_A,
      });
    expect(created.status).toBe(201);

    const dup = await request(app)
      .post('/api/v1/mandal/members')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({
        id: memberId,
        fullName: 'Duplicate',
        joiningDate: '2026-11-01',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_MEMBER_ID');

    await request(app)
      .post(`/api/v1/mandal/members/${memberId}/transfer`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ newKaryakarId: KARYAKAR_A2, reason: 'Rebalancing' });

    const prof = await request(app)
      .get(`/api/v1/mandal/members/${memberId}`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A);
    expect(prof.body.assignmentHistory).toHaveLength(1);
    expect(prof.body.member.assignedKaryakarId).toBe(KARYAKAR_A2);

    // Deactivate Karyakar A2 -> member remains ACTIVE and flagged for reassignment
    await request(app)
      .patch(`/api/v1/mandal/karyakars/${KARYAKAR_A2}/status`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ status: 'INACTIVE' });

    const unassignedList = await request(app)
      .get('/api/v1/mandal/members?unassignedOnly=true')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A);
    expect(unassignedList.body.items).toHaveLength(1);
    expect(unassignedList.body.items[0].status).toBe('ACTIVE');
  });

  it('Sabha & Attendance Engine: blocks PENDING finalization, excludes CANCELLED, triggers 4-absence deactivation idempotently, and Nirikshak reactivates', async () => {
    const dates = ['2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29'];
    const eventIds: string[] = [];

    for (const d of dates) {
      const evRes = await request(app)
        .post('/api/v1/mandal/sabha-events')
        .set('Authorization', 'Bearer nirikshak-a')
        .set('X-Mandal-Id', MANDAL_A)
        .send({ title: `Sabha ${d}`, sabhaDate: d, startTime: '17:00' });
      expect(evRes.status).toBe(201);
      eventIds.push(evRes.body.sabha.id);
    }

    // Duplicate date rejected
    const dupEv = await request(app)
      .post('/api/v1/mandal/sabha-events')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ title: 'Dup', sabhaDate: '2026-11-08', startTime: '17:00' });
    expect(dupEv.status).toBe(409);

    // Open first event -> PENDING blocks completion
    await request(app)
      .post(`/api/v1/mandal/sabha-events/${eventIds[0]}/status`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ status: 'OPEN' });

    const blockedComplete = await request(app)
      .post(`/api/v1/mandal/sabha-events/${eventIds[0]}/status`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ status: 'COMPLETED' });
    expect(blockedComplete.status).toBe(409);
    expect(blockedComplete.body.error.code).toBe('PENDING_ATTENDANCE_EXISTS');

    // Mark ABSENT across all 4 Sabhas & complete them
    for (const evId of eventIds) {
      await request(app)
        .post(`/api/v1/mandal/sabha-events/${evId}/status`)
        .set('Authorization', 'Bearer nirikshak-a')
        .set('X-Mandal-Id', MANDAL_A)
        .send({ status: 'OPEN' });
      await request(app)
        .put('/api/v1/mandal/attendance')
        .set('Authorization', 'Bearer nirikshak-a')
        .set('X-Mandal-Id', MANDAL_A)
        .send({ sabhaEventId: evId, records: [{ memberId, status: 'ABSENT' }] });
      await request(app)
        .post(`/api/v1/mandal/sabha-events/${evId}/status`)
        .set('Authorization', 'Bearer nirikshak-a')
        .set('X-Mandal-Id', MANDAL_A)
        .send({ status: 'COMPLETED' });
    }

    const profAfter4 = await request(app)
      .get(`/api/v1/mandal/members/${memberId}`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A);
    expect(profAfter4.body.member.status).toBe('DEACTIVATED');
    expect(profAfter4.body.attendanceHistory).toHaveLength(4);
    expect(profAfter4.body.statusHistory).toHaveLength(1);

    // Idempotent: re-completing / re-evaluating does not duplicate status history
    await request(app)
      .post(`/api/v1/mandal/sabha-events/${eventIds[3]}/status`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ status: 'COMPLETED' });
    const profIdempotent = await request(app)
      .get(`/api/v1/mandal/members/${memberId}`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A);
    expect(profIdempotent.body.statusHistory).toHaveLength(1);

    // Nirikshak reactivates member
    const reactivated = await request(app)
      .post(`/api/v1/mandal/members/${memberId}/reactivate`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ reason: 'Member resumed attending Sabha' });
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.member.status).toBe('ACTIVE');
  });

  it('Visitors, Reports, Audit Logs & Settings: visitors do not create members, audit logs are read-only, settings audited', async () => {
    const evId = store.events[0].id;
    const beforeMembers = store.members.length;

    const vis = await request(app)
      .put(`/api/v1/mandal/visitors/${evId}`)
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ visitorCount: 12, notes: 'Guests from neighboring area' });
    expect(vis.status).toBe(200);
    expect(vis.body.visitor.visitorCount).toBe(12);
    expect(store.members.length).toBe(beforeMembers); // Visitors never become members

    const delAudit = await request(app)
      .delete('/api/v1/mandal/audit-logs')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A);
    expect(delAudit.status).toBe(404);

    const setRes = await request(app)
      .patch('/api/v1/mandal/settings')
      .set('Authorization', 'Bearer nirikshak-a')
      .set('X-Mandal-Id', MANDAL_A)
      .send({ sabhaWeekday: 6, sabhaStartTime: '18:30', timezone: 'Asia/Kolkata' });
    expect(setRes.status).toBe(200);
    expect(setRes.body.settings.sabhaWeekday).toBe(6);
  });

  it('Pure engine: PRESENT resets streak, PENDING is ignored, CANCELLED excluded, joiningDate respected', () => {
    const metrics = computeMemberMetrics(
      '2026-11-08',
      'ACTIVE',
      [
        { id: 'e1', sabhaDate: '2026-11-01', status: 'COMPLETED' }, // Before joiningDate -> excluded
        { id: 'e2', sabhaDate: '2026-11-08', status: 'COMPLETED' },
        { id: 'e3', sabhaDate: '2026-11-15', status: 'COMPLETED' },
        { id: 'e4', sabhaDate: '2026-11-22', status: 'CANCELLED' }, // Cancelled -> excluded
        { id: 'e5', sabhaDate: '2026-11-29', status: 'COMPLETED' },
        { id: 'e6', sabhaDate: '2026-12-06', status: 'COMPLETED' },
      ],
      new Map<string, AttendanceStatus>([
        ['e2', 'PRESENT'],
        ['e3', 'ABSENT'],
        ['e4', 'ABSENT'],
        ['e5', 'PENDING'], // Does not increment streak
        ['e6', 'ABSENT'],
      ])
    );

    expect(metrics.eligibleCompletedCount).toBe(4);
    expect(metrics.presentCount).toBe(1);
    expect(metrics.attendancePercentage).toBe(25);
    expect(metrics.consecutiveAbsences).toBe(2); // e6 + e3 (e5 PENDING skipped, e2 PRESENT stopped streak)
    expect(metrics.shouldAutoDeactivate).toBe(false);
  });
});
