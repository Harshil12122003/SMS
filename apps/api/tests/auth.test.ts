import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type {
  AuthenticatedUser,
  MandalMembershipSummary,
  PlatformRole,
} from '@baps-sabha/shared';
import { createApp } from '../src/app.js';
import { AppError } from '../src/middleware/errorHandler.js';
import type { AuthRepository, VerifiedTokenIdentity } from '../src/services/authService.js';

const MANDAL_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const MANDAL_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const MANDAL_SUSPENDED = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

const USER_NIRIKSHAK_A = '11111111-1111-1111-1111-111111111111';
const USER_KARYAKAR_A = '22222222-2222-2222-2222-222222222222';
const USER_MULTI_MANDAL = '33333333-3333-3333-3333-333333333333';
const USER_NO_ACCESS = '44444444-4444-4444-4444-444444444444';
const USER_SUPER_ADMIN = '55555555-5555-5555-5555-555555555555';
const USER_SUPER_ADMIN_SUPPORT = '66666666-6666-6666-6666-666666666666';

class MockAuthRepository implements AuthRepository {
  private readonly tokens = new Map<string, VerifiedTokenIdentity>([
    ['token-nirikshak-a', { authUid: USER_NIRIKSHAK_A, email: 'nirikshak.a@example.org' }],
    ['token-karyakar-a', { authUid: USER_KARYAKAR_A, email: 'karyakar.a@example.org' }],
    ['token-multi', { authUid: USER_MULTI_MANDAL, email: 'multi@example.org' }],
    ['token-no-access', { authUid: USER_NO_ACCESS, email: 'none@example.org' }],
    ['token-super-admin', { authUid: USER_SUPER_ADMIN, email: 'super@example.org' }],
    [
      'token-super-support',
      { authUid: USER_SUPER_ADMIN_SUPPORT, email: 'super.support@example.org' },
    ],
  ]);

  private readonly users = new Map<string, AuthenticatedUser>([
    [
      USER_NIRIKSHAK_A,
      {
        id: USER_NIRIKSHAK_A,
        email: 'nirikshak.a@example.org',
        fullName: 'Nirikshak A',
        phone: null,
        isActive: true,
      },
    ],
    [
      USER_KARYAKAR_A,
      {
        id: USER_KARYAKAR_A,
        email: 'karyakar.a@example.org',
        fullName: 'Karyakar A',
        phone: null,
        isActive: true,
      },
    ],
    [
      USER_MULTI_MANDAL,
      {
        id: USER_MULTI_MANDAL,
        email: 'multi@example.org',
        fullName: 'Multi User',
        phone: null,
        isActive: true,
      },
    ],
    [
      USER_NO_ACCESS,
      {
        id: USER_NO_ACCESS,
        email: 'none@example.org',
        fullName: 'No Access User',
        phone: null,
        isActive: true,
      },
    ],
    [
      USER_SUPER_ADMIN,
      {
        id: USER_SUPER_ADMIN,
        email: 'super@example.org',
        fullName: 'Super Admin',
        phone: null,
        isActive: true,
      },
    ],
    [
      USER_SUPER_ADMIN_SUPPORT,
      {
        id: USER_SUPER_ADMIN_SUPPORT,
        email: 'super.support@example.org',
        fullName: 'Super Admin With Support',
        phone: null,
        isActive: true,
      },
    ],
  ]);

  private readonly platformRoles = new Map<string, PlatformRole[]>([
    [USER_SUPER_ADMIN, ['SUPER_ADMIN']],
    [USER_SUPER_ADMIN_SUPPORT, ['SUPER_ADMIN']],
  ]);

