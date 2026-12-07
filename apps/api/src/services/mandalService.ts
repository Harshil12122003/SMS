import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AttendanceStatus,
  MandalDashboardData,
  MandalKaryakarItem,
  MandalMemberItem,
  MandalReportsData,
  MandalSabhaEventItem,
  MandalSettingsData,
  MandalVisitorRecord,
  MemberProfileData,
  MembershipStatus,
  KaryakarProfileData,
  PlatformActivityLogItem,
  SabhaAttendanceDetail,
  SabhaStatus,
} from '@baps-sabha/shared';
import { AppError } from '../middleware/errorHandler.js';
import {
  computeMemberMetrics,
  computeTeamMetrics,
  type EngineAttendanceRecord,
  type EngineSabhaEvent,
} from './attendanceEngine.js';
import { invalidateUserAuthCache } from './authService.js';
import { TtlCache } from '../lib/ttlCache.js';
import { addMinutesToHhMm, syncMandalSabhaSchedule } from './sabhaScheduler.js';

const mandalReadCache = new TtlCache<unknown>(500);

export function invalidateMandalReadCache(mandalId: string): void {
  // TtlCache keys are prefixed by mandalId; clear entries for this tenant
  mandalReadCache.delete(`mcore:${mandalId}`);
  mandalReadCache.delete(`dash:${mandalId}`);
  mandalReadCache.delete(`reports:${mandalId}`);
  mandalReadCache.delete(`karyakars:${mandalId}`);
  mandalReadCache.delete(`sabhas:${mandalId}`);
  mandalReadCache.delete(`visitors:${mandalId}`);
  mandalReadCache.delete(`settings:${mandalId}`);
}

export interface ListMandalMembersParams {
  search?: string;
  status?: 'ACTIVE' | 'DEACTIVATED';
  karyakarId?: string;
  unassignedOnly?: boolean;
  page: number;
  pageSize: number;
}

export interface MandalRepository {
  getDashboard(mandalId: string): Promise<MandalDashboardData>;
  listMembers(
    mandalId: string,
    params: ListMandalMembersParams
  ): Promise<{ items: MandalMemberItem[]; total: number; page: number; pageSize: number }>;
  getMemberProfile(mandalId: string, memberId: string): Promise<MemberProfileData | null>;
  createMember(
    mandalId: string,
    actorUserId: string,
    input: {
      id?: string;
      fullName: string;
      phone?: string;
      email?: string;
      address?: string;
      joiningDate: string;
      assignedKaryakarId?: string;
    }
  ): Promise<MandalMemberItem>;
  updateMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    input: {
      fullName?: string;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      joiningDate?: string;
    }
  ): Promise<MandalMemberItem>;
  transferMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    newKaryakarId: string | null,
    reason?: string
  ): Promise<MandalMemberItem>;
  reactivateMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    reason: string
  ): Promise<MandalMemberItem>;

  listKaryakars(mandalId: string): Promise<MandalKaryakarItem[]>;
  getKaryakarProfile(mandalId: string, karyakarUserId: string): Promise<KaryakarProfileData | null>;
  createKaryakar(
    mandalId: string,
    actorUserId: string,
    input: { fullName: string; email: string; phone?: string; password?: string }
  ): Promise<MandalKaryakarItem>;
  updateKaryakar(
    mandalId: string,
    actorUserId: string,
    karyakarUserId: string,
    input: { fullName?: string; phone?: string | null }
  ): Promise<MandalKaryakarItem>;
  setKaryakarStatus(
    mandalId: string,
    actorUserId: string,
    karyakarUserId: string,
    status: MembershipStatus
  ): Promise<MandalKaryakarItem>;

  listSabhaEvents(mandalId: string): Promise<MandalSabhaEventItem[]>;
  createSabhaEvent(
    mandalId: string,
    actorUserId: string,
    input: { title: string; sabhaDate: string; startTime: string; endTime?: string }
  ): Promise<MandalSabhaEventItem>;
  updateSabhaEvent(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    input: { title?: string; sabhaDate?: string; startTime?: string; endTime?: string }
  ): Promise<MandalSabhaEventItem>;
  changeSabhaStatus(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    targetStatus: SabhaStatus
  ): Promise<MandalSabhaEventItem>;

  getSabhaAttendance(mandalId: string, sabhaEventId: string): Promise<SabhaAttendanceDetail>;
  updateSabhaAttendance(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    records: { memberId: string; status: AttendanceStatus }[],
    correctionReason?: string
  ): Promise<SabhaAttendanceDetail>;

  listVisitors(mandalId: string): Promise<MandalVisitorRecord[]>;
  upsertVisitors(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    visitorCount: number,
    notes?: string
  ): Promise<MandalVisitorRecord>;

  getReports(mandalId: string): Promise<MandalReportsData>;
  listAuditLogs(mandalId: string, limit?: number): Promise<PlatformActivityLogItem[]>;
  getSettings(mandalId: string): Promise<MandalSettingsData>;
  updateSettings(
    mandalId: string,
    actorUserId: string,
    input: {
      sabhaWeekday: number;
      sabhaStartTime: string;
      sabhaEndTime?: string;
      timezone: 'Asia/Kolkata';
    }
  ): Promise<MandalSettingsData>;
}

export class SupabaseMandalRepository implements MandalRepository {
  constructor(private readonly admin: SupabaseClient) {}

