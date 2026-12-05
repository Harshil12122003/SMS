import { z } from 'zod';

export const PlatformRoleSchema = z.enum(['SUPER_ADMIN']);
export type PlatformRole = z.infer<typeof PlatformRoleSchema>;

export const MandalStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']);
export type MandalStatus = z.infer<typeof MandalStatusSchema>;

export const MandalRoleSchema = z.enum(['NIRIKSHAK', 'SAMPARK_KARYAKAR']);
export type MandalRole = z.infer<typeof MandalRoleSchema>;

export const MembershipStatusSchema = z.enum(['ACTIVE', 'INACTIVE']);
export type MembershipStatus = z.infer<typeof MembershipStatusSchema>;

export const MemberStatusSchema = z.enum(['ACTIVE', 'DEACTIVATED']);
export type MemberStatus = z.infer<typeof MemberStatusSchema>;

export const SabhaStatusSchema = z.enum([
  'SCHEDULED',
  'OPEN',
  'COMPLETED',
  'CANCELLED',
]);
export type SabhaStatus = z.infer<typeof SabhaStatusSchema>;

export const AttendanceStatusSchema = z.enum(['PRESENT', 'ABSENT', 'PENDING']);
export type AttendanceStatus = z.infer<typeof AttendanceStatusSchema>;

export const StatusChangeTriggerSchema = z.enum(['SYSTEM_AUTO', 'USER']);
export type StatusChangeTrigger = z.infer<typeof StatusChangeTriggerSchema>;

export const DEFAULT_TIMEZONE = 'Asia/Kolkata' as const;
export const AUTO_DEACTIVATE_CONSECUTIVE_ABSENCES = 4 as const;