  private readonly memberships = new Map<string, MandalMembershipSummary[]>([
    [
      USER_NIRIKSHAK_A,
      [
        {
          membershipId: '90000001-0000-0000-0000-000000000001',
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
          membershipId: '90000001-0000-0000-0000-000000000002',
          mandalId: MANDAL_SUSPENDED,
          mandalName: 'Suspended Mandal',
          mandalSlug: 'mandal-suspended',
          city: 'Rajkot',
          state: 'Gujarat',
          mandalStatus: 'SUSPENDED',
          role: 'NIRIKSHAK',
          membershipStatus: 'ACTIVE',
        },
      ],
    ],
    [
      USER_KARYAKAR_A,
      [
        {
          membershipId: '90000002-0000-0000-0000-000000000001',
          mandalId: MANDAL_A,
          mandalName: 'Mandal A',
          mandalSlug: 'mandal-a',
          city: 'Ahmedabad',
          state: 'Gujarat',
          mandalStatus: 'ACTIVE',
          role: 'SAMPARK_KARYAKAR',
          membershipStatus: 'ACTIVE',
        },
      ],
    ],
    [
      USER_MULTI_MANDAL,
      [
        {
          membershipId: '90000003-0000-0000-0000-000000000001',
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
          membershipId: '90000003-0000-0000-0000-000000000002',
          mandalId: MANDAL_B,
          mandalName: 'Mandal B',
          mandalSlug: 'mandal-b',
          city: 'Surat',
          state: 'Gujarat',
          mandalStatus: 'ACTIVE',
          role: 'NIRIKSHAK',
          membershipStatus: 'ACTIVE',
        },
      ],
    ],
  ]);

  async verifyAccessToken(token: string): Promise<VerifiedTokenIdentity> {
    if (token === 'expired-jwt') {
      throw new AppError(401, 'INVALID_OR_EXPIRED_TOKEN', 'Authentication token is invalid or expired');
    }
    const found = this.tokens.get(token);
    if (!found) {
      throw new AppError(401, 'INVALID_OR_EXPIRED_TOKEN', 'Authentication token is invalid or expired');
    }
    return found;
  }

  async getApplicationUser(authUid: string): Promise<AuthenticatedUser | null> {
    return this.users.get(authUid) ?? null;
  }

  async getPlatformRoles(userId: string): Promise<PlatformRole[]> {
    return this.platformRoles.get(userId) ?? [];
  }

  async getMandalMemberships(userId: string): Promise<MandalMembershipSummary[]> {
    return this.memberships.get(userId) ?? [];
  }

  async hasActiveSupportAccess(userId: string, mandalId: string): Promise<boolean> {
    return userId === USER_SUPER_ADMIN_SUPPORT && mandalId === MANDAL_A;
  }

  async writeAuditLog(): Promise<void> {
    return;
  }
}

