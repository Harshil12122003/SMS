import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AttendanceStatus,
  KaryakarAbsenceWarningItem,
  KaryakarDashboardData,
  KaryakarHistoryItem,
  KaryakarMarkAttendanceInput,
  KaryakarMemberProfileData,
  KaryakarPerformanceData,
  KaryakarSabhaAttendanceData,
  MandalMemberItem,
  MandalSabhaEventItem,
} from '@baps-sabha/shared';
import { AppError } from '../middleware/errorHandler.js';
import { computeMemberMetrics, computeTeamMetrics } from './attendanceEngine.js';
import { TtlCache } from '../lib/ttlCache.js';
import { invalidateMandalReadCache } from './mandalService.js';
import { syncMandalSabhaSchedule } from './sabhaScheduler.js';

const karyakarReadCache = new TtlCache<unknown>(500);

export function invalidateKaryakarReadCache(_mandalId: string): void {
  karyakarReadCache.clear();
}

function invalidateKaryakarTeamCache(mandalId: string, karyakarUserId: string): void {
  karyakarReadCache.delete(`kctx:${mandalId}:${karyakarUserId}`);
  karyakarReadCache.delete(`kdash:${mandalId}:${karyakarUserId}`);
  karyakarReadCache.delete(`khist:${mandalId}:${karyakarUserId}`);
  karyakarReadCache.delete(`kperf:${mandalId}:${karyakarUserId}`);
  karyakarReadCache.delete(`kwarn:${mandalId}:${karyakarUserId}`);
  invalidateMandalReadCache(mandalId);
}

export interface KaryakarRepository {
  getDashboard(mandalId: string, karyakarUserId: string): Promise<KaryakarDashboardData>;
  listAssignedMembers(
    mandalId: string,
    karyakarUserId: string,
    search?: string
  ): Promise<MandalMemberItem[]>;
  getAssignedMemberProfile(
    mandalId: string,
    karyakarUserId: string,
    memberId: string
  ): Promise<KaryakarMemberProfileData | null>;
  createAssignedMember(
    mandalId: string,
    karyakarUserId: string,
    input: {
      fullName: string;
      phone?: string;
      email?: string;
      address?: string;
      joiningDate: string;
    }
  ): Promise<MandalMemberItem>;
  updateAssignedMember(
    mandalId: string,
    karyakarUserId: string,
    memberId: string,
    input: { fullName?: string; phone?: string | null; email?: string | null; address?: string | null }
  ): Promise<MandalMemberItem>;

  listSabhaEvents(mandalId: string): Promise<MandalSabhaEventItem[]>;
  getSabhaAttendance(
    mandalId: string,
    karyakarUserId: string,
    sabhaEventId: string
  ): Promise<KaryakarSabhaAttendanceData>;
  markSabhaAttendance(
    mandalId: string,
    karyakarUserId: string,
    sabhaEventId: string,
    records: KaryakarMarkAttendanceInput['records']
  ): Promise<KaryakarSabhaAttendanceData>;

  getHistory(mandalId: string, karyakarUserId: string): Promise<KaryakarHistoryItem[]>;
  getPerformance(mandalId: string, karyakarUserId: string): Promise<KaryakarPerformanceData>;
  getAbsenceWarnings(
    mandalId: string,
    karyakarUserId: string
  ): Promise<KaryakarAbsenceWarningItem[]>;
}

export class SupabaseKaryakarRepository implements KaryakarRepository {
  constructor(private readonly admin: SupabaseClient) {}

