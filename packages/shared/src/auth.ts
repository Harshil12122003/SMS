import { z } from 'zod';
import {
  MandalRoleSchema,
  MandalStatusSchema,
  MembershipStatusSchema,
  PlatformRoleSchema,
} from './enums.js';
import { PermissionSchema } from './permissions.js';
import { UuidSchema } from './schemas.js';

export const SelectMandalRequestSchema = z.object({
  mandalId: UuidSchema,
});

export const MandalMembershipSummarySchema = z.object({
  membershipId: UuidSchema,
  mandalId: UuidSchema,
  mandalName: z.string(),
  mandalSlug: z.string(),
  city: z.string(),
  state: z.string(),
  mandalStatus: MandalStatusSchema,
  role: MandalRoleSchema,
  membershipStatus: MembershipStatusSchema,
});
export type MandalMembershipSummary = z.infer<typeof MandalMembershipSummarySchema>;

export const AuthenticatedUserSchema = z.object({
  id: UuidSchema,
  email: z.string().email(),
  fullName: z.string(),
  phone: z.string().nullable(),
  isActive: z.boolean(),
});
export type AuthenticatedUser = z.infer<typeof AuthenticatedUserSchema>;

export const MeResponseSchema = z.object({
  user: AuthenticatedUserSchema,
  platformRoles: z.array(PlatformRoleSchema),
  mandalMemberships: z.array(MandalMembershipSummarySchema),
  recommendedRoute: z.enum([
    '/platform',
    '/mandal',
    '/karyakar',
    '/select-mandal',
    '/access-denied',
  ]),
  defaultMandalId: UuidSchema.nullable(),
  defaultMandal: MandalMembershipSummarySchema.nullable().optional(),
  defaultMandalPermissions: z.array(PermissionSchema).optional(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const SelectMandalResponseSchema = z.object({
  mandal: MandalMembershipSummarySchema,
  permissions: z.array(PermissionSchema),
  redirectTo: z.enum(['/mandal', '/karyakar']),
});
export type SelectMandalResponse = z.infer<typeof SelectMandalResponseSchema>;