describe('Phase 3 Multi-Mandal Authentication & Authorization (Mocked AuthRepository)', () => {
  const app = createApp({
    corsOrigin: 'http://localhost:3000',
    authRepo: new MockAuthRepository(),
  });

  it('1. Valid login JWT resolves /api/v1/me profile and memberships', async () => {
    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', 'Bearer token-nirikshak-a');

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(USER_NIRIKSHAK_A);
    expect(res.body.mandalMemberships).toHaveLength(2);
  });

  it('2. Invalid login / missing token returns 401 UNAUTHENTICATED', async () => {
    const missing = await request(app).get('/api/v1/me');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHENTICATED');

    const invalid = await request(app)
      .get('/api/v1/me')
      .set('Authorization', 'Bearer invalid-token');
    expect(invalid.status).toBe(401);
  });

  it('3. Expired JWT returns 401 INVALID_OR_EXPIRED_TOKEN', async () => {
    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', 'Bearer expired-jwt');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_OR_EXPIRED_TOKEN');
  });

  it('4. User with no Mandal membership is routed to /access-denied', async () => {
    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', 'Bearer token-no-access');

    expect(res.status).toBe(200);
    expect(res.body.recommendedRoute).toBe('/access-denied');
    expect(res.body.defaultMandalId).toBeNull();
  });

  it('5. User with one active Mandal auto-selects it and routes to role dashboard', async () => {
    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', 'Bearer token-karyakar-a');

    expect(res.status).toBe(200);
    expect(res.body.recommendedRoute).toBe('/karyakar');
    expect(res.body.defaultMandalId).toBe(MANDAL_A);
  });

  it('6. User with multiple active Mandals routes to /select-mandal and can switch', async () => {
    const meRes = await request(app)
      .get('/api/v1/me')
      .set('Authorization', 'Bearer token-multi');

    expect(meRes.status).toBe(200);
    expect(meRes.body.recommendedRoute).toBe('/select-mandal');
    expect(meRes.body.defaultMandalId).toBeNull();

    const selectB = await request(app)
      .post('/api/v1/me/select-mandal')
      .set('Authorization', 'Bearer token-multi')
      .send({ mandalId: MANDAL_B });

    expect(selectB.status).toBe(200);
    expect(selectB.body.redirectTo).toBe('/mandal');
    expect(selectB.body.mandal.role).toBe('NIRIKSHAK');
  });

  it('7. User selecting an unauthorized Mandal returns 403 MANDAL_ACCESS_DENIED', async () => {
    const res = await request(app)
      .post('/api/v1/me/select-mandal')
      .set('Authorization', 'Bearer token-karyakar-a')
      .send({ mandalId: MANDAL_B });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MANDAL_ACCESS_DENIED');
  });

  it('8. User accessing a suspended Mandal is blocked with 403 MANDAL_NOT_ACTIVE', async () => {
    const selectRes = await request(app)
      .post('/api/v1/me/select-mandal')
      .set('Authorization', 'Bearer token-nirikshak-a')
      .send({ mandalId: MANDAL_SUSPENDED });

    expect(selectRes.status).toBe(403);
    expect(selectRes.body.error.code).toBe('MANDAL_NOT_ACTIVE');

    const opRes = await request(app)
      .get(`/api/v1/mandals/${MANDAL_SUSPENDED}/members`)
      .set('Authorization', 'Bearer token-nirikshak-a');

    expect(opRes.status).toBe(403);
    expect(opRes.body.error.code).toBe('MANDAL_NOT_ACTIVE');
  });

  it('9. Karyakar attempting to access Nirikshak routes returns 403 MANDAL_ROLE_REQUIRED', async () => {
    const res = await request(app)
      .get(`/api/v1/mandals/${MANDAL_A}/nirikshak/overview`)
      .set('Authorization', 'Bearer token-karyakar-a');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MANDAL_ROLE_REQUIRED');
  });

  it('10. Nirikshak attempting to access another Mandal returns 403 MANDAL_ACCESS_DENIED', async () => {
    const res = await request(app)
      .get(`/api/v1/mandals/${MANDAL_B}/nirikshak/overview`)
      .set('Authorization', 'Bearer token-nirikshak-a');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MANDAL_ACCESS_DENIED');
  });

  it('11. User attempting to tamper with Mandal ID via header vs route returns 409 MANDAL_CONTEXT_CONFLICT', async () => {
    const res = await request(app)
      .get(`/api/v1/mandals/${MANDAL_A}/members`)
      .set('Authorization', 'Bearer token-multi')
      .set('X-Mandal-Id', MANDAL_B);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MANDAL_CONTEXT_CONFLICT');
  });

  it('12. Platform Super Admin without support access is blocked from operational data (403); allowed only with active support session', async () => {
    const blocked = await request(app)
      .get(`/api/v1/mandals/${MANDAL_A}/members`)
      .set('Authorization', 'Bearer token-super-admin');

    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('SUPPORT_ACCESS_REQUIRED');

    const allowed = await request(app)
      .get(`/api/v1/mandals/${MANDAL_A}/members`)
      .set('Authorization', 'Bearer token-super-support');

    expect(allowed.status).toBe(200);
    expect(allowed.body.accessType).toBe('SUPPORT_SESSION');
  });
});