  private async loadTeamContext(mandalId: string, karyakarUserId: string) {
    const cacheKey = `kctx:${mandalId}:${karyakarUserId}`;
    const cached = karyakarReadCache.get(cacheKey) as
      | {
          members: MandalMemberItem[];
          events: MandalSabhaEventItem[];
          attendance: {
            id: string;
            sabha_event_id: string;
            member_id: string;
            status: AttendanceStatus;
            marked_at: string | null;
            marked_by: string | null;
            updated_at: string;
          }[];
        }
      | undefined;
    if (cached) return cached;

    const [{ data: members }, { data: events }, { data: karyakarUser }] = await Promise.all([
      this.admin
        .from('members')
        .select(
          'id, mandal_id, full_name, phone, email, address, joining_date, assigned_karyakar_id, status, deactivated_at, deactivation_reason, consecutive_absences, created_at, updated_at'
        )
        .eq('mandal_id', mandalId)
        .eq('assigned_karyakar_id', karyakarUserId)
        .order('full_name', { ascending: true }),
      this.admin
        .from('sabha_events')
        .select('id, mandal_id, title, sabha_date, start_time, end_time, status, finalized_at, created_at')
        .eq('mandal_id', mandalId)
        .order('sabha_date', { ascending: false }),
      this.admin.from('users').select('full_name').eq('id', karyakarUserId).single(),
    ]);

    const memberIds = (members ?? []).map((m) => m.id);
    const { data: attendance } =
      memberIds.length > 0
        ? await this.admin
            .from('attendance')
            .select('id, sabha_event_id, member_id, status, marked_at, marked_by, updated_at')
            .eq('mandal_id', mandalId)
            .in('member_id', memberIds)
        : { data: [] };

    const kName = karyakarUser?.full_name ?? 'Sampark Karyakar';
    const mappedMembers: MandalMemberItem[] = (members ?? []).map((m) => ({
      id: m.id,
      mandalId: m.mandal_id,
      fullName: m.full_name,
      phone: m.phone ?? null,
      email: m.email ?? null,
      address: m.address ?? null,
      joiningDate: m.joining_date,
      assignedKaryakarId: m.assigned_karyakar_id,
      assignedKaryakarName: kName,
      assignedKaryakarActive: true,
      status: m.status,
      deactivatedAt: m.deactivated_at ?? null,
      deactivationReason: m.deactivation_reason ?? null,
      consecutiveAbsences: m.consecutive_absences ?? 0,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
    }));

    const mappedEvents: MandalSabhaEventItem[] = (events ?? []).map((ev) => ({
      id: ev.id,
      mandalId: ev.mandal_id,
      title: ev.title,
      sabhaDate: ev.sabha_date,
      startTime: String(ev.start_time).slice(0, 5),
      endTime: ev.end_time ? String(ev.end_time).slice(0, 5) : null,
      timezone: 'Asia/Kolkata',
      status: ev.status,
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      visitorCount: 0,
      finalizedAt: ev.finalized_at ?? null,
      createdAt: ev.created_at,
    }));

    const result = {
      members: mappedMembers,
      events: mappedEvents,
      attendance: (attendance ?? []) as {
        id: string;
        sabha_event_id: string;
        member_id: string;
        status: AttendanceStatus;
        marked_at: string | null;
        marked_by: string | null;
        updated_at: string;
      }[],
    };
    karyakarReadCache.set(cacheKey, result, 25_000);
    return result;
  }

  private buildHistoryFromContext(
    ctx: Awaited<ReturnType<SupabaseKaryakarRepository['loadTeamContext']>>
  ): KaryakarHistoryItem[] {
    const activeEvents = ctx.events.filter((e) => e.status !== 'CANCELLED');
    const attByEvent = new Map<string, Map<string, AttendanceStatus>>();
    for (const a of ctx.attendance) {
      let evMap = attByEvent.get(a.sabha_event_id);
      if (!evMap) {
        evMap = new Map<string, AttendanceStatus>();
        attByEvent.set(a.sabha_event_id, evMap);
      }
      evMap.set(a.member_id, a.status);
    }

    return activeEvents.map((ev) => {
      const eligible = ctx.members.filter(
        (m) => m.status === 'ACTIVE' && m.joiningDate <= ev.sabhaDate
      );
      const evMap = attByEvent.get(ev.id);
      let presentCount = 0;
      let absentCount = 0;
      for (const m of eligible) {
        const st = evMap?.get(m.id);
        if (st === 'PRESENT') presentCount += 1;
        else if (st === 'ABSENT') absentCount += 1;
      }
      const pendingCount = eligible.length - presentCount - absentCount;

      return {
        sabhaEventId: ev.id,
        title: ev.title,
        sabhaDate: ev.sabhaDate,
        status: ev.status,
        totalEligible: eligible.length,
        presentCount,
        absentCount,
        pendingCount,
        attendancePercentage:
          eligible.length === 0 ? 0 : Math.round((presentCount / eligible.length) * 1000) / 10,
      };
    });
  }

