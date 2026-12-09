import { z } from 'zod';
import {
  AttendanceStatusSchema,
  MandalStatusSchema,
  SabhaStatusSchema,
} from './enums.js';

export const UuidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

export const CreateMandalSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
});

export const UpdateMandalStatusSchema = z.object({
  status: MandalStatusSchema,
  reason: z.string().trim().min(3).max(500).optional(),
});

export const UpdateMandalSettingsSchema = z.object({
  sabhaWeekday: z.number().int().min(0).max(6),
  sabhaStartTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour format)'),
  sabhaEndTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour format)')
    .optional(),
  timezone: z.literal('Asia/Kolkata').default('Asia/Kolkata'),
});

export const CreateMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  phone: z.string().trim().min(7).max(20).optional(),
  email: z.string().trim().email().optional(),
  address: z.string().trim().max(300).optional(),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  assignedKaryakarId: UuidSchema.optional(),
});

export const CreateSabhaEventSchema = z.object({
  title: z.string().trim().min(2).max(150),
  sabhaDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour format)'),
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour format)')
    .optional(),
});

export const UpdateSabhaStatusSchema = z.object({
  status: SabhaStatusSchema,
});

export const MarkAttendanceItemSchema = z.object({
  memberId: UuidSchema,
  status: AttendanceStatusSchema,
});

export const MarkAttendanceBatchSchema = z.object({
  records: z.array(MarkAttendanceItemSchema).min(1).max(500),
});

export const UpsertSabhaVisitorsSchema = z.object({
  visitorCount: z.number().int().min(0).max(10000),
  notes: z.string().trim().max(500).optional(),
});
