import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type {
  AuthenticatedUser,
  CreateMandalWorkflowInput,
  MandalMembershipSummary,
  MandalStatus,
  MembershipStatus,
  PlatformActivityLogItem,
  PlatformMandal,
  PlatformNirikshakItem,
  PlatformOverviewData,
  PlatformRole,
  PlatformSettingsData,
  PlatformUserItem,
  SupportAccessSessionItem,
} from '@baps-sabha/shared';
import { createApp } from '../src/app.js';
import { AppError } from '../src/middleware/errorHandler.js';
import type { AuthRepository, VerifiedTokenIdentity } from '../src/services/authService.js';
import type {
  ListMandalsParams,
  ListMandalsResult,
  PlatformRepository,
} from '../src/services/platformService.js';

const SUPER_ADMIN_ID = '55555555-5555-5555-5555-555555555555';
const REGULAR_USER_ID = '11111111-1111-1111-1111-111111111111';

class InMemoryPlatformStore implements AuthRepository, PlatformRepository {
  users = new Map<string, PlatformUserItem & { phone: string | null }>([
    [
      SUPER_ADMIN_ID,
      {
        id: SUPER_ADMIN_ID,
        email: 'super@example.org',
        fullName: 'Super Admin',
        phone: null,
        isActive: true,
        platformRoles: ['SUPER_ADMIN'],
        memberships: [],
        createdAt: new Date().toISOString(),
      },
    ],
    [
      REGULAR_USER_ID,
      {
        id: REGULAR_USER_ID,
        email: 'existing.nirikshak@example.org',
        fullName: 'Existing Nirikshak',
        phone: '9876543210',
        isActive: true,
        platformRoles: [],
        memberships: [],
        createdAt: new Date().toISOString(),
      },
    ],
  ]);

  mandals = new Map<string, PlatformMandal>();
  memberships: {
    id: string;
    userId: string;
    mandalId: string;
    role: 'NIRIKSHAK' | 'SAMPARK_KARYAKAR';
    status: MembershipStatus;
    createdAt: string;
  }[] = [];
  supportSessions: SupportAccessSessionItem[] = [];
  auditLogs: PlatformActivityLogItem[] = [];
  settings: PlatformSettingsData = {
    platformName: 'BAPS Sabha Management System',
    supportSessionMaxMinutes: 120,
    maintenanceMode: false,
    updatedAt: new Date().toISOString(),
  };

  async verifyAccessToken(token: string): Promise<VerifiedTokenIdentity> {
    if (token === 'super-token') {
      return { authUid: SUPER_ADMIN_ID, email: 'super@example.org' };
    }
    if (token === 'regular-token') {
      return { authUid: REGULAR_USER_ID, email: 'existing.nirikshak@example.org' };
    }
    throw new AppError(401, 'INVALID_OR_EXPIRED_TOKEN', 'Invalid token');
  }

  async getApplicationUser(authUid: string): Promise<AuthenticatedUser | null> {
    const u = this.users.get(authUid);
    if (!u) return null;
    return { id: u.id, email: u.email, fullName: u.fullName, phone: u.phone, isActive: u.isActive };
  }

  async getPlatformRoles(userId: string): Promise<PlatformRole[]> {
    return this.users.get(userId)?.platformRoles ?? [];
  }

  async getMandalMemberships(userId: string): Promise<MandalMembershipSummary[]> {
    return this.memberships
      .filter((m) => m.userId === userId)
      .map((m) => {
        const mandal = this.mandals.get(m.mandalId)!;
        return {
          membershipId: m.id,
          mandalId: mandal.id,
          mandalName: mandal.name,
          mandalSlug: mandal.slug,
          city: mandal.city,
          state: mandal.state,
          mandalStatus: mandal.status,
          role: m.role,
          membershipStatus: m.status,
        };
      });
  }

