import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AuthenticatedUser,
  MandalMembershipSummary,
  MandalRole,
  MeResponse,
  Permission,
  PlatformRole,
} from '@baps-sabha/shared';
import {
  MANDAL_ROLE_PERMISSIONS,
  PLATFORM_ROLE_PERMISSIONS,
  SUPPORT_ACCESS_PERMISSIONS,
} from '@baps-sabha/shared';
import { AppError } from '../middleware/errorHandler.js';
import { TtlCache } from '../lib/ttlCache.js';

export interface VerifiedTokenIdentity {
  authUid: string;
  email: string;
}

export interface AuthRepository {
  verifyAccessToken(token: string): Promise<VerifiedTokenIdentity>;
  getApplicationUser(authUid: string): Promise<AuthenticatedUser | null>;
  getPlatformRoles(userId: string): Promise<PlatformRole[]>;
  getMandalMemberships(userId: string): Promise<MandalMembershipSummary[]>;
  hasActiveSupportAccess(userId: string, mandalId: string): Promise<boolean>;
  writeAuditLog(entry: {
    mandalId: string | null;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

const tokenCache = new TtlCache<VerifiedTokenIdentity>(2000);
const userProfileCache = new TtlCache<AuthenticatedUser | null>(2000);
const platformRolesCache = new TtlCache<PlatformRole[]>(2000);
const membershipsCache = new TtlCache<MandalMembershipSummary[]>(2000);

export function invalidateUserAuthCache(userId: string): void {
  userProfileCache.delete(userId);
  platformRolesCache.delete(userId);
  membershipsCache.delete(userId);
}

export function invalidateTokenCache(token: string): void {
  const hash = createHash('sha256').update(token).digest('hex');
  tokenCache.delete(hash);
}

function getJwtRemainingMs(token: string): number {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return 0;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as {
      exp?: number;
    };
    if (typeof payload.exp !== 'number') return 0;
    return payload.exp * 1000 - Date.now();
  } catch {
    return 0;
  }
}

export class SupabaseAuthRepository implements AuthRepository {
  constructor(private readonly adminClient: SupabaseClient) {}

  async verifyAccessToken(token: string): Promise<VerifiedTokenIdentity> {
    const hash = createHash('sha256').update(token).digest('hex');
    const cached = tokenCache.get(hash);
    if (cached) {
      return cached;
    }

    const { data, error } = await this.adminClient.auth.getUser(token);
    if (error || !data.user) {
      throw new AppError(401, 'INVALID_OR_EXPIRED_TOKEN', 'Authentication token is invalid or expired');
    }

    const identity: VerifiedTokenIdentity = {
      authUid: data.user.id,
      email: data.user.email ?? '',
    };

    const remainingMs = getJwtRemainingMs(token);
    const ttlMs = Math.min(60_000, remainingMs - 1_000);
    if (ttlMs > 0) {
      tokenCache.set(hash, identity, ttlMs);
    }

    return identity;
  }

  async getApplicationUser(authUid: string): Promise<AuthenticatedUser | null> {
    const cached = userProfileCache.get(authUid);
    if (cached !== undefined) return cached;

    const { data, error } = await this.adminClient
      .from('users')
      .select('id, email, full_name, phone, is_active')
      .eq('id', authUid)
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'USER_LOOKUP_FAILED', 'Failed to resolve application user');
    }

    const user: AuthenticatedUser | null = data
      ? {
          id: data.id,
          email: data.email,
          fullName: data.full_name,
          phone: data.phone,
          isActive: data.is_active,
        }
      : null;

    userProfileCache.set(authUid, user, 60_000);
    return user;
  }

