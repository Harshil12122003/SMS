import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CreateMandalWorkflowInput,
  MandalStatus,
  MembershipStatus,
  PlatformActivityLogItem,
  PlatformMandal,
  PlatformNirikshakItem,
  PlatformOverviewData,
  PlatformSettingsData,
  PlatformUserItem,
  SupportAccessSessionItem,
} from '@baps-sabha/shared';
import { AppError } from '../middleware/errorHandler.js';
import { TtlCache } from '../lib/ttlCache.js';
import { invalidateUserAuthCache } from './authService.js';

const platformReadCache = new TtlCache<unknown>(200);

function invalidatePlatformCache(): void {
  platformReadCache.clear();
}

export interface ListMandalsParams {
  search?: string;
  status?: MandalStatus;
  location?: string;
  page: number;
  pageSize: number;
}

export interface ListMandalsResult {
  items: PlatformMandal[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlatformRepository {
  getOverview(): Promise<PlatformOverviewData>;
  listMandals(params: ListMandalsParams): Promise<ListMandalsResult>;
  getMandalById(mandalId: string): Promise<PlatformMandal | null>;
  createMandalWithNirikshak(
    actorUserId: string,
    input: CreateMandalWorkflowInput
  ): Promise<PlatformMandal>;
  updateMandal(
    actorUserId: string,
    mandalId: string,
    input: {
      name?: string;
      address?: string | null;
      city?: string;
      state?: string;
      contactName?: string | null;
      contactPhone?: string | null;
      contactEmail?: string | null;
    }
  ): Promise<PlatformMandal>;
  changeMandalStatus(
    actorUserId: string,
    mandalId: string,
    targetStatus: MandalStatus,
    reason?: string
  ): Promise<PlatformMandal>;
  listNirikshaks(search?: string): Promise<PlatformNirikshakItem[]>;
  assignOrReplaceNirikshak(
    actorUserId: string,
    mandalId: string,
    input: { email: string; fullName: string; phone?: string; password?: string }
  ): Promise<PlatformNirikshakItem>;
  setMembershipStatus(
    actorUserId: string,
    membershipId: string,
    status: MembershipStatus
  ): Promise<PlatformNirikshakItem>;
  listUsers(search?: string): Promise<PlatformUserItem[]>;
  setUserActive(
    actorUserId: string,
    targetUserId: string,
    isActive: boolean
  ): Promise<PlatformUserItem>;
  listSupportAccess(): Promise<SupportAccessSessionItem[]>;
  createSupportAccess(
    actorUserId: string,
    input: { mandalId: string; reason: string; durationMinutes: number }
  ): Promise<SupportAccessSessionItem>;
  revokeSupportAccess(actorUserId: string, sessionId: string): Promise<SupportAccessSessionItem>;
  listActivityLogs(limit?: number): Promise<PlatformActivityLogItem[]>;
  getSettings(): Promise<PlatformSettingsData>;
  updateSettings(
    actorUserId: string,
    input: {
      platformName?: string;
      supportSessionMaxMinutes?: number;
      maintenanceMode?: boolean;
    }
  ): Promise<PlatformSettingsData>;
}

export class SupabasePlatformRepository implements PlatformRepository {
  constructor(private readonly admin: SupabaseClient) {}

  private async resolveOrInviteGlobalUser(input: {
    email: string;
    fullName: string;
    phone?: string;
    password?: string;
  }): Promise<{ userId: string; invited: boolean }> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const { data: existing, error: lookupError } = await this.admin
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (lookupError) {
      throw new AppError(500, 'USER_LOOKUP_FAILED', 'Failed to check existing global user');
    }

    if (existing) {
      return { userId: existing.id, invited: false };
    }

    let authUserId: string | undefined;
    let invited = false;

    if (input.password && input.password.length >= 8) {
      const { data: createdAuth, error: createAuthError } =
        await this.admin.auth.admin.createUser({
          email: normalizedEmail,
          password: input.password,
          email_confirm: true,
          user_metadata: { full_name: input.fullName },
        });

      if (createAuthError || !createdAuth.user) {
        throw new AppError(
          502,
          'NIRIKSHAK_CREATE_FAILED',
          createAuthError?.message ?? 'Failed to create Nirikshak account'
        );
      }
      authUserId = createdAuth.user.id;
    } else {
      const { data: inviteData, error: inviteError } =
        await this.admin.auth.admin.inviteUserByEmail(normalizedEmail, {
          data: { full_name: input.fullName },
        });

      if (inviteError || !inviteData.user) {
        throw new AppError(
          502,
          'NIRIKSHAK_INVITE_FAILED',
          inviteError?.message ?? 'Failed to invite Nirikshak via Supabase Auth'
        );
      }
      authUserId = inviteData.user.id;
      invited = true;
    }

    const { error: insertUserError } = await this.admin.from('users').insert({
      id: authUserId,
      email: normalizedEmail,
      full_name: input.fullName,
      phone: input.phone ?? null,
      is_active: true,
    });

    if (insertUserError) {
      throw new AppError(500, 'USER_PROVISION_FAILED', 'Failed to create global user profile');
    }

    return { userId: authUserId, invited };
  }

  private async writeAudit(entry: {
    mandalId: string | null;
    actorUserId: string;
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

  async getOverview(): Promise<PlatformOverviewData> {
    const cached = platformReadCache.get('overview') as PlatformOverviewData | undefined;
    if (cached) return cached;

    const [{ data: mandals }, { count: nirikshakCount }, { count: userCount }, recentLogs, recentList] =
      await Promise.all([
        this.admin
          .from('mandals')
          .select('id, status, created_at')
          .order('created_at', { ascending: false }),
        this.admin
          .from('user_mandal_memberships')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'NIRIKSHAK')
          .eq('status', 'ACTIVE'),
        this.admin.from('users').select('id', { count: 'exact', head: true }),
        this.listActivityLogs(10),
        this.listMandals({ page: 1, pageSize: 5 }),
      ]);

    const mandalRows = mandals ?? [];
    const monthBuckets = new Map<string, number>();
    for (const row of mandalRows) {
      const month = String(row.created_at).slice(0, 7);
      monthBuckets.set(month, (monthBuckets.get(month) ?? 0) + 1);
    }

    const result: PlatformOverviewData = {
      stats: {
        totalMandals: mandalRows.length,
        activeMandals: mandalRows.filter((m) => m.status === 'ACTIVE').length,
        suspendedMandals: mandalRows.filter((m) => m.status === 'SUSPENDED').length,
        archivedMandals: mandalRows.filter((m) => m.status === 'ARCHIVED').length,
        totalNirikshaks: nirikshakCount ?? 0,
        totalUsers: userCount ?? 0,
      },
      creationTrends: [...monthBuckets.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-6)
        .map(([month, count]) => ({ month, count })),
      recentMandals: recentList.items,
      recentActivities: recentLogs,
    };
    platformReadCache.set('overview', result, 20_000);
    return result;
  }

  async listMandals(params: ListMandalsParams): Promise<ListMandalsResult> {
    let query = this.admin
      .from('mandals')
      .select(
        `
        id, name, slug, address, city, state, contact_name, contact_phone, contact_email, status, created_at, updated_at,
        mandal_settings ( sabha_weekday, sabha_start_time, timezone, auto_deactivate_absences ),
        user_mandal_memberships (
          role, status,
          users!user_mandal_memberships_user_id_fkey ( id, full_name, email, phone )
        )
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false });

    if (params.status) {
      query = query.eq('status', params.status);
    }
    if (params.search?.trim()) {
      const term = params.search.trim();
      query = query.or(`name.ilike.%${term}%,slug.ilike.%${term}%`);
    }
    if (params.location?.trim()) {
      const loc = params.location.trim();
      query = query.or(`city.ilike.%${loc}%,state.ilike.%${loc}%`);
    }

    const from = (params.page - 1) * params.pageSize;
    const to = from + params.pageSize - 1;
    const { data, count, error } = await query.range(from, to);

    if (error) {
      throw new AppError(500, 'MANDAL_LIST_FAILED', 'Failed to load Mandals');
    }

    const items: PlatformMandal[] = (data ?? []).map((row) => this.mapMandalRow(row));
    return {
      items,
      total: count ?? items.length,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  private mapMandalRow(row: Record<string, unknown>): PlatformMandal {
    const rawSettings = Array.isArray(row.mandal_settings)
      ? row.mandal_settings[0]
      : row.mandal_settings;
    const rawMemberships = Array.isArray(row.user_mandal_memberships)
      ? row.user_mandal_memberships
      : [];

    const activeNirikshak = rawMemberships.find(
      (m: { role: string; status: string }) => m.role === 'NIRIKSHAK' && m.status === 'ACTIVE'
    ) ?? rawMemberships.find((m: { role: string }) => m.role === 'NIRIKSHAK');

    const nirikshakUser = activeNirikshak
      ? Array.isArray(activeNirikshak.users)
        ? activeNirikshak.users[0]
        : activeNirikshak.users
      : null;

    return {
      id: String(row.id),
      name: String(row.name),
      slug: String(row.slug),
      address: (row.address as string | null) ?? null,
      city: String(row.city),
      state: String(row.state),
      contactName: (row.contact_name as string | null) ?? null,
      contactPhone: (row.contact_phone as string | null) ?? null,
      contactEmail: (row.contact_email as string | null) ?? null,
      status: row.status as MandalStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      nirikshak: nirikshakUser
        ? {
            userId: String(nirikshakUser.id),
            fullName: String(nirikshakUser.full_name),
            email: String(nirikshakUser.email),
            phone: (nirikshakUser.phone as string | null) ?? null,
            membershipStatus: activeNirikshak.status as MembershipStatus,
          }
        : null,
      settings: rawSettings
        ? {
            sabhaWeekday: Number(rawSettings.sabha_weekday),
            sabhaStartTime: String(rawSettings.sabha_start_time).slice(0, 5),
            timezone: 'Asia/Kolkata',
            autoDeactivateAbsences: Number(rawSettings.auto_deactivate_absences),
          }
        : null,
    };
  }

  async getMandalById(mandalId: string): Promise<PlatformMandal | null> {
    const { data, error } = await this.admin
      .from('mandals')
      .select(
        `
        id, name, slug, address, city, state, contact_name, contact_phone, contact_email, status, created_at, updated_at,
        mandal_settings ( sabha_weekday, sabha_start_time, timezone, auto_deactivate_absences ),
        user_mandal_memberships (
          role, status,
          users!user_mandal_memberships_user_id_fkey ( id, full_name, email, phone )
        )
      `
      )
      .eq('id', mandalId)
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'MANDAL_LOOKUP_FAILED', 'Failed to fetch Mandal');
    }
    return data ? this.mapMandalRow(data) : null;
  }

  async createMandalWithNirikshak(
    actorUserId: string,
    input: CreateMandalWorkflowInput
  ): Promise<PlatformMandal> {
    const { data: existingSlug } = await this.admin
      .from('mandals')
      .select('id')
      .eq('slug', input.mandal.code)
      .maybeSingle();

    if (existingSlug) {
      throw new AppError(409, 'DUPLICATE_MANDAL_CODE', `Mandal code '${input.mandal.code}' already exists`);
    }

    const { userId: nirikshakUserId, invited } = await this.resolveOrInviteGlobalUser(input.nirikshak);

    const { data: createdMandal, error: mandalError } = await this.admin
      .from('mandals')
      .insert({
        name: input.mandal.name,
        slug: input.mandal.code,
        address: input.mandal.address ?? null,
        city: input.mandal.city,
        state: input.mandal.state,
        contact_name: input.mandal.contactName ?? null,
        contact_phone: input.mandal.contactPhone ?? null,
        contact_email: input.mandal.contactEmail || null,
        status: 'ACTIVE',
        created_by: actorUserId,
      })
      .select('id')
      .single();

    if (mandalError || !createdMandal) {
      throw new AppError(409, 'MANDAL_CREATE_FAILED', mandalError?.message ?? 'Failed to create Mandal');
    }

    const mandalId = createdMandal.id;

    const { error: settingsError } = await this.admin.from('mandal_settings').insert({
      mandal_id: mandalId,
      sabha_weekday: input.settings.sabhaWeekday,
      sabha_start_time: `${input.settings.sabhaStartTime}:00`,
      timezone: 'Asia/Kolkata',
      auto_deactivate_absences: 4,
      updated_by: actorUserId,
    });

    if (settingsError) {
      throw new AppError(500, 'MANDAL_SETTINGS_FAILED', 'Mandal created but settings initialization failed');
    }

    const { error: membershipError } = await this.admin.from('user_mandal_memberships').insert({
      user_id: nirikshakUserId,
      mandal_id: mandalId,
      role: 'NIRIKSHAK',
      status: 'ACTIVE',
      created_by: actorUserId,
    });

    if (membershipError) {
      throw new AppError(500, 'NIRIKSHAK_MEMBERSHIP_FAILED', 'Failed to assign Nirikshak membership');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'MANDAL_CREATED',
      entityType: 'MANDAL',
      entityId: mandalId,
      metadata: {
        code: input.mandal.code,
        nirikshakUserId,
        nirikshakInvited: invited,
      },
    });

    const full = await this.getMandalById(mandalId);
    if (!full) {
      throw new AppError(500, 'MANDAL_FETCH_FAILED', 'Mandal created but could not be loaded');
    }
    invalidatePlatformCache();
    invalidateUserAuthCache(nirikshakUserId);
    return full;
  }

  async updateMandal(
    actorUserId: string,
    mandalId: string,
    input: {
      name?: string;
      address?: string | null;
      city?: string;
      state?: string;
      contactName?: string | null;
      contactPhone?: string | null;
      contactEmail?: string | null;
    }
  ): Promise<PlatformMandal> {
    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.address !== undefined) patch.address = input.address;
    if (input.city !== undefined) patch.city = input.city;
    if (input.state !== undefined) patch.state = input.state;
    if (input.contactName !== undefined) patch.contact_name = input.contactName;
    if (input.contactPhone !== undefined) patch.contact_phone = input.contactPhone;
    if (input.contactEmail !== undefined) patch.contact_email = input.contactEmail || null;

    const { data, error } = await this.admin
      .from('mandals')
      .update(patch)
      .eq('id', mandalId)
      .select('id')
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'MANDAL_UPDATE_FAILED', 'Failed to update Mandal');
    }
    if (!data) {
      throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'MANDAL_UPDATED',
      entityType: 'MANDAL',
      entityId: mandalId,
      metadata: { fields: Object.keys(patch) },
    });

    const updated = await this.getMandalById(mandalId);
    if (!updated) throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    invalidatePlatformCache();
    return updated;
  }

  async changeMandalStatus(
    actorUserId: string,
    mandalId: string,
    targetStatus: MandalStatus,
    reason?: string
  ): Promise<PlatformMandal> {
    const existing = await this.getMandalById(mandalId);
    if (!existing) {
      throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    }

    const { error } = await this.admin
      .from('mandals')
      .update({ status: targetStatus })
      .eq('id', mandalId);

    if (error) {
      throw new AppError(500, 'MANDAL_STATUS_FAILED', 'Failed to update Mandal status');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: `MANDAL_${targetStatus}`,
      entityType: 'MANDAL',
      entityId: mandalId,
      metadata: { previousStatus: existing.status, newStatus: targetStatus, reason: reason ?? null },
    });

    const updated = await this.getMandalById(mandalId);
    if (!updated) throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    invalidatePlatformCache();
    return updated;
  }

  async listNirikshaks(search?: string): Promise<PlatformNirikshakItem[]> {
    const { data, error } = await this.admin
      .from('user_mandal_memberships')
      .select(
        `
        id, user_id, mandal_id, status, created_at,
        users!user_mandal_memberships_user_id_fkey!inner ( id, full_name, email, phone ),
        mandals!inner ( id, name, slug, status )
      `
      )
      .eq('role', 'NIRIKSHAK')
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'NIRIKSHAK_LIST_FAILED', 'Failed to list Nirikshaks');
    }

    const term = search?.trim().toLowerCase();
    const mapped: PlatformNirikshakItem[] = (data ?? []).map((row) => {
      const user = Array.isArray(row.users) ? row.users[0] : row.users;
      const mandal = Array.isArray(row.mandals) ? row.mandals[0] : row.mandals;
      return {
        membershipId: row.id,
        userId: row.user_id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone ?? null,
        mandalId: row.mandal_id,
        mandalName: mandal.name,
        mandalCode: mandal.slug,
        mandalStatus: mandal.status,
        membershipStatus: row.status,
        createdAt: row.created_at,
      };
    });

    if (!term) return mapped;
    return mapped.filter(
      (n) =>
        n.fullName.toLowerCase().includes(term) ||
        n.email.toLowerCase().includes(term) ||
        (n.phone ?? '').toLowerCase().includes(term)
    );
  }

  async assignOrReplaceNirikshak(
    actorUserId: string,
    mandalId: string,
    input: { email: string; fullName: string; phone?: string; password?: string }
  ): Promise<PlatformNirikshakItem> {
    const mandal = await this.getMandalById(mandalId);
    if (!mandal) {
      throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    }

    const { userId } = await this.resolveOrInviteGlobalUser(input);

    // Deactivate any current ACTIVE Nirikshak in this Mandal ONLY
    await this.admin
      .from('user_mandal_memberships')
      .update({ status: 'INACTIVE' })
      .eq('mandal_id', mandalId)
      .eq('role', 'NIRIKSHAK')
      .eq('status', 'ACTIVE');

    const { data: upserted, error } = await this.admin
      .from('user_mandal_memberships')
      .upsert(
        {
          user_id: userId,
          mandal_id: mandalId,
          role: 'NIRIKSHAK',
          status: 'ACTIVE',
          created_by: actorUserId,
        },
        { onConflict: 'user_id,mandal_id' }
      )
      .select('id, created_at')
      .single();

    if (error || !upserted) {
      throw new AppError(500, 'NIRIKSHAK_ASSIGN_FAILED', 'Failed to assign Nirikshak');
    }

    await this.writeAudit({
      mandalId,
      actorUserId,
      action: 'NIRIKSHAK_ASSIGNED',
      entityType: 'USER_MANDAL_MEMBERSHIP',
      entityId: upserted.id,
      metadata: { assignedUserId: userId },
    });
    invalidatePlatformCache();
    invalidateUserAuthCache(userId);

    return {
      membershipId: upserted.id,
      userId,
      fullName: input.fullName,
      email: input.email.trim().toLowerCase(),
      phone: input.phone ?? null,
      mandalId,
      mandalName: mandal.name,
      mandalCode: mandal.slug,
      mandalStatus: mandal.status,
      membershipStatus: 'ACTIVE',
      createdAt: upserted.created_at,
    };
  }

  async setMembershipStatus(
    actorUserId: string,
    membershipId: string,
    status: MembershipStatus
  ): Promise<PlatformNirikshakItem> {
    const { data: existing, error: findError } = await this.admin
      .from('user_mandal_memberships')
      .select('id, mandal_id, user_id')
      .eq('id', membershipId)
      .eq('role', 'NIRIKSHAK')
      .maybeSingle();

    if (findError || !existing) {
      throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Nirikshak membership not found');
    }

    if (status === 'ACTIVE') {
      await this.admin
        .from('user_mandal_memberships')
        .update({ status: 'INACTIVE' })
        .eq('mandal_id', existing.mandal_id)
        .eq('role', 'NIRIKSHAK')
        .eq('status', 'ACTIVE')
        .neq('id', membershipId);
    }

    const { error: updateError } = await this.admin
      .from('user_mandal_memberships')
      .update({ status })
      .eq('id', membershipId);

    if (updateError) {
      throw new AppError(500, 'MEMBERSHIP_UPDATE_FAILED', 'Failed to update Nirikshak status');
    }

    await this.writeAudit({
      mandalId: existing.mandal_id,
      actorUserId,
      action: `NIRIKSHAK_MEMBERSHIP_${status}`,
      entityType: 'USER_MANDAL_MEMBERSHIP',
      entityId: membershipId,
    });
    invalidatePlatformCache();
    invalidateUserAuthCache(existing.user_id);

    const list = await this.listNirikshaks();
    const updated = list.find((n) => n.membershipId === membershipId);
    if (!updated) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');
    return updated;
  }

  async listUsers(search?: string): Promise<PlatformUserItem[]> {
    const { data, error } = await this.admin
      .from('users')
      .select(
        `
        id, email, full_name, phone, is_active, created_at,
        user_platform_roles!user_platform_roles_user_id_fkey ( platform_roles ( code ) ),
        user_mandal_memberships!user_mandal_memberships_user_id_fkey ( mandal_id, role, status, mandals ( name ) )
      `
      )
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'USERS_LIST_FAILED', 'Failed to list platform users');
    }

    const term = search?.trim().toLowerCase();
    const items: PlatformUserItem[] = (data ?? []).map((u) => {
      const pRoles = Array.isArray(u.user_platform_roles) ? u.user_platform_roles : [];
      const memberships = Array.isArray(u.user_mandal_memberships) ? u.user_mandal_memberships : [];
      return {
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        phone: u.phone ?? null,
        isActive: u.is_active,
        platformRoles: pRoles
          .map((r: { platform_roles: { code: string } | { code: string }[] }) => {
            const pr = Array.isArray(r.platform_roles) ? r.platform_roles[0] : r.platform_roles;
            return pr?.code;
          })
          .filter((c): c is 'SUPER_ADMIN' => c === 'SUPER_ADMIN'),
        memberships: memberships.map(
          (m: {
            mandal_id: string;
            role: 'NIRIKSHAK' | 'SAMPARK_KARYAKAR';
            status: 'ACTIVE' | 'INACTIVE';
            mandals: { name: string } | { name: string }[];
          }) => {
            const mandal = Array.isArray(m.mandals) ? m.mandals[0] : m.mandals;
            return {
              mandalId: m.mandal_id,
              mandalName: mandal?.name ?? 'Unknown',
              role: m.role,
              status: m.status,
            };
          }
        ),
        createdAt: u.created_at,
      };
    });

    if (!term) return items;
    return items.filter(
      (u) =>
        u.fullName.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        (u.phone ?? '').toLowerCase().includes(term)
    );
  }

  async setUserActive(
    actorUserId: string,
    targetUserId: string,
    isActive: boolean
  ): Promise<PlatformUserItem> {
    if (actorUserId === targetUserId && !isActive) {
      throw new AppError(409, 'SELF_DEACTIVATION_BLOCKED', 'You cannot deactivate your own account');
    }

    const { data, error } = await this.admin
      .from('users')
      .update({ is_active: isActive })
      .eq('id', targetUserId)
      .select('id')
      .maybeSingle();

    if (error || !data) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    await this.writeAudit({
      mandalId: null,
      actorUserId,
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entityType: 'USER',
      entityId: targetUserId,
    });
    invalidatePlatformCache();
    invalidateUserAuthCache(targetUserId);

    const users = await this.listUsers();
    const updated = users.find((u) => u.id === targetUserId);
    if (!updated) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    return updated;
  }

  async listSupportAccess(): Promise<SupportAccessSessionItem[]> {
    const { data, error } = await this.admin
      .from('support_access_sessions')
      .select(
        `
        id, super_admin_user_id, mandal_id, reason, granted_at, expires_at, revoked_at,
        users!inner ( full_name ),
        mandals!inner ( name )
      `
      )
      .order('granted_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'SUPPORT_LIST_FAILED', 'Failed to load support sessions');
    }

    const now = Date.now();
    return (data ?? []).map((row) => {
      const user = Array.isArray(row.users) ? row.users[0] : row.users;
      const mandal = Array.isArray(row.mandals) ? row.mandals[0] : row.mandals;
      const computedStatus: 'ACTIVE' | 'EXPIRED' | 'REVOKED' = row.revoked_at
        ? 'REVOKED'
        : new Date(row.expires_at).getTime() <= now
          ? 'EXPIRED'
          : 'ACTIVE';

      return {
        id: row.id,
        superAdminUserId: row.super_admin_user_id,
        superAdminName: user.full_name,
        mandalId: row.mandal_id,
        mandalName: mandal.name,
        reason: row.reason,
        grantedAt: row.granted_at,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        computedStatus,
      };
    });
  }

  async createSupportAccess(
    actorUserId: string,
    input: { mandalId: string; reason: string; durationMinutes: number }
  ): Promise<SupportAccessSessionItem> {
    const settings = await this.getSettings();
    if (input.durationMinutes > settings.supportSessionMaxMinutes) {
      throw new AppError(
        400,
        'DURATION_EXCEEDS_LIMIT',
        `Requested duration exceeds platform limit of ${settings.supportSessionMaxMinutes} minutes`
      );
    }

    const mandal = await this.getMandalById(input.mandalId);
    if (!mandal) {
      throw new AppError(404, 'MANDAL_NOT_FOUND', 'Target Mandal not found');
    }

    const grantedAt = new Date();
    const expiresAt = new Date(grantedAt.getTime() + input.durationMinutes * 60_000);

    const { data, error } = await this.admin
      .from('support_access_sessions')
      .insert({
        super_admin_user_id: actorUserId,
        mandal_id: input.mandalId,
        reason: input.reason,
        granted_at: grantedAt.toISOString(),
        expires_at: expiresAt.toISOString(),
      })
      .select('id')
      .single();

    if (error || !data) {
      throw new AppError(500, 'SUPPORT_CREATE_FAILED', 'Failed to create support access session');
    }

    await this.writeAudit({
      mandalId: input.mandalId,
      actorUserId,
      action: 'SUPPORT_ACCESS_GRANTED',
      entityType: 'SUPPORT_ACCESS_SESSION',
      entityId: data.id,
      metadata: { durationMinutes: input.durationMinutes, reason: input.reason },
    });

    const sessions = await this.listSupportAccess();
    const created = sessions.find((s) => s.id === data.id);
    if (!created) throw new AppError(500, 'SUPPORT_FETCH_FAILED', 'Support session created but not found');
    return created;
  }

  async revokeSupportAccess(
    actorUserId: string,
    sessionId: string
  ): Promise<SupportAccessSessionItem> {
    const { data: existing, error: findError } = await this.admin
      .from('support_access_sessions')
      .select('id, mandal_id, revoked_at')
      .eq('id', sessionId)
      .maybeSingle();

    if (findError || !existing) {
      throw new AppError(404, 'SUPPORT_SESSION_NOT_FOUND', 'Support session not found');
    }
    if (existing.revoked_at) {
      throw new AppError(409, 'SUPPORT_ALREADY_REVOKED', 'Support session is already revoked');
    }

    const { error } = await this.admin
      .from('support_access_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', sessionId);

    if (error) {
      throw new AppError(500, 'SUPPORT_REVOKE_FAILED', 'Failed to revoke support session');
    }

    await this.writeAudit({
      mandalId: existing.mandal_id,
      actorUserId,
      action: 'SUPPORT_ACCESS_REVOKED',
      entityType: 'SUPPORT_ACCESS_SESSION',
      entityId: sessionId,
    });

    const sessions = await this.listSupportAccess();
    const revoked = sessions.find((s) => s.id === sessionId);
    if (!revoked) throw new AppError(404, 'SUPPORT_SESSION_NOT_FOUND', 'Support session not found');
    return revoked;
  }

  async listActivityLogs(limit = 100): Promise<PlatformActivityLogItem[]> {
    const { data, error } = await this.admin
      .from('audit_logs')
      .select(
        `
        id, mandal_id, actor_user_id, action, entity_type, entity_id, metadata, created_at,
        users!inner ( full_name ),
        mandals ( name )
      `
      )
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new AppError(500, 'AUDIT_LIST_FAILED', 'Failed to load activity logs');
    }

    return (data ?? []).map((row) => {
      const user = Array.isArray(row.users) ? row.users[0] : row.users;
      const mandal = Array.isArray(row.mandals) ? row.mandals[0] : row.mandals;
      return {
        id: row.id,
        mandalId: row.mandal_id ?? null,
        mandalName: mandal?.name ?? null,
        actorUserId: row.actor_user_id,
        actorName: user?.full_name ?? 'System',
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id ?? null,
        metadata: (row.metadata as Record<string, unknown>) ?? {},
        createdAt: row.created_at,
      };
    });
  }

  async getSettings(): Promise<PlatformSettingsData> {
    const { data, error } = await this.admin
      .from('platform_settings')
      .select('platform_name, support_session_max_minutes, maintenance_mode, updated_at')
      .eq('singleton_key', true)
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'SETTINGS_FETCH_FAILED', 'Failed to load platform settings');
    }

    if (!data) {
      return {
        platformName: 'BAPS Sabha Management System',
        supportSessionMaxMinutes: 120,
        maintenanceMode: false,
        updatedAt: new Date().toISOString(),
      };
    }

    return {
      platformName: data.platform_name,
      supportSessionMaxMinutes: data.support_session_max_minutes,
      maintenanceMode: data.maintenance_mode,
      updatedAt: data.updated_at,
    };
  }

  async updateSettings(
    actorUserId: string,
    input: {
      platformName?: string;
      supportSessionMaxMinutes?: number;
      maintenanceMode?: boolean;
    }
  ): Promise<PlatformSettingsData> {
    const patch: Record<string, unknown> = { updated_by: actorUserId };
    if (input.platformName !== undefined) patch.platform_name = input.platformName;
    if (input.supportSessionMaxMinutes !== undefined) {
      patch.support_session_max_minutes = input.supportSessionMaxMinutes;
    }
    if (input.maintenanceMode !== undefined) patch.maintenance_mode = input.maintenanceMode;

    const { error } = await this.admin
      .from('platform_settings')
      .update(patch)
      .eq('singleton_key', true);

    if (error) {
      throw new AppError(500, 'SETTINGS_UPDATE_FAILED', 'Failed to update platform settings');
    }

    await this.writeAudit({
      mandalId: null,
      actorUserId,
      action: 'PLATFORM_SETTINGS_UPDATED',
      entityType: 'PLATFORM_SETTINGS',
      metadata: { fields: Object.keys(patch) },
    });

    return this.getSettings();
  }
}
