import { z } from 'zod';
import type { MandalRole, PlatformRole } from './enums.js';

export const PermissionSchema = z.enum([
  'platform:mandals:manage',
  'platform:audit:read',
  'platform:support:manage',
  'mandal:settings:manage',
  'mandal:karyakars:manage',
  'members:read',
  'members:create',
  'members:update',
  'members:transfer',
  'members:reactivate',
  'sabha:manage',
  'sabha:read',
  'attendance:mark_team',
  'attendance:manage_all',
  'visitors:manage',
  'reports:mandal:read',
  'reports:team:read',
]);

export type Permission = z.infer<typeof PermissionSchema>;

export const PLATFORM_ROLE_PERMISSIONS: Record<PlatformRole, readonly Permission[]> = {
  SUPER_ADMIN: [
    'platform:mandals:manage',
    'platform:audit:read',
    'platform:support:manage',
  ],
};

export const MANDAL_ROLE_PERMISSIONS: Record<MandalRole, readonly Permission[]> = {
  NIRIKSHAK: [
    'mandal:settings:manage',
    'mandal:karyakars:manage',
    'members:read',
    'members:create',
    'members:update',
    'members:transfer',
    'members:reactivate',
    'sabha:manage',
    'sabha:read',
    'attendance:mark_team',
    'attendance:manage_all',
    'visitors:manage',
    'reports:mandal:read',
    'reports:team:read',
  ],
  SAMPARK_KARYAKAR: [
    'members:read',
    'members:create',
    'members:update',
    'sabha:read',
    'attendance:mark_team',
    'reports:team:read',
  ],
};

export const SUPPORT_ACCESS_PERMISSIONS: readonly Permission[] = [
  'members:read',
  'sabha:read',
  'reports:mandal:read',
  'reports:team:read',
];