  async getPlatformRoles(userId: string): Promise<PlatformRole[]> {
    const cached = platformRolesCache.get(userId);
    if (cached) return cached;

    const { data, error } = await this.adminClient
      .from('user_platform_roles')
      .select('platform_roles!inner(code)')
      .eq('user_id', userId);

    if (error) {
      throw new AppError(500, 'PLATFORM_ROLE_LOOKUP_FAILED', 'Failed to load platform roles');
    }

    const roles: PlatformRole[] = [];
    for (const row of data ?? []) {
      const pr = row.platform_roles as unknown as { code: string } | { code: string }[];
      const code = Array.isArray(pr) ? pr[0]?.code : pr?.code;
      if (code === 'SUPER_ADMIN') {
        roles.push('SUPER_ADMIN');
      }
    }

    platformRolesCache.set(userId, roles, 60_000);
    return roles;
  }

  async getMandalMemberships(userId: string): Promise<MandalMembershipSummary[]> {
    const cached = membershipsCache.get(userId);
    if (cached) return cached;

    const { data, error } = await this.adminClient
      .from('user_mandal_memberships')
      .select(
        `
        id,
        mandal_id,
        role,
        status,
        mandals!inner (
          id,
          name,
          slug,
          city,
          state,
          status
        )
      `
      )
      .eq('user_id', userId);

    if (error) {
      throw new AppError(500, 'MEMBERSHIP_LOOKUP_FAILED', 'Failed to load Mandal memberships');
    }

    const mapped: MandalMembershipSummary[] = (data ?? []).map((row) => {
      const mandal = Array.isArray(row.mandals) ? row.mandals[0] : row.mandals;
      return {
        membershipId: row.id,
        mandalId: row.mandal_id,
        mandalName: mandal.name,
        mandalSlug: mandal.slug,
        city: mandal.city,
        state: mandal.state,
        mandalStatus: mandal.status,
        role: row.role,
        membershipStatus: row.status,
      };
    });

    membershipsCache.set(userId, mapped, 60_000);
    return mapped;
  }

  async hasActiveSupportAccess(userId: string, mandalId: string): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.adminClient
      .from('support_access_sessions')
      .select('id')
      .eq('super_admin_user_id', userId)
      .eq('mandal_id', mandalId)
      .is('revoked_at', null)
      .gt('expires_at', nowIso)
      .limit(1);

    if (error) return false;
    return (data?.length ?? 0) > 0;
  }

  async writeAuditLog(entry: {
    mandalId: string | null;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.adminClient.from('audit_logs').insert({
      mandal_id: entry.mandalId,
      actor_user_id: entry.actorUserId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
    });
  }
}

export function getPermissionsForPlatformRoles(roles: PlatformRole[]): Permission[] {
  const set = new Set<Permission>();
  for (const role of roles) {
    for (const perm of PLATFORM_ROLE_PERMISSIONS[role]) {
      set.add(perm);
    }
  }
  return [...set];
}

export function getPermissionsForMandalRole(role: MandalRole): Permission[] {
  return [...MANDAL_ROLE_PERMISSIONS[role]];
}

export function getSupportAccessPermissions(): Permission[] {
  return [...SUPPORT_ACCESS_PERMISSIONS];
}

export function computeRecommendedLanding(
  platformRoles: PlatformRole[],
  memberships: MandalMembershipSummary[]
): Pick<MeResponse, 'recommendedRoute' | 'defaultMandalId'> {
  const activeMemberships = memberships.filter(
    (m) => m.membershipStatus === 'ACTIVE' && m.mandalStatus === 'ACTIVE'
  );

  if (activeMemberships.length === 0) {
    if (platformRoles.includes('SUPER_ADMIN')) {
      return { recommendedRoute: '/platform', defaultMandalId: null };
    }
    return { recommendedRoute: '/access-denied', defaultMandalId: null };
  }

  if (activeMemberships.length === 1 && !platformRoles.includes('SUPER_ADMIN')) {
    const only = activeMemberships[0];
    return {
      recommendedRoute: only.role === 'NIRIKSHAK' ? '/mandal' : '/karyakar',
      defaultMandalId: only.mandalId,
    };
  }

  return { recommendedRoute: '/select-mandal', defaultMandalId: null };
}
