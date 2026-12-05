import { z } from 'zod';
import {
  MandalRoleSchema,
  MandalStatusSchema,
  MembershipStatusSchema,
  PlatformRoleSchema,
} from './enums.js';
import { UuidSchema } from './schemas.js';

export const PlatformMandalSchema = z.object({
  id: UuidSchema,
  name: z.string(),
  slug: z.string(),
  address: z.string().nullable(),
  city: z.string(),
  state: z.string(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  status: MandalStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  nirikshak: z
    .object({
      userId: UuidSchema,
      fullName: z.string(),
      email: z.string(),
      phone: z.string().nullable(),
      membershipStatus: MembershipStatusSchema,
    })
    .nullable(),
  settings: z
    .object({
      sabhaWeekday: z.number().int().min(0).max(6),
      sabhaStartTime: z.string(),
      timezone: z.literal('Asia/Kolkata'),
      autoDeactivateAbsences: z.number().int(),
    })
    .nullable(),
});
export type PlatformMandal = z.infer<typeof PlatformMandalSchema>;

export const CreateMandalWorkflowSchema = z.object({
  mandal: z.object({
    name: z.string().trim().min(2).max(120),
    code: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9-]+$/, 'Code must contain lowercase letters, numbers, and hyphens only'),
    address: z.string().trim().max(300).optional(),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    contactName: z.string().trim().max(120).optional(),
    contactPhone: z.string().trim().max(20).optional(),
    contactEmail: z.string().trim().email().optional().or(z.literal('')),
  }),
  nirikshak: z.object({
    email: z.string().trim().email(),
    fullName: z.string().trim().min(2).max(150),
    phone: z.string().trim().max(20).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(72).optional().or(z.literal('')),
  }),
  settings: z.object({
    sabhaWeekday: z.number().int().min(0).max(6),
    sabhaStartTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour format)'),
    timezone: z.literal('Asia/Kolkata').default('Asia/Kolkata'),
  }),
});
export type CreateMandalWorkflowInput = z.infer<typeof CreateMandalWorkflowSchema>;

export const UpdatePlatformMandalSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(100).optional(),
  contactName: z.string().trim().max(120).nullable().optional(),
  contactPhone: z.string().trim().max(20).nullable().optional(),
  contactEmail: z.string().trim().email().nullable().optional().or(z.literal('')),
});

export const MandalLifecycleReasonSchema = z.object({
  reason: z.string().trim().min(5, 'Confirmation reason (min 5 chars) is required').max(500),
});

export const AssignNirikshakSchema = z.object({
  email: z.string().trim().email(),
  fullName: z.string().trim().min(2).max(150),
  phone: z.string().trim().max(20).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72).optional().or(z.literal('')),
});

export const ToggleMembershipStatusSchema = z.object({
  status: MembershipStatusSchema,
});

export const ToggleUserActiveSchema = z.object({
  isActive: z.boolean(),
});

export const CreateSupportAccessSchema = z.object({
  mandalId: UuidSchema,
  reason: z.string().trim().min(10, 'Detailed reason (min 10 chars) is required').max(500),
  durationMinutes: z.number().int().min(15).max(240),
});

export const UpdatePlatformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(120).optional(),
  supportSessionMaxMinutes: z.number().int().min(15).max(480).optional(),
  maintenanceMode: z.boolean().optional(),
});

export interface PlatformNirikshakItem {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  mandalId: string;
  mandalName: string;
  mandalCode: string;
  mandalStatus: z.infer<typeof MandalStatusSchema>;
  membershipStatus: z.infer<typeof MembershipStatusSchema>;
  createdAt: string;
}

export interface PlatformUserItem {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  platformRoles: z.infer<typeof PlatformRoleSchema>[];
  memberships: {
    mandalId: string;
    mandalName: string;
    role: z.infer<typeof MandalRoleSchema>;
    status: z.infer<typeof MembershipStatusSchema>;
  }[];
  createdAt: string;
}

export interface SupportAccessSessionItem {
  id: string;
  superAdminUserId: string;
  superAdminName: string;
  mandalId: string;
  mandalName: string;
  reason: string;
  grantedAt: string;
  expiresAt: string;
  revokedAt: string | null;
  computedStatus: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}

export interface PlatformActivityLogItem {
  id: string;
  mandalId: string | null;
  mandalName: string | null;
  actorUserId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PlatformSettingsData {
  platformName: string;
  supportSessionMaxMinutes: number;
  maintenanceMode: boolean;
  updatedAt: string;
}

export interface PlatformOverviewData {
  stats: {
    totalMandals: number;
    activeMandals: number;
    suspendedMandals: number;
    archivedMandals: number;
    totalNirikshaks: number;
    totalUsers: number;
  };
  creationTrends: { month: string; count: number }[];
  recentMandals: PlatformMandal[];
  recentActivities: PlatformActivityLogItem[];
}