  private buildPerformanceFromContext(
    ctx: Awaited<ReturnType<SupabaseKaryakarRepository['loadTeamContext']>>
  ): KaryakarPerformanceData {
    const completed = ctx.events.filter((e) => e.status === 'COMPLETED');
    const engineEvents = completed.map((e) => ({
      id: e.id,
      sabhaDate: e.sabhaDate,
      status: e.status,
    }));
    const engineAtt = ctx.attendance.map((a) => ({
      sabhaEventId: a.sabha_event_id,
      memberId: a.member_id,
      status: a.status,
    }));

    const teamStats = computeTeamMetrics(
      ctx.members.map((m) => ({ id: m.id, joiningDate: m.joiningDate })),
      engineEvents,
      engineAtt
    );

    const memberPerformance = ctx.members.map((m) => {
      const attMap = new Map<string, AttendanceStatus>();
      for (const a of ctx.attendance) {
        if (a.member_id === m.id) attMap.set(a.sabha_event_id, a.status);
      }
      const metrics = computeMemberMetrics(m.joiningDate, m.status, engineEvents, attMap);
      return {
        memberId: m.id,
        fullName: m.fullName,
        status: m.status,
        presentCount: metrics.presentCount,
        eligibleCount: metrics.eligibleCompletedCount,
        attendancePercentage: metrics.attendancePercentage,
        consecutiveAbsences: metrics.consecutiveAbsences,
      };
    });

    const sabhaPerformance = this.buildHistoryFromContext(ctx).filter(
      (h) => h.status === 'COMPLETED'
    );

    const monthMap = new Map<string, { present: number; eligible: number }>();
    for (const s of sabhaPerformance) {
      const month = s.sabhaDate.slice(0, 7);
      const b = monthMap.get(month) ?? { present: 0, eligible: 0 };
      b.present += s.presentCount;
      b.eligible += s.totalEligible;
      monthMap.set(month, b);
    }

    const monthlyTrend = [...monthMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, b]) => ({
        month,
        attendancePercentage:
          b.eligible === 0 ? 0 : Math.round((b.present / b.eligible) * 1000) / 10,
      }));

    return {
      teamAttendancePercentage: teamStats.attendancePercentage,
      presentMemberEvents: teamStats.presentMemberEvents,
      eligibleMemberEvents: teamStats.eligibleMemberEvents,
      memberPerformance,
      sabhaPerformance,
      monthlyTrend,
      followUpNeeded: ctx.members.filter(
        (m) => m.status === 'ACTIVE' && m.consecutiveAbsences >= 2
      ),
    };
  }

  private buildWarningsFromContext(
    ctx: Awaited<ReturnType<SupabaseKaryakarRepository['loadTeamContext']>>
  ): KaryakarAbsenceWarningItem[] {
    const completed = ctx.events
      .filter((e) => e.status === 'COMPLETED')
      .sort((a, b) => b.sabhaDate.localeCompare(a.sabhaDate));

    const warnings: KaryakarAbsenceWarningItem[] = [];
    for (const m of ctx.members.filter((x) => x.status === 'ACTIVE')) {
      const attMap = new Map<string, AttendanceStatus>();
      for (const a of ctx.attendance) {
        if (a.member_id === m.id) attMap.set(a.sabha_event_id, a.status);
      }

      const metrics = computeMemberMetrics(
        m.joiningDate,
        m.status,
        completed.map((e) => ({ id: e.id, sabhaDate: e.sabhaDate, status: e.status })),
        attMap
      );

      if (metrics.consecutiveAbsences >= 1) {
        const eligible = completed.filter((e) => e.sabhaDate >= m.joiningDate);
        const lastPresent = eligible.find((e) => attMap.get(e.id) === 'PRESENT');
        warnings.push({
          memberId: m.id,
          fullName: m.fullName,
          consecutiveAbsences: metrics.consecutiveAbsences,
          lastPresentDate: lastPresent?.sabhaDate ?? null,
          mostRecentEligibleDate: eligible[0]?.sabhaDate ?? null,
          warningLevel: metrics.consecutiveAbsences >= 3 ? 'CRITICAL' : 'WATCH',
        });
      }
    }

    return warnings.sort((a, b) => b.consecutiveAbsences - a.consecutiveAbsences);
  }

  async getDashboard(mandalId: string, karyakarUserId: string): Promise<KaryakarDashboardData> {
    void syncMandalSabhaSchedule(this.admin, mandalId).catch(() => undefined);
    const cacheKey = `kdash:${mandalId}:${karyakarUserId}`;
    const cached = karyakarReadCache.get(cacheKey) as KaryakarDashboardData | undefined;
    if (cached) return cached;

    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    const history = this.buildHistoryFromContext(ctx);
    const perf = this.buildPerformanceFromContext(ctx);
    const warnings = this.buildWarningsFromContext(ctx);

    const activeMembers = ctx.members.filter((m) => m.status === 'ACTIVE');
    const latestCompleted = history.find((h) => h.status === 'COMPLETED') ?? null;
    const openSabha = ctx.events.find((e) => e.status === 'OPEN');
    const openAtt = openSabha ? history.find((h) => h.sabhaEventId === openSabha.id) : null;

    const result: KaryakarDashboardData = {
      stats: {
        assignedActiveMembers: activeMembers.length,
        latestSabhaDate: latestCompleted?.sabhaDate ?? null,
        latestTeamAttendancePercentage: latestCompleted?.attendancePercentage ?? null,
        membersWithAbsenceWarnings: warnings.length,
        pendingAttendanceCount: openAtt?.pendingCount ?? 0,
      },
      monthlyTrend: perf.monthlyTrend,
      recentSabhas: history.slice(0, 5),
      upcomingSabha:
        ctx.events.find((e) => e.status === 'OPEN') ??
        ctx.events.find((e) => e.status === 'SCHEDULED') ??
        null,
    };
    karyakarReadCache.set(cacheKey, result, 20_000);
    return result;
  }

  async listAssignedMembers(
    mandalId: string,
    karyakarUserId: string,
    search?: string
  ): Promise<MandalMemberItem[]> {
    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    if (!search?.trim()) return ctx.members;
    const term = search.trim().toLowerCase();
    return ctx.members.filter(
      (m) =>
        m.id.toLowerCase().includes(term) ||
        m.fullName.toLowerCase().includes(term) ||
        (m.phone ?? '').toLowerCase().includes(term)
    );
  }

  async getAssignedMemberProfile(
    mandalId: string,
    karyakarUserId: string,
    memberId: string
  ): Promise<KaryakarMemberProfileData | null> {
    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    const member = ctx.members.find((m) => m.id === memberId);
    if (!member) return null;

    // Determine when this member was assigned to this Karyakar to avoid exposing prior team's private records
    const { data: assignRows } = await this.admin
      .from('member_assignment_history')
      .select('new_karyakar_id, created_at')
      .eq('mandal_id', mandalId)
      .eq('member_id', memberId)
      .eq('new_karyakar_id', karyakarUserId)
      .order('created_at', { ascending: false })
      .limit(1);

    const assignedSinceDate = assignRows?.[0]?.created_at
      ? String(assignRows[0].created_at).slice(0, 10)
      : member.joiningDate;

    const attMap = new Map<string, AttendanceStatus>();
    const attendanceHistory = ctx.attendance
      .filter((a) => a.member_id === memberId)
      .filter((a) => {
        const ev = ctx.events.find((e) => e.id === a.sabha_event_id);
        return ev && (ev.sabhaDate >= assignedSinceDate || a.marked_by === karyakarUserId);
      })
      .map((a) => {
        attMap.set(a.sabha_event_id, a.status);
        const ev = ctx.events.find((e) => e.id === a.sabha_event_id)!;
        return {
          attendanceId: a.id,
          sabhaEventId: a.sabha_event_id,
          sabhaTitle: ev.title,
          sabhaDate: ev.sabhaDate,
          sabhaStatus: ev.status,
          status: a.status,
          markedAt: a.marked_at,
        };
      });

    const metrics = computeMemberMetrics(
      member.joiningDate > assignedSinceDate ? member.joiningDate : assignedSinceDate,
      member.status,
      ctx.events.map((e) => ({ id: e.id, sabhaDate: e.sabhaDate, status: e.status })),
      attMap
    );

    return {
      member,
      attendancePercentage: metrics.attendancePercentage,
      eligibleCompletedCount: metrics.eligibleCompletedCount,
      presentCount: metrics.presentCount,
      attendanceHistory,
    };
  }

  async createAssignedMember(
    mandalId: string,
    karyakarUserId: string,
    input: {
      fullName: string;
      phone?: string;
      email?: string;
      address?: string;
      joiningDate: string;
    }
  ): Promise<MandalMemberItem> {
    const { data, error } = await this.admin
      .from('members')
      .insert({
        mandal_id: mandalId,
        full_name: input.fullName,
        phone: input.phone ?? null,
        email: input.email || null,
        address: input.address ?? null,
        joining_date: input.joiningDate,
        assigned_karyakar_id: karyakarUserId,
        status: 'ACTIVE',
        created_by: karyakarUserId,
      })
      .select('id')
      .single();

    if (error || !data) {
      throw new AppError(500, 'MEMBER_CREATE_FAILED', error?.message ?? 'Failed to add member');
    }

    await this.admin.from('member_assignment_history').insert({
      mandal_id: mandalId,
      member_id: data.id,
      previous_karyakar_id: null,
      new_karyakar_id: karyakarUserId,
      transferred_by: karyakarUserId,
      reason: 'Added by Sampark Karyakar',
    });

    await this.admin.from('audit_logs').insert({
      mandal_id: mandalId,
      actor_user_id: karyakarUserId,
      action: 'MEMBER_CREATED',
      entity_type: 'MEMBER',
      entity_id: data.id,
    });
    invalidateKaryakarTeamCache(mandalId, karyakarUserId);

    const list = await this.listAssignedMembers(mandalId, karyakarUserId);
    return list.find((m) => m.id === data.id)!;
  }

  async updateAssignedMember(
    mandalId: string,
    karyakarUserId: string,
    memberId: string,
    input: { fullName?: string; phone?: string | null; email?: string | null; address?: string | null }
  ): Promise<MandalMemberItem> {
    const patch: Record<string, unknown> = {};
    if (input.fullName !== undefined) patch.full_name = input.fullName;
    if (input.phone !== undefined) patch.phone = input.phone;
    if (input.email !== undefined) patch.email = input.email || null;
    if (input.address !== undefined) patch.address = input.address;

    const { data, error } = await this.admin
      .from('members')
      .update(patch)
      .eq('mandal_id', mandalId)
      .eq('id', memberId)
      .eq('assigned_karyakar_id', karyakarUserId)
      .select('id')
      .maybeSingle();

    if (error) throw new AppError(500, 'MEMBER_UPDATE_FAILED', 'Failed to update member');
    if (!data) throw new AppError(403, 'TEAM_ACCESS_DENIED', 'Member is not in your assigned team');
    invalidateKaryakarTeamCache(mandalId, karyakarUserId);

    const list = await this.listAssignedMembers(mandalId, karyakarUserId);
    return list.find((m) => m.id === memberId)!;
  }

  async listSabhaEvents(mandalId: string): Promise<MandalSabhaEventItem[]> {
    await syncMandalSabhaSchedule(this.admin, mandalId);
    const { data, error } = await this.admin
      .from('sabha_events')
      .select('*')
      .eq('mandal_id', mandalId)
      .order('sabha_date', { ascending: false });

    if (error) throw new AppError(500, 'SABHA_LIST_FAILED', 'Failed to list Sabha events');

    return (data ?? []).map((ev) => ({
      id: ev.id,
      mandalId: ev.mandal_id,
      title: ev.title,
      sabhaDate: ev.sabha_date,
      startTime: String(ev.start_time).slice(0, 5),
      endTime: ev.end_time ? String(ev.end_time).slice(0, 5) : null,
      timezone: 'Asia/Kolkata',
      status: ev.status,
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      visitorCount: 0,
      finalizedAt: ev.finalized_at ?? null,
      createdAt: ev.created_at,
    }));
  }

  async getSabhaAttendance(
    mandalId: string,
    karyakarUserId: string,
    sabhaEventId: string
  ): Promise<KaryakarSabhaAttendanceData> {
    await syncMandalSabhaSchedule(this.admin, mandalId);
    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    const sabha = ctx.events.find((e) => e.id === sabhaEventId);
    if (!sabha) {
      throw new AppError(404, 'SABHA_NOT_FOUND', 'Sabha event not found in this Mandal');
    }

    const attByMember = new Map(
      ctx.attendance
        .filter((a) => a.sabha_event_id === sabhaEventId)
        .map((a) => [a.member_id, a])
    );

    const eligible = ctx.members.filter(
      (m) => m.status === 'ACTIVE' && m.joiningDate <= sabha.sabhaDate
    );

    const rows = eligible.map((m) => {
      const att = attByMember.get(m.id);
      return {
        memberId: m.id,
        memberName: m.fullName,
        phone: m.phone,
        joiningDate: m.joiningDate,
        status: att?.status ?? ('PENDING' as AttendanceStatus),
        updatedAt: att?.updated_at ?? null,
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
    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    const sabha = ctx.events.find((e) => e.id === sabhaEventId);
    if (!sabha) {
      throw new AppError(404, 'SABHA_NOT_FOUND', 'Sabha event not found in this Mandal');
    }
    if (sabha.status !== 'OPEN') {
      throw new AppError(
        409,
        'SABHA_NOT_OPEN',
        `Attendance can only be marked when Sabha is OPEN (current status: ${sabha.status})`
      );
    }

    const eligibleById = new Map(
      ctx.members
        .filter((m) => m.status === 'ACTIVE' && m.joiningDate <= sabha.sabhaDate)
        .map((m) => [m.id, m])
    );

    const existingByMember = new Map(
      ctx.attendance
        .filter((a) => a.sabha_event_id === sabhaEventId)
        .map((a) => [a.member_id, a])
    );

    for (const rec of records) {
      if (!eligibleById.has(rec.memberId)) {
        throw new AppError(
          403,
          'TEAM_ACCESS_DENIED',
          'You can only mark attendance for active members currently assigned to your team'
        );
      }
      if (rec.expectedUpdatedAt !== undefined) {
        const existing = existingByMember.get(rec.memberId);
        const currentUpdatedAt = existing?.updated_at ?? null;
        if (currentUpdatedAt !== rec.expectedUpdatedAt) {
          throw new AppError(
            409,
            'CONCURRENT_MODIFICATION',
            'Attendance record was modified by another user; please refresh and retry'
          );
        }
      }
    }

    const now = new Date().toISOString();
    const upsertRows = records.map((r) => ({
      mandal_id: mandalId,
      sabha_event_id: sabhaEventId,
      member_id: r.memberId,
      status: r.status,
      marked_by: karyakarUserId,
      marked_at: now,
      updated_by: karyakarUserId,
    }));

    const { error } = await this.admin
      .from('attendance')
      .upsert(upsertRows, { onConflict: 'sabha_event_id,member_id' });

    if (error) {
      throw new AppError(500, 'ATTENDANCE_SAVE_FAILED', 'Failed to save attendance');
    }

    await this.admin.from('audit_logs').insert({
      mandal_id: mandalId,
      actor_user_id: karyakarUserId,
      action: 'KARYAKAR_ATTENDANCE_MARKED',
      entity_type: 'ATTENDANCE',
      entity_id: sabhaEventId,
      metadata: { count: records.length },
    });
    invalidateKaryakarTeamCache(mandalId, karyakarUserId);

    return this.getSabhaAttendance(mandalId, karyakarUserId, sabhaEventId);
  }

  async getHistory(mandalId: string, karyakarUserId: string): Promise<KaryakarHistoryItem[]> {
    const cacheKey = `khist:${mandalId}:${karyakarUserId}`;
    const cached = karyakarReadCache.get(cacheKey) as KaryakarHistoryItem[] | undefined;
    if (cached) return cached;

    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    const result = this.buildHistoryFromContext(ctx);
    karyakarReadCache.set(cacheKey, result, 20_000);
    return result;
  }

  async getPerformance(
    mandalId: string,
    karyakarUserId: string
  ): Promise<KaryakarPerformanceData> {
    const cacheKey = `kperf:${mandalId}:${karyakarUserId}`;
    const cached = karyakarReadCache.get(cacheKey) as KaryakarPerformanceData | undefined;
    if (cached) return cached;

    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    const result = this.buildPerformanceFromContext(ctx);
    karyakarReadCache.set(cacheKey, result, 20_000);
    return result;
  }

  async getAbsenceWarnings(
    mandalId: string,
    karyakarUserId: string
  ): Promise<KaryakarAbsenceWarningItem[]> {
    const cacheKey = `kwarn:${mandalId}:${karyakarUserId}`;
    const cached = karyakarReadCache.get(cacheKey) as KaryakarAbsenceWarningItem[] | undefined;
    if (cached) return cached;

    const ctx = await this.loadTeamContext(mandalId, karyakarUserId);
    const result = this.buildWarningsFromContext(ctx);
    karyakarReadCache.set(cacheKey, result, 20_000);
    return result;
  }
}