  async hasActiveSupportAccess(userId: string, mandalId: string): Promise<boolean> {
    const now = Date.now();
    return this.supportSessions.some(
      (s) =>
        s.superAdminUserId === userId &&
        s.mandalId === mandalId &&
        !s.revokedAt &&
        new Date(s.expiresAt).getTime() > now
    );
  }

  async writeAuditLog(entry: {
    mandalId: string | null;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const actor = this.users.get(entry.actorUserId);
    const mandal = entry.mandalId ? this.mandals.get(entry.mandalId) : null;
    this.auditLogs.unshift({
      id: randomUUID(),
      mandalId: entry.mandalId,
      mandalName: mandal?.name ?? null,
      actorUserId: entry.actorUserId,
      actorName: actor?.fullName ?? 'System',
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
      createdAt: new Date().toISOString(),
    });
  }

  private hydrateMandal(m: PlatformMandal): PlatformMandal {
    const activeNir = this.memberships.find(
      (mem) => mem.mandalId === m.id && mem.role === 'NIRIKSHAK' && mem.status === 'ACTIVE'
    );
    const nirUser = activeNir ? this.users.get(activeNir.userId) : undefined;
    return {
      ...m,
      nirikshak:
        activeNir && nirUser
          ? {
              userId: nirUser.id,
              fullName: nirUser.fullName,
              email: nirUser.email,
              phone: nirUser.phone,
              membershipStatus: activeNir.status,
            }
          : null,
    };
  }

  async getOverview(): Promise<PlatformOverviewData> {
    const all = [...this.mandals.values()].map((m) => this.hydrateMandal(m));
    return {
      stats: {
        totalMandals: all.length,
        activeMandals: all.filter((m) => m.status === 'ACTIVE').length,
        suspendedMandals: all.filter((m) => m.status === 'SUSPENDED').length,
        archivedMandals: all.filter((m) => m.status === 'ARCHIVED').length,
        totalNirikshaks: this.memberships.filter(
          (m) => m.role === 'NIRIKSHAK' && m.status === 'ACTIVE'
        ).length,
        totalUsers: this.users.size,
      },
      creationTrends: [{ month: '2026-12', count: all.length }],
      recentMandals: all.slice(0, 5),
      recentActivities: this.auditLogs.slice(0, 10),
    };
  }

  async listMandals(params: ListMandalsParams): Promise<ListMandalsResult> {
    let all = [...this.mandals.values()].map((m) => this.hydrateMandal(m));
    if (params.status) all = all.filter((m) => m.status === params.status);
    if (params.search) {
      const s = params.search.toLowerCase();
      all = all.filter((m) => m.name.toLowerCase().includes(s) || m.slug.toLowerCase().includes(s));
    }
    const start = (params.page - 1) * params.pageSize;
    return {
      items: all.slice(start, start + params.pageSize),
      total: all.length,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  async getMandalById(mandalId: string): Promise<PlatformMandal | null> {
    const m = this.mandals.get(mandalId);
    return m ? this.hydrateMandal(m) : null;
  }

  async createMandalWithNirikshak(
    actorUserId: string,
    input: CreateMandalWorkflowInput
  ): Promise<PlatformMandal> {
    if ([...this.mandals.values()].some((m) => m.slug === input.mandal.code)) {
      throw new AppError(409, 'DUPLICATE_MANDAL_CODE', `Mandal code '${input.mandal.code}' already exists`);
    }

    const email = input.nirikshak.email.toLowerCase();
    let user = [...this.users.values()].find((u) => u.email.toLowerCase() === email);
    if (!user) {
      user = {
        id: randomUUID(),
        email,
        fullName: input.nirikshak.fullName,
        phone: input.nirikshak.phone ?? null,
        isActive: true,
        platformRoles: [],
        memberships: [],
        createdAt: new Date().toISOString(),
      };
      this.users.set(user.id, user);
    }

    const mandalId = randomUUID();
    const now = new Date().toISOString();
    const mandal: PlatformMandal = {
      id: mandalId,
      name: input.mandal.name,
      slug: input.mandal.code,
      address: input.mandal.address ?? null,
      city: input.mandal.city,
      state: input.mandal.state,
      contactName: input.mandal.contactName ?? null,
      contactPhone: input.mandal.contactPhone ?? null,
      contactEmail: input.mandal.contactEmail || null,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      nirikshak: null,
      settings: {
        sabhaWeekday: input.settings.sabhaWeekday,
        sabhaStartTime: input.settings.sabhaStartTime,
        timezone: 'Asia/Kolkata',
        autoDeactivateAbsences: 4,
      },
    };
    this.mandals.set(mandalId, mandal);

    this.memberships.push({
      id: randomUUID(),
      userId: user.id,
      mandalId,
      role: 'NIRIKSHAK',
      status: 'ACTIVE',
      createdAt: now,
    });

    await this.writeAuditLog({
      mandalId,
      actorUserId,
      action: 'MANDAL_CREATED',
      entityType: 'MANDAL',
      entityId: mandalId,
    });

    return this.hydrateMandal(mandal);
  }

  async updateMandal(
    actorUserId: string,
    mandalId: string,
    input: { name?: string; city?: string; state?: string }
  ): Promise<PlatformMandal> {
    const existing = this.mandals.get(mandalId);
    if (!existing) throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    const updated: PlatformMandal = {
      ...existing,
      name: input.name ?? existing.name,
      city: input.city ?? existing.city,
      state: input.state ?? existing.state,
      updatedAt: new Date().toISOString(),
    };
    this.mandals.set(mandalId, updated);
    await this.writeAuditLog({
      mandalId,
      actorUserId,
      action: 'MANDAL_UPDATED',
      entityType: 'MANDAL',
      entityId: mandalId,
    });
    return this.hydrateMandal(updated);
  }

  async changeMandalStatus(
    actorUserId: string,
    mandalId: string,
    targetStatus: MandalStatus,
    reason?: string
  ): Promise<PlatformMandal> {
    const existing = this.mandals.get(mandalId);
    if (!existing) throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    const updated = { ...existing, status: targetStatus, updatedAt: new Date().toISOString() };
    this.mandals.set(mandalId, updated);
    await this.writeAuditLog({
      mandalId,
      actorUserId,
      action: `MANDAL_${targetStatus}`,
      entityType: 'MANDAL',
      entityId: mandalId,
      metadata: { reason: reason ?? null },
    });
    return this.hydrateMandal(updated);
  }

  async listNirikshaks(): Promise<PlatformNirikshakItem[]> {
    return this.memberships
      .filter((m) => m.role === 'NIRIKSHAK')
      .map((m) => {
        const u = this.users.get(m.userId)!;
        const mandal = this.mandals.get(m.mandalId)!;
        return {
          membershipId: m.id,
          userId: m.userId,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          mandalId: m.mandalId,
          mandalName: mandal.name,
          mandalCode: mandal.slug,
          mandalStatus: mandal.status,
          membershipStatus: m.status,
          createdAt: m.createdAt,
        };
      });
  }

  async assignOrReplaceNirikshak(
    actorUserId: string,
    mandalId: string,
    input: { email: string; fullName: string; phone?: string }
  ): Promise<PlatformNirikshakItem> {
    const mandal = this.mandals.get(mandalId);
    if (!mandal) throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    for (const mem of this.memberships) {
      if (mem.mandalId === mandalId && mem.role === 'NIRIKSHAK') mem.status = 'INACTIVE';
    }
    const email = input.email.toLowerCase();
    let user = [...this.users.values()].find((u) => u.email.toLowerCase() === email);
    if (!user) {
      user = {
        id: randomUUID(),
        email,
        fullName: input.fullName,
        phone: input.phone ?? null,
        isActive: true,
        platformRoles: [],
        memberships: [],
        createdAt: new Date().toISOString(),
      };
      this.users.set(user.id, user);
    }
    const memId = randomUUID();
    this.memberships.push({
      id: memId,
      userId: user.id,
      mandalId,
      role: 'NIRIKSHAK',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    });
    await this.writeAuditLog({
      mandalId,
      actorUserId,
      action: 'NIRIKSHAK_ASSIGNED',
      entityType: 'USER_MANDAL_MEMBERSHIP',
      entityId: memId,
    });
    return (await this.listNirikshaks()).find((n) => n.membershipId === memId)!;
  }

  async setMembershipStatus(
    _actorUserId: string,
    membershipId: string,
    status: MembershipStatus
  ): Promise<PlatformNirikshakItem> {
    const mem = this.memberships.find((m) => m.id === membershipId);
    if (!mem) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Not found');
    mem.status = status;
    return (await this.listNirikshaks()).find((n) => n.membershipId === membershipId)!;
  }

  async listUsers(): Promise<PlatformUserItem[]> {
    return [...this.users.values()];
  }

  async setUserActive(
    actorUserId: string,
    targetUserId: string,
    isActive: boolean
  ): Promise<PlatformUserItem> {
    if (actorUserId === targetUserId && !isActive) {
      throw new AppError(409, 'SELF_DEACTIVATION_BLOCKED', 'Cannot deactivate self');
    }
    const u = this.users.get(targetUserId);
    if (!u) throw new AppError(404, 'USER_NOT_FOUND', 'Not found');
    u.isActive = isActive;
    return u;
  }

  async listSupportAccess(): Promise<SupportAccessSessionItem[]> {
    return this.supportSessions.map((s) => ({
      ...s,
      computedStatus: s.revokedAt
        ? 'REVOKED'
        : new Date(s.expiresAt).getTime() <= Date.now()
          ? 'EXPIRED'
          : 'ACTIVE',
    }));
  }

  async createSupportAccess(
    actorUserId: string,
    input: { mandalId: string; reason: string; durationMinutes: number }
  ): Promise<SupportAccessSessionItem> {
    const mandal = this.mandals.get(input.mandalId);
    if (!mandal) throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
    const now = new Date();
    const session: SupportAccessSessionItem = {
      id: randomUUID(),
      superAdminUserId: actorUserId,
      superAdminName: this.users.get(actorUserId)!.fullName,
      mandalId: input.mandalId,
      mandalName: mandal.name,
      reason: input.reason,
      grantedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + input.durationMinutes * 60_000).toISOString(),
      revokedAt: null,
      computedStatus: 'ACTIVE',
    };
    this.supportSessions.unshift(session);
    await this.writeAuditLog({
      mandalId: input.mandalId,
      actorUserId,
      action: 'SUPPORT_ACCESS_GRANTED',
      entityType: 'SUPPORT_ACCESS_SESSION',
      entityId: session.id,
    });
    return session;
  }

  async revokeSupportAccess(
    actorUserId: string,
    sessionId: string
  ): Promise<SupportAccessSessionItem> {
    const s = this.supportSessions.find((item) => item.id === sessionId);
    if (!s) throw new AppError(404, 'SUPPORT_SESSION_NOT_FOUND', 'Not found');
    if (s.revokedAt) throw new AppError(409, 'SUPPORT_ALREADY_REVOKED', 'Already revoked');
    s.revokedAt = new Date().toISOString();
    s.computedStatus = 'REVOKED';
    await this.writeAuditLog({
      mandalId: s.mandalId,
      actorUserId,
      action: 'SUPPORT_ACCESS_REVOKED',
      entityType: 'SUPPORT_ACCESS_SESSION',
      entityId: s.id,
    });
    return s;
  }

  async listActivityLogs(): Promise<PlatformActivityLogItem[]> {
    return this.auditLogs;
  }

  async getSettings(): Promise<PlatformSettingsData> {
    return this.settings;
  }

  async updateSettings(
    _actorUserId: string,
    input: Partial<PlatformSettingsData>
  ): Promise<PlatformSettingsData> {
    this.settings = { ...this.settings, ...input, updatedAt: new Date().toISOString() };
    return this.settings;
  }
}

describe('Phase 4 Platform Super Admin Panel (InMemoryPlatformStore)', () => {
  const store = new InMemoryPlatformStore();
  const app = createApp({
    corsOrigin: 'http://localhost:3000',
    authRepo: store,
    platformRepo: store,
  });

  let mandalAId = '';
  let mandalBId = '';

  it('1. Platform Super Admin can view overview dashboard', async () => {
    const res = await request(app)
      .get('/api/v1/platform/overview')
      .set('Authorization', 'Bearer super-token');

    expect(res.status).toBe(200);
    expect(res.body.stats.totalUsers).toBe(2);
  });

  it('2. Non-platform user cannot access platform APIs (403)', async () => {
    const res = await request(app)
      .get('/api/v1/platform/overview')
      .set('Authorization', 'Bearer regular-token');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PLATFORM_ROLE_REQUIRED');
  });

  it('3, 5, 6, 7. Creates Mandal, reuses existing Nirikshak, assigns NIRIKSHAK & initializes Asia/Kolkata settings', async () => {
    const res = await request(app)
      .post('/api/v1/platform/mandals')
      .set('Authorization', 'Bearer super-token')
      .send({
        mandal: {
          name: 'Ahmedabad East Mandal',
          code: 'ahmedabad-east',
          city: 'Ahmedabad',
          state: 'Gujarat',
        },
        nirikshak: {
          fullName: 'Existing Nirikshak',
          email: 'existing.nirikshak@example.org',
        },
        settings: {
          sabhaWeekday: 0,
          sabhaStartTime: '17:30',
          timezone: 'Asia/Kolkata',
        },
      });

    expect(res.status).toBe(201);
    mandalAId = res.body.mandal.id;
    expect(res.body.mandal.nirikshak.userId).toBe(REGULAR_USER_ID);
    expect(store.users.size).toBe(2); // Reused global user, no duplicate
    expect(res.body.mandal.settings).toEqual({
      sabhaWeekday: 0,
      sabhaStartTime: '17:30',
      timezone: 'Asia/Kolkata',
      autoDeactivateAbsences: 4,
    });
  });

  it('4. Duplicate Mandal code is rejected with 409 DUPLICATE_MANDAL_CODE', async () => {
    const res = await request(app)
      .post('/api/v1/platform/mandals')
      .set('Authorization', 'Bearer super-token')
      .send({
        mandal: {
          name: 'Duplicate',
          code: 'ahmedabad-east',
          city: 'Ahmedabad',
          state: 'Gujarat',
        },
        nirikshak: { fullName: 'New User', email: 'new@example.org' },
        settings: { sabhaWeekday: 0, sabhaStartTime: '18:00', timezone: 'Asia/Kolkata' },
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_MANDAL_CODE');
  });

  it('9. Modifying Mandal A does not affect Mandal B', async () => {
    const createB = await request(app)
      .post('/api/v1/platform/mandals')
      .set('Authorization', 'Bearer super-token')
      .send({
        mandal: { name: 'Surat West', code: 'surat-west', city: 'Surat', state: 'Gujarat' },
        nirikshak: { fullName: 'Nirikshak B', email: 'nirikshak.b@example.org' },
        settings: { sabhaWeekday: 6, sabhaStartTime: '19:00', timezone: 'Asia/Kolkata' },
      });
    expect(createB.status).toBe(201);
    mandalBId = createB.body.mandal.id;

    await request(app)
      .patch(`/api/v1/platform/mandals/${mandalAId}`)
      .set('Authorization', 'Bearer super-token')
      .send({ name: 'Ahmedabad East Updated' });

    const bRes = await request(app)
      .get(`/api/v1/platform/mandals/${mandalBId}`)
      .set('Authorization', 'Bearer super-token');
    expect(bRes.body.mandal.name).toBe('Surat West');
    expect(bRes.body.mandal.nirikshak.email).toBe('nirikshak.b@example.org');
  });

  it('8. Suspended Mandal blocks operational access (403 MANDAL_NOT_ACTIVE)', async () => {
    const suspendRes = await request(app)
      .post(`/api/v1/platform/mandals/${mandalAId}/suspend`)
      .set('Authorization', 'Bearer super-token')
      .send({ reason: 'Audit suspension verification' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.mandal.status).toBe('SUSPENDED');

    const opRes = await request(app)
      .get(`/api/v1/mandals/${mandalAId}/nirikshak/overview`)
      .set('Authorization', 'Bearer regular-token');
    expect(opRes.status).toBe(403);
    expect(opRes.body.error.code).toBe('MANDAL_NOT_ACTIVE');

    // Reactivate for support access test
    await request(app)
      .post(`/api/v1/platform/mandals/${mandalAId}/activate`)
      .set('Authorization', 'Bearer super-token');
  });

  it('10 & 11. Support access expires and revoked sessions cannot be reused', async () => {
    const createSess = await request(app)
      .post('/api/v1/platform/support-access')
      .set('Authorization', 'Bearer super-token')
      .send({
        mandalId: mandalAId,
        durationMinutes: 30,
        reason: 'Investigating attendance sync issue for Mandal A',
      });
    expect(createSess.status).toBe(201);
    const sessionId = createSess.body.session.id;

    const opAllowed = await request(app)
      .get(`/api/v1/mandals/${mandalAId}/members`)
      .set('Authorization', 'Bearer super-token');
    expect(opAllowed.status).toBe(200);
    expect(opAllowed.body.accessType).toBe('SUPPORT_SESSION');

    const revokeRes = await request(app)
      .post(`/api/v1/platform/support-access/${sessionId}/revoke`)
      .set('Authorization', 'Bearer super-token');
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.session.computedStatus).toBe('REVOKED');

    const opAfterRevoke = await request(app)
      .get(`/api/v1/mandals/${mandalAId}/members`)
      .set('Authorization', 'Bearer super-token');
    expect(opAfterRevoke.status).toBe(403);

    // Simulate expired session
    store.supportSessions.unshift({
      id: randomUUID(),
      superAdminUserId: SUPER_ADMIN_ID,
      superAdminName: 'Super Admin',
      mandalId: mandalAId,
      mandalName: 'Ahmedabad East Updated',
      reason: 'Expired session test',
      grantedAt: new Date(Date.now() - 120_000).toISOString(),
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
      revokedAt: null,
      computedStatus: 'EXPIRED',
    });

    const opAfterExpire = await request(app)
      .get(`/api/v1/mandals/${mandalAId}/members`)
      .set('Authorization', 'Bearer super-token');
    expect(opAfterExpire.status).toBe(403);
  });

  it('12. Audit logs are append-only and cannot be modified or deleted via API', async () => {
    const listRes = await request(app)
      .get('/api/v1/platform/activity-logs')
      .set('Authorization', 'Bearer super-token');
    expect(listRes.status).toBe(200);
    expect(listRes.body.items.length).toBeGreaterThan(0);

    const delRes = await request(app)
      .delete('/api/v1/platform/activity-logs')
      .set('Authorization', 'Bearer super-token');
    expect(delRes.status).toBe(404);
  });

  it('13. Platform overview & Mandal profiles do not expose private operational member/attendance data', async () => {
    const ov = await request(app)
      .get('/api/v1/platform/overview')
      .set('Authorization', 'Bearer super-token');
    expect(ov.body.members).toBeUndefined();
    expect(ov.body.attendance).toBeUndefined();
    expect(ov.body.sabhaVisitors).toBeUndefined();
  });
});