  private async writeAudit(entry: {
    mandalId: string;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.admin.from('audit_logs').insert({
      mandal_id: entry.mandalId,
      actor_user_id: entry.actorUserId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
    });
  }

  private async fetchAllAttendance(mandalId: string) {
    const allRows: {
      id: string;
      sabha_event_id: string;
      member_id: string;
      status: AttendanceStatus;
      marked_at: string | null;
    }[] = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await this.admin
        .from('attendance')
        .select('id, sabha_event_id, member_id, status, marked_at')
        .eq('mandal_id', mandalId)
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) {
        throw new AppError(500, 'ATTENDANCE_LOAD_FAILED', 'Failed to load attendance');
      }
      const batch = (data ?? []) as {
        id: string;
        sabha_event_id: string;
        member_id: string;
        status: AttendanceStatus;
        marked_at: string | null;
      }[];
      allRows.push(...batch);
      if (batch.length < pageSize) break;
      from += pageSize;
    }
    return allRows;
  }

  private async loadMandalCore(mandalId: string) {
    const cacheKey = `mcore:${mandalId}`;
    const cached = mandalReadCache.get(cacheKey) as
      | {
          karyakarMap: Map<
            string,
            { membershipId: string; userId: string; fullName: string; email: string; phone: string | null; status: MembershipStatus; createdAt: string }
          >;
          members: MandalMemberItem[];
          events: MandalSabhaEventItem[];
          attendance: {
            id: string;
            sabha_event_id: string;
            member_id: string;
            status: AttendanceStatus;
            marked_at: string | null;
          }[];
          visitors: {
            id: string;
            sabha_event_id: string;
            visitor_count: number;
            notes: string | null;
            updated_at: string;
          }[];
        }
      | undefined;
    if (cached) return cached;

    const [{ data: members }, { data: memberships }, { data: events }, attendance, { data: visitors }] =
      await Promise.all([
        this.admin
          .from('members')
          .select(
            'id, mandal_id, full_name, phone, email, address, joining_date, assigned_karyakar_id, status, deactivated_at, deactivation_reason, consecutive_absences, created_at, updated_at'
          )
          .eq('mandal_id', mandalId)
          .order('full_name', { ascending: true })
          .range(0, 4999),
        this.admin
          .from('user_mandal_memberships')
          .select('id, user_id, role, status, created_at, users!user_mandal_memberships_user_id_fkey!inner(id, full_name, email, phone)')
          .eq('mandal_id', mandalId)
          .eq('role', 'SAMPARK_KARYAKAR'),
        this.admin
          .from('sabha_events')
          .select('id, mandal_id, title, sabha_date, start_time, end_time, status, finalized_at, created_at')
          .eq('mandal_id', mandalId)
          .order('sabha_date', { ascending: false })
          .range(0, 999),
        this.fetchAllAttendance(mandalId),
        this.admin
          .from('sabha_visitors')
          .select('id, sabha_event_id, visitor_count, notes, updated_at')
          .eq('mandal_id', mandalId)
          .range(0, 999),
      ]);

    const karyakarMap = new Map<
      string,
      { membershipId: string; userId: string; fullName: string; email: string; phone: string | null; status: MembershipStatus; createdAt: string }
    >();
    for (const row of memberships ?? []) {
      const u = Array.isArray(row.users) ? row.users[0] : row.users;
      karyakarMap.set(row.user_id, {
        membershipId: row.id,
        userId: row.user_id,
        fullName: u.full_name,
        email: u.email,
        phone: u.phone ?? null,
        status: row.status as MembershipStatus,
        createdAt: row.created_at,
      });
    }

    const mappedMembers: MandalMemberItem[] = (members ?? []).map((m) => {
      const k = m.assigned_karyakar_id ? karyakarMap.get(m.assigned_karyakar_id) : undefined;
      return {
        id: m.id,
        mandalId: m.mandal_id,
        fullName: m.full_name,
        phone: m.phone ?? null,
        email: m.email ?? null,
        address: m.address ?? null,
        joiningDate: m.joining_date,
        assignedKaryakarId: m.assigned_karyakar_id ?? null,
        assignedKaryakarName: k?.fullName ?? null,
        assignedKaryakarActive: k ? k.status === 'ACTIVE' : false,
        status: m.status,
        deactivatedAt: m.deactivated_at ?? null,
        deactivationReason: m.deactivation_reason ?? null,
        consecutiveAbsences: m.consecutive_absences ?? 0,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      };
    });

    const visitorByEvent = new Map<string, number>();
    for (const v of visitors ?? []) {
      visitorByEvent.set(v.sabha_event_id, v.visitor_count);
    }

    const attRows = attendance ?? [];
    const attCountsByEvent = new Map<string, { present: number; absent: number; pending: number }>();
    for (const a of attRows) {
      let counts = attCountsByEvent.get(a.sabha_event_id);
      if (!counts) {
        counts = { present: 0, absent: 0, pending: 0 };
        attCountsByEvent.set(a.sabha_event_id, counts);
      }
      if (a.status === 'PRESENT') counts.present += 1;
      else if (a.status === 'ABSENT') counts.absent += 1;
      else counts.pending += 1;
    }

    const mappedEvents: MandalSabhaEventItem[] = (events ?? []).map((ev) => {
      const counts = attCountsByEvent.get(ev.id) ?? { present: 0, absent: 0, pending: 0 };
      return {
        id: ev.id,
        mandalId: ev.mandal_id,
        title: ev.title,
        sabhaDate: ev.sabha_date,
        startTime: String(ev.start_time).slice(0, 5),
        endTime: ev.end_time ? String(ev.end_time).slice(0, 5) : null,
        timezone: 'Asia/Kolkata',
        status: ev.status,
        presentCount: counts.present,
        absentCount: counts.absent,
        pendingCount: counts.pending,
        visitorCount: visitorByEvent.get(ev.id) ?? 0,
        finalizedAt: ev.finalized_at ?? null,
        createdAt: ev.created_at,
      };
    });

    const core = {
      karyakarMap,
      members: mappedMembers,
      events: mappedEvents,
      attendance: attRows as {
        id: string;
        sabha_event_id: string;
        member_id: string;
        status: AttendanceStatus;
        marked_at: string | null;
      }[],
      visitors: visitors ?? [],
    };
    mandalReadCache.set(cacheKey, core, 25_000);
    return core;
  }

  async recalculateAndApplyAutoDeactivation(
    mandalId: string,
    actorUserId: string | null,
    triggerSabhaEventId: string | null
  ): Promise<void> {
    const core = await this.loadMandalCore(mandalId);
    const engineEvents: EngineSabhaEvent[] = core.events.map((e) => ({
      id: e.id,
      sabhaDate: e.sabhaDate,
      status: e.status,
      createdAt: e.createdAt,
    }));

    const updatePromises: PromiseLike<unknown>[] = [];

    for (const member of core.members) {
      const attMap = new Map<string, AttendanceStatus>();
      for (const a of core.attendance) {
        if (a.member_id === member.id) {
          attMap.set(a.sabha_event_id, a.status);
        }
      }

      const metrics = computeMemberMetrics(
        member.joiningDate,
        member.status,
        engineEvents,
        attMap
      );

      if (metrics.shouldAutoDeactivate) {
        const reason = 'Automatic deactivation after 4 consecutive eligible Sabha absences';
        updatePromises.push(
          this.admin
            .from('members')
            .update({
              status: 'DEACTIVATED',
              deactivated_at: new Date().toISOString(),
              deactivation_reason: reason,
              consecutive_absences: metrics.consecutiveAbsences,
            })
            .eq('mandal_id', mandalId)
            .eq('id', member.id)
            .eq('status', 'ACTIVE'),
          this.admin.from('member_status_history').insert({
            mandal_id: mandalId,
            member_id: member.id,
            previous_status: 'ACTIVE',
            new_status: 'DEACTIVATED',
            reason,
            triggered_by_type: 'SYSTEM_AUTO',
            triggered_by_user_id: actorUserId,
            sabha_event_id: triggerSabhaEventId,
          }),
          this.writeAudit({
            mandalId,
            actorUserId,
            action: 'MEMBER_AUTO_DEACTIVATED',
            entityType: 'MEMBER',
            entityId: member.id,
            metadata: { consecutiveAbsences: metrics.consecutiveAbsences, sabhaEventId: triggerSabhaEventId },
          })
        );
      } else if (metrics.consecutiveAbsences !== member.consecutiveAbsences) {
        updatePromises.push(
          this.admin
            .from('members')
            .update({ consecutive_absences: metrics.consecutiveAbsences })
            .eq('mandal_id', mandalId)
            .eq('id', member.id)
        );
      }
    }

    if (updatePromises.length > 0) {
      await Promise.all(updatePromises);
    }
  }

  async getDashboard(mandalId: string): Promise<MandalDashboardData> {
    void syncMandalSabhaSchedule(this.admin, mandalId).catch(() => undefined);
    const cacheKey = `dash:${mandalId}`;
    const cached = mandalReadCache.get(cacheKey) as MandalDashboardData | undefined;
    if (cached) return cached;

    const [core, recentLogs] = await Promise.all([
      this.loadMandalCore(mandalId),
      this.listAuditLogs(mandalId, 8),
    ]);
    const reports = this.buildReportsFromCore(core);

    const completed = core.events.filter((e) => e.status === 'COMPLETED');
    const latestCompleted = completed[0] ?? null;
    const latestPct = latestCompleted
      ? latestCompleted.presentCount + latestCompleted.absentCount > 0
        ? Math.round(
            (latestCompleted.presentCount /
              (latestCompleted.presentCount + latestCompleted.absentCount)) *
              1000
          ) / 10
        : 0
      : null;

    const unassigned = core.members.filter(
      (m) => m.status === 'ACTIVE' && (!m.assignedKaryakarId || !m.assignedKaryakarActive)
    );
    const warnings = core.members.filter(
      (m) => m.status === 'ACTIVE' && m.consecutiveAbsences >= 2
    );

    const result: MandalDashboardData = {
      stats: {
        activeMembers: core.members.filter((m) => m.status === 'ACTIVE').length,
        inactiveMembers: core.members.filter((m) => m.status === 'DEACTIVATED').length,
        activeKaryakars: [...core.karyakarMap.values()].filter((k) => k.status === 'ACTIVE').length,
        latestSabhaDate: latestCompleted?.sabhaDate ?? null,
        latestSabhaAttendancePercentage: latestPct,
        membersWithAbsenceWarnings: warnings.length,
        unassignedMembersCount: unassigned.length,
      },
      monthlyTrend: reports.monthlyTrends.map((t) => ({
        month: t.month,
        attendancePercentage: t.attendancePercentage,
      })),
      absenceWarnings: warnings,
      unassignedMembers: unassigned,
      recentSabhas: core.events.slice(0, 5),
      recentActivities: recentLogs.map((l) => ({
        id: l.id,
        actorName: l.actorName,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        metadata: l.metadata,
        createdAt: l.createdAt,
      })),
    };
    mandalReadCache.set(cacheKey, result, 60_000);
    return result;
  }

  async listMembers(mandalId: string, params: ListMandalMembersParams) {
    // Fast DB-level paginated query when not filtering by inactive-karyakar reassignment
    if (!params.unassignedOnly) {
      let query = this.admin
        .from('members')
        .select('*', { count: 'exact' })
        .eq('mandal_id', mandalId)
        .order('full_name', { ascending: true });

      if (params.status) query = query.eq('status', params.status);
      if (params.karyakarId) query = query.eq('assigned_karyakar_id', params.karyakarId);
      if (params.search?.trim()) {
        const t = params.search.trim();
        query = query.or(`full_name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%`);
      }

      const from = (params.page - 1) * params.pageSize;
      const to = from + params.pageSize - 1;
      const [{ data: rows, count, error }, { data: memberships }] = await Promise.all([
        query.range(from, to),
        this.admin
          .from('user_mandal_memberships')
          .select('user_id, status, users!user_mandal_memberships_user_id_fkey!inner(full_name)')
          .eq('mandal_id', mandalId)
          .eq('role', 'SAMPARK_KARYAKAR'),
      ]);

      if (error) throw new AppError(500, 'MEMBER_LIST_FAILED', 'Failed to list members');

      const kMap = new Map<string, { fullName: string; active: boolean }>();
      for (const m of memberships ?? []) {
        const u = Array.isArray(m.users) ? m.users[0] : m.users;
        kMap.set(m.user_id, { fullName: u.full_name, active: m.status === 'ACTIVE' });
      }

      const items: MandalMemberItem[] = (rows ?? []).map((m) => {
        const k = m.assigned_karyakar_id ? kMap.get(m.assigned_karyakar_id) : undefined;
        return {
          id: m.id,
          mandalId: m.mandal_id,
          fullName: m.full_name,
          phone: m.phone ?? null,
          email: m.email ?? null,
          address: m.address ?? null,
          joiningDate: m.joining_date,
          assignedKaryakarId: m.assigned_karyakar_id ?? null,
          assignedKaryakarName: k?.fullName ?? null,
          assignedKaryakarActive: k?.active ?? false,
          status: m.status,
          deactivatedAt: m.deactivated_at ?? null,
          deactivationReason: m.deactivation_reason ?? null,
          consecutiveAbsences: m.consecutive_absences ?? 0,
          createdAt: m.created_at,
          updatedAt: m.updated_at,
        };
      });

      return { items, total: count ?? items.length, page: params.page, pageSize: params.pageSize };
    }

    const core = await this.loadMandalCore(mandalId);
    let filtered = core.members.filter((m) => !m.assignedKaryakarId || !m.assignedKaryakarActive);

    if (params.status) filtered = filtered.filter((m) => m.status === params.status);
    if (params.karyakarId) filtered = filtered.filter((m) => m.assignedKaryakarId === params.karyakarId);
    if (params.search?.trim()) {
      const term = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (m) =>
          m.id.toLowerCase().includes(term) ||
          m.fullName.toLowerCase().includes(term) ||
          (m.phone ?? '').toLowerCase().includes(term) ||
          (m.email ?? '').toLowerCase().includes(term)
      );
    }

    const total = filtered.length;
    const start = (params.page - 1) * params.pageSize;
    return {
      items: filtered.slice(start, start + params.pageSize),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  async getMemberProfile(mandalId: string, memberId: string): Promise<MemberProfileData | null> {
    const core = await this.loadMandalCore(mandalId);
    const member = core.members.find((m) => m.id === memberId);
    if (!member) return null;

    const [{ data: assignRows }, { data: statusRows }] = await Promise.all([
      this.admin
        .from('member_assignment_history')
        .select('*')
        .eq('mandal_id', mandalId)
        .eq('member_id', memberId)
        .order('created_at', { ascending: false }),
      this.admin
        .from('member_status_history')
        .select('*')
        .eq('mandal_id', mandalId)
        .eq('member_id', memberId)
        .order('created_at', { ascending: false }),
    ]);

    const attMap = new Map<string, AttendanceStatus>();
    const attHistory = core.attendance
      .filter((a) => a.member_id === memberId)
      .map((a) => {
        attMap.set(a.sabha_event_id, a.status);
        const ev = core.events.find((e) => e.id === a.sabha_event_id);
        return {
          attendanceId: a.id,
          sabhaEventId: a.sabha_event_id,
          sabhaTitle: ev?.title ?? 'Sabha',
          sabhaDate: ev?.sabhaDate ?? '',
          sabhaStatus: ev?.status ?? 'COMPLETED',
          status: a.status,
          markedAt: a.marked_at,
        };
      })
      .sort((a, b) => b.sabhaDate.localeCompare(a.sabhaDate));

    const metrics = computeMemberMetrics(
      member.joiningDate,
      member.status,
      core.events.map((e) => ({ id: e.id, sabhaDate: e.sabhaDate, status: e.status })),
      attMap
    );

    return {
      member,
      attendancePercentage: metrics.attendancePercentage,
      eligibleCompletedCount: metrics.eligibleCompletedCount,
      presentCount: metrics.presentCount,
      attendanceHistory: attHistory,
      assignmentHistory: (assignRows ?? []).map((r) => ({
        id: r.id,
        previousKaryakarId: r.previous_karyakar_id ?? null,
        previousKaryakarName: r.previous_karyakar_id
          ? core.karyakarMap.get(r.previous_karyakar_id)?.fullName ?? null
          : null,
        newKaryakarId: r.new_karyakar_id ?? null,
        newKaryakarName: r.new_karyakar_id
          ? core.karyakarMap.get(r.new_karyakar_id)?.fullName ?? null
          : null,
        reason: r.reason ?? null,
        createdAt: r.created_at,
      })),
      statusHistory: (statusRows ?? []).map((r) => ({
        id: r.id,
        previousStatus: r.previous_status,
        newStatus: r.new_status,
        reason: r.reason,
        triggeredByType: r.triggered_by_type,
        sabhaEventId: r.sabha_event_id ?? null,
        createdAt: r.created_at,
      })),
    };
  }

  async createMember(
    mandalId: string,
    actorUserId: string,
    input: {
      id?: string;
      fullName: string;
      phone?: string;
      email?: string;
      address?: string;
      joiningDate: string;
      assignedKaryakarId?: string;
    }
  ): Promise<MandalMemberItem> {
    if (input.assignedKaryakarId) {
      const { data: validK } = await this.admin
        .from('user_mandal_memberships')
        .select('id')
        .eq('mandal_id', mandalId)
        .eq('user_id', input.assignedKaryakarId)
        .eq('role', 'SAMPARK_KARYAKAR')
        .eq('status', 'ACTIVE')
        .maybeSingle();

      if (!validK) {
        throw new AppError(
          400,
          'INVALID_KARYAKAR',
          'Assigned Karyakar must be an ACTIVE SAMPARK_KARYAKAR in this Mandal'
        );
      }
    }

    const insertRow: Record<string, unknown> = {
      mandal_id: mandalId,
      full_name: input.fullName,
      phone: input.phone ?? null,
      email: input.email || null,
      address: input.address ?? null,
      joining_date: input.joiningDate,
      assigned_karyakar_id: input.assignedKaryakarId ?? null,
      status: 'ACTIVE',
      created_by: actorUserId,
    };
    if (input.id) insertRow.id = input.id;

    const { data, error } = await this.admin
      .from('members')
      .insert(insertRow)
      .select('id')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new AppError(409, 'DUPLICATE_MEMBER_ID', 'Member ID already exists');
      }
      throw new AppError(500, 'MEMBER_CREATE_FAILED', error?.message ?? 'Failed to create member');
    }

    if (input.assignedKaryakarId) {
      await this.admin.from('member_assignment_history').insert({
        mandal_id: mandalId,
        member_id: data.id,
        previous_karyakar_id: null,
        new_karyakar_id: input.assignedKaryakarId,
        transferred_by: actorUserId,
        reason: 'Initial assignment on member registration',
      });
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'MEMBER_CREATED',
      entityType: 'MEMBER',
      entityId: data.id,
    });
    invalidateMandalReadCache(mandalId);

    const profile = await this.getMemberProfile(mandalId, data.id);
    return profile!.member;
  }

  async updateMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    input: {
      fullName?: string;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      joiningDate?: string;
    }
  ): Promise<MandalMemberItem> {
    const patch: Record<string, unknown> = {};
    if (input.fullName !== undefined) patch.full_name = input.fullName;
    if (input.phone !== undefined) patch.phone = input.phone;
    if (input.email !== undefined) patch.email = input.email || null;
    if (input.address !== undefined) patch.address = input.address;
    if (input.joiningDate !== undefined) patch.joining_date = input.joiningDate;

    const { data, error } = await this.admin
      .from('members')
      .update(patch)
      .eq('mandal_id', mandalId)
      .eq('id', memberId)
      .select('id')
      .maybeSingle();

    if (error) throw new AppError(500, 'MEMBER_UPDATE_FAILED', 'Failed to update member');
    if (!data) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this Mandal');

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'MEMBER_UPDATED',
      entityType: 'MEMBER',
      entityId: memberId,
      metadata: { fields: Object.keys(patch) },
    });
    invalidateMandalReadCache(mandalId);

    const profile = await this.getMemberProfile(mandalId, memberId);
    return profile!.member;
  }

  async transferMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    newKaryakarId: string | null,
    reason?: string
  ): Promise<MandalMemberItem> {
    const existing = await this.getMemberProfile(mandalId, memberId);
    if (!existing) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this Mandal');

    if (newKaryakarId) {
      const { data: validK } = await this.admin
        .from('user_mandal_memberships')
        .select('id')
        .eq('mandal_id', mandalId)
        .eq('user_id', newKaryakarId)
        .eq('role', 'SAMPARK_KARYAKAR')
        .eq('status', 'ACTIVE')
        .maybeSingle();

      if (!validK) {
        throw new AppError(
          400,
          'INVALID_KARYAKAR',
          'Target Karyakar must be an ACTIVE SAMPARK_KARYAKAR in this Mandal'
        );
      }
    }

    const { error } = await this.admin
      .from('members')
      .update({ assigned_karyakar_id: newKaryakarId })
      .eq('mandal_id', mandalId)
      .eq('id', memberId);

    if (error) throw new AppError(500, 'TRANSFER_FAILED', 'Failed to transfer member');

    await this.admin.from('member_assignment_history').insert({
      mandal_id: mandalId,
      member_id: memberId,
      previous_karyakar_id: existing.member.assignedKaryakarId,
      new_karyakar_id: newKaryakarId,
      transferred_by: actorUserId,
      reason: reason ?? null,
    });

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'MEMBER_TRANSFERRED',
      entityType: 'MEMBER',
      entityId: memberId,
      metadata: {
        previousKaryakarId: existing.member.assignedKaryakarId,
        newKaryakarId,
      },
    });
    invalidateMandalReadCache(mandalId);

    const updated = await this.getMemberProfile(mandalId, memberId);
    return updated!.member;
  }

  async reactivateMember(
    mandalId: string,
    actorUserId: string,
    memberId: string,
    reason: string
  ): Promise<MandalMemberItem> {
    const existing = await this.getMemberProfile(mandalId, memberId);
    if (!existing) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this Mandal');
    if (existing.member.status === 'ACTIVE') {
      throw new AppError(409, 'ALREADY_ACTIVE', 'Member is already ACTIVE');
    }

    const { error } = await this.admin
      .from('members')
      .update({
        status: 'ACTIVE',
        deactivated_at: null,
        deactivation_reason: null,
        consecutive_absences: 0,
      })
      .eq('mandal_id', mandalId)
      .eq('id', memberId);

    if (error) throw new AppError(500, 'REACTIVATE_FAILED', 'Failed to reactivate member');

    await this.admin.from('member_status_history').insert({
      mandal_id: mandalId,
      member_id: memberId,
      previous_status: 'DEACTIVATED',
      new_status: 'ACTIVE',
      reason,
      triggered_by_type: 'USER',
      triggered_by_user_id: actorUserId,
      sabha_event_id: null,
    });

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'MEMBER_REACTIVATED',
      entityType: 'MEMBER',
      entityId: memberId,
      metadata: { reason },
    });
    invalidateMandalReadCache(mandalId);

    const updated = await this.getMemberProfile(mandalId, memberId);
    return updated!.member;
  }

  async listKaryakars(mandalId: string): Promise<MandalKaryakarItem[]> {
    const cacheKey = `karyakars:${mandalId}`;
    const cached = mandalReadCache.get(cacheKey) as MandalKaryakarItem[] | undefined;
    if (cached) return cached;

    const core = await this.loadMandalCore(mandalId);
    const engineEvents: EngineSabhaEvent[] = core.events.map((e) => ({
      id: e.id,
      sabhaDate: e.sabhaDate,
      status: e.status,
    }));
    const engineAtt: EngineAttendanceRecord[] = core.attendance.map((a) => ({
      sabhaEventId: a.sabha_event_id,
      memberId: a.member_id,
      status: a.status,
    }));

    const result = [...core.karyakarMap.values()].map((k) => {
      const assigned = core.members.filter((m) => m.assignedKaryakarId === k.userId);
      const teamStats = computeTeamMetrics(
        assigned.map((m) => ({ id: m.id, joiningDate: m.joiningDate })),
        engineEvents,
        engineAtt
      );

      return {
        membershipId: k.membershipId,
        userId: k.userId,
        fullName: k.fullName,
        email: k.email,
        phone: k.phone,
        status: k.status,
        assignedMemberCount: assigned.length,
        teamAttendancePercentage: teamStats.attendancePercentage,
        createdAt: k.createdAt,
      };
    });
    mandalReadCache.set(cacheKey, result, 60_000);
    return result;
  }

  async getKaryakarProfile(
    mandalId: string,
    karyakarUserId: string
  ): Promise<KaryakarProfileData | null> {
    const karyakars = await this.listKaryakars(mandalId);
    const karyakar = karyakars.find((k) => k.userId === karyakarUserId);
    if (!karyakar) return null;

    const core = await this.loadMandalCore(mandalId);
    const members = core.members.filter((m) => m.assignedKaryakarId === karyakarUserId);
    const completed = core.events.filter((e) => e.status === 'COMPLETED');

    const teamHistory = completed.map((ev) => {
      const eligibleMembers = members.filter((m) => ev.sabhaDate >= m.joiningDate);
      const presentCount = eligibleMembers.filter((m) =>
        core.attendance.some(
          (a) =>
            a.sabha_event_id === ev.id && a.member_id === m.id && a.status === 'PRESENT'
        )
      ).length;
      const eligibleCount = eligibleMembers.length;
      const percentage =
        eligibleCount === 0 ? 0 : Math.round((presentCount / eligibleCount) * 1000) / 10;

      return {
        sabhaEventId: ev.id,
        title: ev.title,
        sabhaDate: ev.sabhaDate,
        presentCount,
        eligibleCount,
        percentage,
      };
    });

    return { karyakar, members, teamHistory };
  }

  async createKaryakar(
    mandalId: string,
    actorUserId: string,
    input: { fullName: string; email: string; phone?: string; password?: string }
  ): Promise<MandalKaryakarItem> {
    const email = input.email.trim().toLowerCase();
    const { data: existingUser } = await this.admin
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    let userId = existingUser?.id;
    if (!userId) {
      if (input.password && input.password.length >= 8) {
        const { data: createdAuth, error: createErr } =
          await this.admin.auth.admin.createUser({
            email,
            password: input.password,
            email_confirm: true,
            user_metadata: { full_name: input.fullName },
          });
        if (createErr || !createdAuth.user) {
          throw new AppError(502, 'KARYAKAR_CREATE_FAILED', createErr?.message ?? 'Create failed');
        }
        userId = createdAuth.user.id;
      } else {
        const { data: invited, error: invErr } = await this.admin.auth.admin.inviteUserByEmail(
          email,
          { data: { full_name: input.fullName } }
        );
        if (invErr || !invited.user) {
          throw new AppError(502, 'KARYAKAR_INVITE_FAILED', invErr?.message ?? 'Invite failed');
        }
        userId = invited.user.id;
      }
      await this.admin.from('users').insert({
        id: userId,
        email,
        full_name: input.fullName,
        phone: input.phone ?? null,
        is_active: true,
      });
    }

    const { error: memErr } = await this.admin.from('user_mandal_memberships').upsert(
      {
        user_id: userId,
        mandal_id: mandalId,
        role: 'SAMPARK_KARYAKAR',
        status: 'ACTIVE',
        created_by: actorUserId,
      },
      { onConflict: 'user_id,mandal_id' }
    );
    if (memErr) {
      throw new AppError(500, 'KARYAKAR_ASSIGN_FAILED', 'Failed to create Karyakar membership');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'KARYAKAR_CREATED',
      entityType: 'USER_MANDAL_MEMBERSHIP',
      entityId: userId,
    });
    invalidateUserAuthCache(userId);
    invalidateMandalReadCache(mandalId);

    const list = await this.listKaryakars(mandalId);
    return list.find((k) => k.userId === userId)!;
  }

  async updateKaryakar(
    mandalId: string,
    actorUserId: string,
    karyakarUserId: string,
    input: { fullName?: string; phone?: string | null }
  ): Promise<MandalKaryakarItem> {
    const { data: mem } = await this.admin
      .from('user_mandal_memberships')
      .select('id')
      .eq('mandal_id', mandalId)
      .eq('user_id', karyakarUserId)
      .eq('role', 'SAMPARK_KARYAKAR')
      .maybeSingle();

    if (!mem) throw new AppError(404, 'KARYAKAR_NOT_FOUND', 'Karyakar not found in this Mandal');

    const patch: Record<string, unknown> = {};
    if (input.fullName !== undefined) patch.full_name = input.fullName;
    if (input.phone !== undefined) patch.phone = input.phone;

    await this.admin.from('users').update(patch).eq('id', karyakarUserId);

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'KARYAKAR_UPDATED',
      entityType: 'USER',
      entityId: karyakarUserId,
    });
    invalidateMandalReadCache(mandalId);

    const list = await this.listKaryakars(mandalId);
    return list.find((k) => k.userId === karyakarUserId)!;
  }

  async setKaryakarStatus(
    mandalId: string,
    actorUserId: string,
    karyakarUserId: string,
    status: MembershipStatus
  ): Promise<MandalKaryakarItem> {
    const { data, error } = await this.admin
      .from('user_mandal_memberships')
      .update({ status })
      .eq('mandal_id', mandalId)
      .eq('user_id', karyakarUserId)
      .eq('role', 'SAMPARK_KARYAKAR')
      .select('id')
      .maybeSingle();

    if (error || !data) {
      throw new AppError(404, 'KARYAKAR_NOT_FOUND', 'Karyakar not found in this Mandal');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: `KARYAKAR_${status === 'ACTIVE' ? 'ACTIVATED' : 'DEACTIVATED'}`,
      entityType: 'USER_MANDAL_MEMBERSHIP',
      entityId: data.id,
    });
    invalidateUserAuthCache(karyakarUserId);
    invalidateMandalReadCache(mandalId);

    const list = await this.listKaryakars(mandalId);
    return list.find((k) => k.userId === karyakarUserId)!;
  }

  async listSabhaEvents(mandalId: string): Promise<MandalSabhaEventItem[]> {
    await syncMandalSabhaSchedule(this.admin, mandalId);
    const cacheKey = `sabhas:${mandalId}`;
    const cached = mandalReadCache.get(cacheKey) as MandalSabhaEventItem[] | undefined;
    if (cached) return cached;

    const [{ data: events, error: evErr }, { data: att }, { data: visitors }] = await Promise.all([
      this.admin
        .from('sabha_events')
        .select('*')
        .eq('mandal_id', mandalId)
        .order('sabha_date', { ascending: false }),
      this.admin.from('attendance').select('sabha_event_id, status').eq('mandal_id', mandalId),
      this.admin.from('sabha_visitors').select('sabha_event_id, visitor_count').eq('mandal_id', mandalId),
    ]);

    if (evErr) throw new AppError(500, 'SABHA_LIST_FAILED', 'Failed to list Sabha events');

    const visitorByEvent = new Map<string, number>();
    for (const v of visitors ?? []) visitorByEvent.set(v.sabha_event_id, v.visitor_count);

    const countsByEvent = new Map<string, { present: number; absent: number; pending: number }>();
    for (const a of att ?? []) {
      const c = countsByEvent.get(a.sabha_event_id) ?? { present: 0, absent: 0, pending: 0 };
      if (a.status === 'PRESENT') c.present += 1;
      else if (a.status === 'ABSENT') c.absent += 1;
      else c.pending += 1;
      countsByEvent.set(a.sabha_event_id, c);
    }

    const mapped: MandalSabhaEventItem[] = (events ?? []).map((ev) => {
      const c = countsByEvent.get(ev.id) ?? { present: 0, absent: 0, pending: 0 };
      return {
        id: ev.id,
        mandalId: ev.mandal_id,
        title: ev.title,
        sabhaDate: ev.sabha_date,
        startTime: String(ev.start_time).slice(0, 5),
        endTime: ev.end_time ? String(ev.end_time).slice(0, 5) : null,
        timezone: 'Asia/Kolkata',
        status: ev.status,
        presentCount: c.present,
        absentCount: c.absent,
        pendingCount: c.pending,
        visitorCount: visitorByEvent.get(ev.id) ?? 0,
        finalizedAt: ev.finalized_at ?? null,
        createdAt: ev.created_at,
      };
    });

    mandalReadCache.set(cacheKey, mapped, 20_000);
    return mapped;
  }

  async createSabhaEvent(
    mandalId: string,
    actorUserId: string,
    input: { title: string; sabhaDate: string; startTime: string; endTime?: string }
  ): Promise<MandalSabhaEventItem> {
    const { data: dup } = await this.admin
      .from('sabha_events')
      .select('id')
      .eq('mandal_id', mandalId)
      .eq('sabha_date', input.sabhaDate)
      .neq('status', 'CANCELLED')
      .maybeSingle();

    if (dup) {
      throw new AppError(
        409,
        'DUPLICATE_SABHA_EVENT',
        `An active Sabha event already exists for ${input.sabhaDate}`
      );
    }

    const endHhMm = input.endTime ?? addMinutesToHhMm(input.startTime, 120);
    const { data, error } = await this.admin
      .from('sabha_events')
      .insert({
        mandal_id: mandalId,
        title: input.title,
        sabha_date: input.sabhaDate,
        start_time: `${input.startTime}:00`,
        end_time: `${endHhMm}:00`,
        timezone: 'Asia/Kolkata',
        status: 'SCHEDULED',
        created_by: actorUserId,
      })
      .select('id')
      .single();

    if (error || !data) {
      throw new AppError(500, 'SABHA_CREATE_FAILED', 'Failed to create Sabha event');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'SABHA_CREATED',
      entityType: 'SABHA_EVENT',
      entityId: data.id,
      metadata: { sabhaDate: input.sabhaDate },
    });
    invalidateMandalReadCache(mandalId);

    const list = await this.listSabhaEvents(mandalId);
    return list.find((e) => e.id === data.id)!;
  }

  async updateSabhaEvent(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    input: { title?: string; sabhaDate?: string; startTime?: string; endTime?: string }
  ): Promise<MandalSabhaEventItem> {
    const list = await this.listSabhaEvents(mandalId);
    const existing = list.find((e) => e.id === sabhaEventId);
    if (!existing) throw new AppError(404, 'SABHA_NOT_FOUND', 'Sabha event not found');
    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new AppError(409, 'SABHA_LOCKED', `Cannot edit a ${existing.status} Sabha event`);
    }

    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.sabhaDate !== undefined) patch.sabha_date = input.sabhaDate;
    if (input.startTime !== undefined) patch.start_time = `${input.startTime}:00`;
    if (input.endTime !== undefined) patch.end_time = `${input.endTime}:00`;

    const { error } = await this.admin
      .from('sabha_events')
      .update(patch)
      .eq('mandal_id', mandalId)
      .eq('id', sabhaEventId);

    if (error) throw new AppError(500, 'SABHA_UPDATE_FAILED', 'Failed to update Sabha event');

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'SABHA_UPDATED',
      entityType: 'SABHA_EVENT',
      entityId: sabhaEventId,
    });
    invalidateMandalReadCache(mandalId);

    const updated = await this.listSabhaEvents(mandalId);
    return updated.find((e) => e.id === sabhaEventId)!;
  }

  async changeSabhaStatus(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    targetStatus: SabhaStatus
  ): Promise<MandalSabhaEventItem> {
    const core = await this.loadMandalCore(mandalId);
    const existing = core.events.find((e) => e.id === sabhaEventId);
    if (!existing) throw new AppError(404, 'SABHA_NOT_FOUND', 'Sabha event not found');

    if (targetStatus === 'OPEN') {
      const eligible = core.members.filter(
        (m) => m.status === 'ACTIVE' && m.joiningDate <= existing.sabhaDate
      );
      const existingAttMemberIds = new Set(
        core.attendance.filter((a) => a.sabha_event_id === sabhaEventId).map((a) => a.member_id)
      );
      const missingRows = eligible
        .filter((m) => !existingAttMemberIds.has(m.id))
        .map((m) => ({
          mandal_id: mandalId,
          sabha_event_id: sabhaEventId,
          member_id: m.id,
          status: 'PENDING',
        }));

      if (missingRows.length > 0) {
        await this.admin.from('attendance').insert(missingRows);
      }
    }

    if (targetStatus === 'COMPLETED') {
      const pendingRows = core.attendance.filter(
        (a) => a.sabha_event_id === sabhaEventId && a.status === 'PENDING'
      );
      if (pendingRows.length > 0) {
        throw new AppError(
          409,
          'PENDING_ATTENDANCE_EXISTS',
          `Cannot finalize Sabha: ${pendingRows.length} member(s) still have PENDING attendance`
        );
      }
    }

    const patch: Record<string, unknown> = { status: targetStatus };
    if (targetStatus === 'COMPLETED') {
      patch.finalized_at = new Date().toISOString();
      patch.finalized_by = actorUserId;
    }

    const { error } = await this.admin
      .from('sabha_events')
      .update(patch)
      .eq('mandal_id', mandalId)
      .eq('id', sabhaEventId);

    if (error) throw new AppError(500, 'SABHA_STATUS_FAILED', 'Failed to update Sabha status');

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: `SABHA_${targetStatus}`,
      entityType: 'SABHA_EVENT',
      entityId: sabhaEventId,
    });

    if (targetStatus === 'COMPLETED' || targetStatus === 'CANCELLED') {
      await this.recalculateAndApplyAutoDeactivation(mandalId, actorUserId, sabhaEventId);
    }
    invalidateMandalReadCache(mandalId);

    const updated = await this.listSabhaEvents(mandalId);
    return updated.find((e) => e.id === sabhaEventId)!;
  }

  async getSabhaAttendance(mandalId: string, sabhaEventId: string): Promise<SabhaAttendanceDetail> {
    await syncMandalSabhaSchedule(this.admin, mandalId);
    const core = await this.loadMandalCore(mandalId);
    const sabha = core.events.find((e) => e.id === sabhaEventId);
    if (!sabha) throw new AppError(404, 'SABHA_NOT_FOUND', 'Sabha event not found');

    const attByMember = new Map(
      core.attendance
        .filter((a) => a.sabha_event_id === sabhaEventId)
        .map((a) => [a.member_id, a])
    );

    const eligibleMembers = core.members.filter(
      (m) => m.joiningDate <= sabha.sabhaDate && (m.status === 'ACTIVE' || attByMember.has(m.id))
    );

    const rows = eligibleMembers.map((m) => {
      const att = attByMember.get(m.id);
      return {
        memberId: m.id,
        memberName: m.fullName,
        phone: m.phone,
        joiningDate: m.joiningDate,
        memberStatus: m.status,
        assignedKaryakarId: m.assignedKaryakarId,
        assignedKaryakarName: m.assignedKaryakarName,
        attendanceStatus: att?.status ?? ('PENDING' as AttendanceStatus),
        markedAt: att?.marked_at ?? null,
      };
    });

    const present = rows.filter((r) => r.attendanceStatus === 'PRESENT').length;
    const absent = rows.filter((r) => r.attendanceStatus === 'ABSENT').length;
    const pending = rows.filter((r) => r.attendanceStatus === 'PENDING').length;
    const totalEligible = rows.length;
    const attendancePercentage =
      totalEligible === 0 ? 0 : Math.round((present / totalEligible) * 1000) / 10;

    return {
      sabha,
      rows,
      summary: { totalEligible, present, absent, pending, attendancePercentage },
    };
  }

  async updateSabhaAttendance(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    records: { memberId: string; status: AttendanceStatus }[],
    correctionReason?: string
  ): Promise<SabhaAttendanceDetail> {
    const core = await this.loadMandalCore(mandalId);
    const sabha = core.events.find((e) => e.id === sabhaEventId);
    if (!sabha) throw new AppError(404, 'SABHA_NOT_FOUND', 'Sabha event not found');
    if (sabha.status === 'CANCELLED' || sabha.status === 'SCHEDULED') {
      throw new AppError(
        409,
        'ATTENDANCE_NOT_ALLOWED',
        `Cannot mark attendance while Sabha is ${sabha.status}`
      );
    }
    if (sabha.status === 'COMPLETED' && !correctionReason) {
      throw new AppError(
        400,
        'CORRECTION_REASON_REQUIRED',
        'Modifying finalized attendance requires an audit correctionReason'
      );
    }

    const memberIdsInMandal = new Set(core.members.map((m) => m.id));
    for (const rec of records) {
      if (!memberIdsInMandal.has(rec.memberId)) {
        throw new AppError(403, 'CROSS_MANDAL_MEMBER', 'Member does not belong to this Mandal');
      }
    }

    const now = new Date().toISOString();
    const upsertRows = records.map((r) => ({
      mandal_id: mandalId,
      sabha_event_id: sabhaEventId,
      member_id: r.memberId,
      status: r.status,
      marked_by: actorUserId,
      marked_at: now,
      updated_by: actorUserId,
    }));

    const { error } = await this.admin
      .from('attendance')
      .upsert(upsertRows, { onConflict: 'sabha_event_id,member_id' });

    if (error) {
      throw new AppError(500, 'ATTENDANCE_UPDATE_FAILED', 'Failed to update attendance');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: sabha.status === 'COMPLETED' ? 'ATTENDANCE_CORRECTED' : 'ATTENDANCE_UPDATED',
      entityType: 'ATTENDANCE',
      entityId: sabhaEventId,
      metadata: { count: records.length, correctionReason: correctionReason ?? null },
    });

    if (sabha.status === 'COMPLETED') {
      await this.recalculateAndApplyAutoDeactivation(mandalId, actorUserId, sabhaEventId);
    }
    invalidateMandalReadCache(mandalId);

    return this.getSabhaAttendance(mandalId, sabhaEventId);
  }

  async listVisitors(mandalId: string): Promise<MandalVisitorRecord[]> {
    const cacheKey = `visitors:${mandalId}`;
    const cached = mandalReadCache.get(cacheKey) as MandalVisitorRecord[] | undefined;
    if (cached) return cached;

    const { data, error } = await this.admin
      .from('sabha_visitors')
      .select('id, sabha_event_id, visitor_count, notes, updated_at, sabha_events!inner(title, sabha_date, status)')
      .eq('mandal_id', mandalId)
      .order('updated_at', { ascending: false });

    if (error) throw new AppError(500, 'VISITOR_LIST_FAILED', 'Failed to list visitors');

    const result: MandalVisitorRecord[] = (data ?? []).map((v) => {
      const ev = Array.isArray(v.sabha_events) ? v.sabha_events[0] : v.sabha_events;
      return {
        id: v.id,
        sabhaEventId: v.sabha_event_id,
        sabhaTitle: ev?.title ?? 'Sabha',
        sabhaDate: ev?.sabha_date ?? '',
        sabhaStatus: ev?.status ?? 'COMPLETED',
        visitorCount: v.visitor_count,
        notes: v.notes ?? null,
        updatedAt: v.updated_at,
      };
    });

    mandalReadCache.set(cacheKey, result, 60_000);
    return result;
  }

  async upsertVisitors(
    mandalId: string,
    actorUserId: string,
    sabhaEventId: string,
    visitorCount: number,
    notes?: string
  ): Promise<MandalVisitorRecord> {
    const core = await this.loadMandalCore(mandalId);
    const ev = core.events.find((e) => e.id === sabhaEventId);
    if (!ev) throw new AppError(404, 'SABHA_NOT_FOUND', 'Sabha event not found in this Mandal');
    if (ev.status === 'CANCELLED') {
      throw new AppError(409, 'SABHA_CANCELLED', 'Cannot record visitors for a cancelled Sabha');
    }

    const { error } = await this.admin.from('sabha_visitors').upsert(
      {
        mandal_id: mandalId,
        sabha_event_id: sabhaEventId,
        visitor_count: visitorCount,
        notes: notes ?? null,
        recorded_by: actorUserId,
      },
      { onConflict: 'sabha_event_id' }
    );

    if (error) throw new AppError(500, 'VISITOR_SAVE_FAILED', 'Failed to save visitor count');

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'VISITORS_UPDATED',
      entityType: 'SABHA_VISITORS',
      entityId: sabhaEventId,
      metadata: { visitorCount },
    });
    invalidateMandalReadCache(mandalId);

    const list = await this.listVisitors(mandalId);
    return list.find((v) => v.sabhaEventId === sabhaEventId)!;
  }

  async getReports(mandalId: string): Promise<MandalReportsData> {
    const cacheKey = `reports:${mandalId}`;
    const cached = mandalReadCache.get(cacheKey) as MandalReportsData | undefined;
    if (cached) return cached;

    const core = await this.loadMandalCore(mandalId);
    const result = this.buildReportsFromCore(core);
    mandalReadCache.set(cacheKey, result, 60_000);
    return result;
  }

  private buildReportsFromCore(core: Awaited<ReturnType<SupabaseMandalRepository['loadMandalCore']>>): MandalReportsData {
    const completedEvents = core.events.filter((e) => e.status === 'COMPLETED');
    const engineEvents: EngineSabhaEvent[] = completedEvents.map((e) => ({
      id: e.id,
      sabhaDate: e.sabhaDate,
      status: e.status,
    }));
    const engineAtt: EngineAttendanceRecord[] = core.attendance.map((a) => ({
      sabhaEventId: a.sabha_event_id,
      memberId: a.member_id,
      status: a.status,
    }));

    const eventStartMsMap = new Map<string, number>();
    for (const ev of core.events) {
      const hhmm = ev.startTime.slice(0, 5);
      const ms = Date.parse(`${ev.sabhaDate}T${hhmm}:00+05:30`);
      if (!Number.isNaN(ms)) {
        eventStartMsMap.set(ev.id, ms);
      }
    }

    const completedEventIdSet = new Set(completedEvents.map((e) => e.id));
    const attByMember = new Map<string, typeof core.attendance>();
    const attByEvent = new Map<string, typeof core.attendance>();
    for (const a of core.attendance) {
      let mList = attByMember.get(a.member_id);
      if (!mList) {
        mList = [];
        attByMember.set(a.member_id, mList);
      }
      mList.push(a);

      let eList = attByEvent.get(a.sabha_event_id);
      if (!eList) {
        eList = [];
        attByEvent.set(a.sabha_event_id, eList);
      }
      eList.push(a);
    }

    const overallStats = computeTeamMetrics(
      core.members.map((m) => ({ id: m.id, joiningDate: m.joiningDate })),
      engineEvents,
      engineAtt
    );

    const unsortedMembers = core.members.map((m) => {
      const memberAttRows = attByMember.get(m.id) ?? [];
      const attMap = new Map<string, AttendanceStatus>();
      let onTimeCount = 0;
      let lateCount = 0;
      let offsetSum = 0;
      let offsetCount = 0;
      let lastMarkedMs = 0;
      let lastMarkedAt: string | null = null;
      const attendedSabhaIds: string[] = [];
      const onTimeSabhaIds: string[] = [];

      for (const a of memberAttRows) {
        attMap.set(a.sabha_event_id, a.status);
        if (a.status === 'PRESENT' && completedEventIdSet.has(a.sabha_event_id)) {
          attendedSabhaIds.push(a.sabha_event_id);
          const startMs = eventStartMsMap.get(a.sabha_event_id);
          const markedMs = a.marked_at ? Date.parse(a.marked_at) : Number.NaN;
          if (startMs !== undefined && !Number.isNaN(markedMs)) {
            const offsetMin = Math.round((markedMs - startMs) / 60_000);
            offsetSum += offsetMin;
            offsetCount += 1;
            if (offsetMin <= 0) {
              onTimeCount += 1;
              onTimeSabhaIds.push(a.sabha_event_id);
            } else {
              lateCount += 1;
            }
          }
          if (!Number.isNaN(markedMs) && markedMs > lastMarkedMs) {
            lastMarkedMs = markedMs;
            lastMarkedAt = a.marked_at;
          }
        }
      }

      const metrics = computeMemberMetrics(m.joiningDate, m.status, engineEvents, attMap);
      const punctualityPercentage =
        metrics.presentCount === 0
          ? 0
          : Math.round((onTimeCount / metrics.presentCount) * 1000) / 10;

      return {
        memberId: m.id,
        fullName: m.fullName,
        karyakarName: m.assignedKaryakarName,
        assignedKaryakarId: m.assignedKaryakarId,
        status: m.status,
        presentCount: metrics.presentCount,
        eligibleCount: metrics.eligibleCompletedCount,
        attendancePercentage: metrics.attendancePercentage,
        onTimeCount,
        lateCount,
        punctualityPercentage,
        avgArrivalOffsetMinutes: offsetCount === 0 ? null : Math.round(offsetSum / offsetCount),
        lastMarkedAt,
        consecutiveAbsences: metrics.consecutiveAbsences,
        attendedSabhaIds,
        onTimeSabhaIds,
      };
    });

    // Rank Haribhakto by overall attendance %, then total Sabhas attended, then lowest absence streak
    unsortedMembers.sort((a, b) => {
      if (b.attendancePercentage !== a.attendancePercentage) {
        return b.attendancePercentage - a.attendancePercentage;
      }
      if (b.presentCount !== a.presentCount) return b.presentCount - a.presentCount;
      if (a.consecutiveAbsences !== b.consecutiveAbsences) {
        return a.consecutiveAbsences - b.consecutiveAbsences;
      }
      return a.fullName.localeCompare(b.fullName);
    });

    const memberStats = unsortedMembers.map((m, idx) => ({
      rank: idx + 1,
      memberId: m.memberId,
      fullName: m.fullName,
      karyakarName: m.karyakarName,
      status: m.status,
      presentCount: m.presentCount,
      eligibleCount: m.eligibleCount,
      attendancePercentage: m.attendancePercentage,
      onTimeCount: m.onTimeCount,
      lateCount: m.lateCount,
      punctualityPercentage: m.punctualityPercentage,
      avgArrivalOffsetMinutes: m.avgArrivalOffsetMinutes,
      lastMarkedAt: m.lastMarkedAt,
      consecutiveAbsences: m.consecutiveAbsences,
      attendedSabhaIds: m.attendedSabhaIds,
      onTimeSabhaIds: m.onTimeSabhaIds,
    }));

    const unsortedTeams = [...core.karyakarMap.values()].map((k) => {
      const teamMembers = core.members.filter((m) => m.assignedKaryakarId === k.userId);
      const teamMemberIds = new Set(teamMembers.map((m) => m.id));
      const stats = computeTeamMetrics(
        teamMembers.map((m) => ({ id: m.id, joiningDate: m.joiningDate })),
        engineEvents,
        engineAtt
      );

      let onTimeCount = 0;
      let lateCount = 0;
      let minMarkedMs = Number.POSITIVE_INFINITY;
      let maxMarkedMs = 0;
      let lastMarkedAt: string | null = null;

      for (const mStat of unsortedMembers) {
        if (mStat.assignedKaryakarId === k.userId) {
          onTimeCount += mStat.onTimeCount;
          lateCount += mStat.lateCount;
        }
      }

      for (const a of core.attendance) {
        if (!teamMemberIds.has(a.member_id) || !a.marked_at) continue;
        const ms = Date.parse(a.marked_at);
        if (!Number.isNaN(ms)) {
          if (ms < minMarkedMs) minMarkedMs = ms;
          if (ms > maxMarkedMs) {
            maxMarkedMs = ms;
            lastMarkedAt = a.marked_at;
          }
        }
      }

      const punctualityPercentage =
        stats.presentMemberEvents === 0
          ? 0
          : Math.round((onTimeCount / stats.presentMemberEvents) * 1000) / 10;

      const markingDurationMinutes =
        maxMarkedMs > 0 && Number.isFinite(minMarkedMs)
          ? Math.max(0, Math.round((maxMarkedMs - minMarkedMs) / 60_000))
          : null;

      return {
        karyakarId: k.userId,
        karyakarName: k.fullName,
        memberCount: teamMembers.length,
        presentMemberEvents: stats.presentMemberEvents,
        eligibleMemberEvents: stats.eligibleMemberEvents,
        attendancePercentage: stats.attendancePercentage,
        onTimeCount,
        lateCount,
        punctualityPercentage,
        lastMarkedAt,
        markingDurationMinutes,
      };
    });

    unsortedTeams.sort((a, b) => {
      if (b.attendancePercentage !== a.attendancePercentage) {
        return b.attendancePercentage - a.attendancePercentage;
      }
      if (b.presentMemberEvents !== a.presentMemberEvents) {
        return b.presentMemberEvents - a.presentMemberEvents;
      }
      return a.karyakarName.localeCompare(b.karyakarName);
    });

    const teamRankings = unsortedTeams.map((t, idx) => ({
      rank: idx + 1,
      ...t,
    }));

    const sabhaBreakdown = core.events
      .filter((e) => e.status !== 'CANCELLED')
      .map((ev) => {
        const eligible = core.members.filter(
          (m) => m.status === 'ACTIVE' && m.joiningDate <= ev.sabhaDate
        );
        const evAtt = attByEvent.get(ev.id) ?? [];
        const startMs = eventStartMsMap.get(ev.id);

        let onTimeCount = 0;
        let lateCount = 0;
        let minMs = Number.POSITIVE_INFINITY;
        let maxMs = 0;
        let firstMarkedAt: string | null = null;
        let lastMarkedAt: string | null = null;

        for (const a of evAtt) {
          if (a.marked_at) {
            const ms = Date.parse(a.marked_at);
            if (!Number.isNaN(ms)) {
              if (ms < minMs) {
                minMs = ms;
                firstMarkedAt = a.marked_at;
              }
              if (ms > maxMs) {
                maxMs = ms;
                lastMarkedAt = a.marked_at;
              }
              if (a.status === 'PRESENT' && startMs !== undefined) {
                if (ms <= startMs) onTimeCount += 1;
                else lateCount += 1;
              }
            }
          }
        }

        const totalEligible = eligible.length;
        const attendancePercentage =
          totalEligible === 0 ? 0 : Math.round((ev.presentCount / totalEligible) * 1000) / 10;

        return {
          sabhaEventId: ev.id,
          title: ev.title,
          sabhaDate: ev.sabhaDate,
          startTime: ev.startTime,
          status: ev.status,
          totalEligible,
          presentCount: ev.presentCount,
          absentCount: ev.absentCount,
          pendingCount: ev.pendingCount,
          onTimeCount,
          lateCount,
          attendancePercentage,
          visitorCount: ev.visitorCount,
          firstMarkedAt,
          lastMarkedAt,
          markingDurationMinutes:
            maxMs > 0 && Number.isFinite(minMs)
              ? Math.max(0, Math.round((maxMs - minMs) / 60_000))
              : null,
        };
      });

    const monthMap = new Map<string, { present: number; eligible: number; visitors: number }>();
    for (const ev of completedEvents) {
      const month = ev.sabhaDate.slice(0, 7);
      const bucket = monthMap.get(month) ?? { present: 0, eligible: 0, visitors: 0 };
      const evStats = computeTeamMetrics(
        core.members.map((m) => ({ id: m.id, joiningDate: m.joiningDate })),
        [{ id: ev.id, sabhaDate: ev.sabhaDate, status: ev.status }],
        engineAtt
      );
      bucket.present += evStats.presentMemberEvents;
      bucket.eligible += evStats.eligibleMemberEvents;
      bucket.visitors += ev.visitorCount;
      monthMap.set(month, bucket);
    }

    const monthlyTrends = [...monthMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, b]) => ({
        month,
        attendancePercentage:
          b.eligible === 0 ? 0 : Math.round((b.present / b.eligible) * 1000) / 10,
        totalVisitors: b.visitors,
      }));

    return {
      overallAttendancePercentage: overallStats.attendancePercentage,
      totalCompletedSabhas: completedEvents.length,
      activeMembers: core.members.filter((m) => m.status === 'ACTIVE').length,
      inactiveMembers: core.members.filter((m) => m.status === 'DEACTIVATED').length,
      teamRankings,
      memberStats,
      sabhaBreakdown,
      sabhaHistory: core.events,
      monthlyTrends,
      absenceWarnings: core.members.filter(
        (m) => m.status === 'ACTIVE' && m.consecutiveAbsences >= 2
      ),
    };
  }

  async listAuditLogs(mandalId: string, limit = 100): Promise<PlatformActivityLogItem[]> {
    const { data, error } = await this.admin
      .from('audit_logs')
      .select('id, mandal_id, actor_user_id, action, entity_type, entity_id, metadata, created_at, users!inner(full_name)')
      .eq('mandal_id', mandalId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw new AppError(500, 'AUDIT_LOAD_FAILED', 'Failed to load Mandal audit logs');

    return (data ?? []).map((row) => {
      const u = Array.isArray(row.users) ? row.users[0] : row.users;
      return {
        id: row.id,
        mandalId: row.mandal_id,
        mandalName: null,
        actorUserId: row.actor_user_id,
        actorName: u?.full_name ?? 'System',
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id ?? null,
        metadata: (row.metadata as Record<string, unknown>) ?? {},
        createdAt: row.created_at,
      };
    });
  }

  async getSettings(mandalId: string): Promise<MandalSettingsData> {
    const { data, error } = await this.admin
      .from('mandal_settings')
      .select('*')
      .eq('mandal_id', mandalId)
      .single();

    if (error || !data) throw new AppError(404, 'SETTINGS_NOT_FOUND', 'Mandal settings not found');

    const startHhMm = String(data.sabha_start_time).slice(0, 5);
    const endHhMm = data.sabha_end_time
      ? String(data.sabha_end_time).slice(0, 5)
      : addMinutesToHhMm(startHhMm, 120);

    return {
      mandalId: data.mandal_id,
      sabhaWeekday: data.sabha_weekday,
      sabhaStartTime: startHhMm,
      sabhaEndTime: endHhMm,
      timezone: 'Asia/Kolkata',
      autoDeactivateAbsences: data.auto_deactivate_absences,
      updatedAt: data.updated_at,
    };
  }

  async updateSettings(
    mandalId: string,
    actorUserId: string,
    input: {
      sabhaWeekday: number;
      sabhaStartTime: string;
      sabhaEndTime?: string;
      timezone: 'Asia/Kolkata';
    }
  ): Promise<MandalSettingsData> {
    const endHhMm = input.sabhaEndTime ?? addMinutesToHhMm(input.sabhaStartTime, 120);
    const { error } = await this.admin
      .from('mandal_settings')
      .update({
        sabha_weekday: input.sabhaWeekday,
        sabha_start_time: `${input.sabhaStartTime}:00`,
        sabha_end_time: `${endHhMm}:00`,
        timezone: input.timezone,
        updated_by: actorUserId,
      })
      .eq('mandal_id', mandalId);

    if (error) throw new AppError(500, 'SETTINGS_UPDATE_FAILED', 'Failed to update Mandal settings');

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'MANDAL_SETTINGS_UPDATED',
      entityType: 'MANDAL_SETTINGS',
      entityId: mandalId,
      metadata: input,
    });
    invalidateMandalReadCache(mandalId);
    await syncMandalSabhaSchedule(this.admin, mandalId, { force: true });

    return this.getSettings(mandalId);
  }
}
