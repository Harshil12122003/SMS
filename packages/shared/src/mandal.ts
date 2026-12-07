import { z } from 'zod';
import {
  AttendanceStatusSchema,
  MemberStatusSchema,
  MembershipStatusSchema,
  SabhaStatusSchema,
  StatusChangeTriggerSchema,
} from './enums.js';
import { UuidSchema } from './schemas.js';

export const UpdateMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  phone: z.string().trim().min(7).max(20).nullable().optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal('')),
  address: z.string().trim().max(300).nullable().optional(),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional(),
});

export const TransferMemberSchema = z.object({
  newKaryakarId: UuidSchema.nullable(),
  reason: z.string().trim().min(3).max(500).optional(),
});

export const ReactivateMemberSchema = z.object({
  reason: z.string().trim().min(5, 'Reactivation reason (min 5 chars) is required').max(500),
});

export const CreateKaryakarSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().email(),
  phone: z.string().trim().max(20).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72).optional().or(z.literal('')),
});

export const UpdateKaryakarSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
});

export const UpdateSabhaEventSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  sabhaDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional(),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour format)')
    .optional(),
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24-hour format)')
    .optional(),
});

export const MandalAttendanceUpdateSchema = z.object({
  sabhaEventId: UuidSchema,
  records: z
    .array(
      z.object({
        memberId: UuidSchema,
        status: AttendanceStatusSchema,
      })
    )
    .min(1)
    .max(500),
  correctionReason: z.string().trim().min(3).max(500).optional(),
});

export interface MandalMemberItem {
  id: string;
  mandalId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  joiningDate: string;
  assignedKaryakarId: string | null;
  assignedKaryakarName: string | null;
  assignedKaryakarActive: boolean;
  status: z.infer<typeof MemberStatusSchema>;
  deactivatedAt: string | null;
  deactivationReason: string | null;
  consecutiveAbsences: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemberAttendanceHistoryItem {
  attendanceId: string;
  sabhaEventId: string;
  sabhaTitle: string;
  sabhaDate: string;
  sabhaStatus: z.infer<typeof SabhaStatusSchema>;
  status: z.infer<typeof AttendanceStatusSchema>;
  markedAt: string | null;
}

export interface MemberAssignmentHistoryItem {
  id: string;
  previousKaryakarId: string | null;
  previousKaryakarName: string | null;
  newKaryakarId: string | null;
  newKaryakarName: string | null;
  reason: string | null;
  createdAt: string;
}

export interface MemberStatusHistoryItem {
  id: string;
  previousStatus: z.infer<typeof MemberStatusSchema>;
  newStatus: z.infer<typeof MemberStatusSchema>;
  reason: string;
  triggeredByType: z.infer<typeof StatusChangeTriggerSchema>;
  sabhaEventId: string | null;
  createdAt: string;
}

export interface MemberProfileData {
  member: MandalMemberItem;
  attendancePercentage: number;
  eligibleCompletedCount: number;
  presentCount: number;
  attendanceHistory: MemberAttendanceHistoryItem[];
  assignmentHistory: MemberAssignmentHistoryItem[];
  statusHistory: MemberStatusHistoryItem[];
}

export interface MandalKaryakarItem {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: z.infer<typeof MembershipStatusSchema>;
  assignedMemberCount: number;
  teamAttendancePercentage: number;
  createdAt: string;
}

export interface KaryakarProfileData {
  karyakar: MandalKaryakarItem;
  members: MandalMemberItem[];
  teamHistory: {
    sabhaEventId: string;
    title: string;
    sabhaDate: string;
    presentCount: number;
    eligibleCount: number;
    percentage: number;
  }[];
}

export interface MandalSabhaEventItem {
  id: string;
  mandalId: string;
  title: string;
  sabhaDate: string;
  startTime: string;
  endTime?: string | null;
  timezone: 'Asia/Kolkata';
  status: z.infer<typeof SabhaStatusSchema>;
  presentCount: number;
  absentCount: number;
  pendingCount: number;
  visitorCount: number;
  finalizedAt: string | null;
  createdAt: string;
}

export interface SabhaAttendanceRow {
  memberId: string;
  memberName: string;
  phone: string | null;
  joiningDate: string;
  memberStatus: z.infer<typeof MemberStatusSchema>;
  assignedKaryakarId: string | null;
  assignedKaryakarName: string | null;
  attendanceStatus: z.infer<typeof AttendanceStatusSchema>;
  markedAt: string | null;
}

export interface SabhaAttendanceDetail {
  sabha: MandalSabhaEventItem;
  rows: SabhaAttendanceRow[];
  summary: {
    totalEligible: number;
    present: number;
    absent: number;
    pending: number;
    attendancePercentage: number;
  };
}

export interface MandalVisitorRecord {
  id: string;
  sabhaEventId: string;
  sabhaTitle: string;
  sabhaDate: string;
  sabhaStatus: z.infer<typeof SabhaStatusSchema>;
  visitorCount: number;
  notes: string | null;
  updatedAt: string;
}

export interface MandalReportsData {
  overallAttendancePercentage: number;
  totalCompletedSabhas: number;
  activeMembers: number;
  inactiveMembers: number;
  teamRankings: {
    rank: number;
    karyakarId: string;
    karyakarName: string;
    memberCount: number;
    presentMemberEvents: number;
    eligibleMemberEvents: number;
    attendancePercentage: number;
    onTimeCount: number;
    lateCount: number;
    punctualityPercentage: number;
    lastMarkedAt: string | null;
    markingDurationMinutes: number | null;
  }[];
  memberStats: {
    rank: number;
    memberId: string;
    fullName: string;
    karyakarName: string | null;
    status: z.infer<typeof MemberStatusSchema>;
    presentCount: number;
    eligibleCount: number;
    attendancePercentage: number;
    onTimeCount: number;
    lateCount: number;
    punctualityPercentage: number;
    avgArrivalOffsetMinutes: number | null;
    lastMarkedAt: string | null;
    consecutiveAbsences: number;
    attendedSabhaIds: string[];
    onTimeSabhaIds: string[];
  }[];
  sabhaBreakdown: {
    sabhaEventId: string;
    title: string;
    sabhaDate: string;
    startTime: string;
    status: z.infer<typeof SabhaStatusSchema>;
    totalEligible: number;
    presentCount: number;
    absentCount: number;
    pendingCount: number;
    onTimeCount: number;
    lateCount: number;
    attendancePercentage: number;
    visitorCount: number;
    firstMarkedAt: string | null;
    lastMarkedAt: string | null;
    markingDurationMinutes: number | null;
  }[];
  sabhaHistory: MandalSabhaEventItem[];
  monthlyTrends: { month: string; attendancePercentage: number; totalVisitors: number }[];
  absenceWarnings: MandalMemberItem[];
}

export interface MandalDashboardData {
  stats: {
    activeMembers: number;
    inactiveMembers: number;
    activeKaryakars: number;
    latestSabhaDate: string | null;
    latestSabhaAttendancePercentage: number | null;
    membersWithAbsenceWarnings: number;
    unassignedMembersCount: number;
  };
  monthlyTrend: { month: string; attendancePercentage: number }[];
  absenceWarnings: MandalMemberItem[];
  unassignedMembers: MandalMemberItem[];
  recentSabhas: MandalSabhaEventItem[];
  recentActivities: {
    id: string;
    actorName: string;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
  }[];
}

export interface MandalSettingsData {
  mandalId: string;
  sabhaWeekday: number;
  sabhaStartTime: string;
  sabhaEndTime?: string;
  timezone: 'Asia/Kolkata';
  autoDeactivateAbsences: number;
  updatedAt: string;
}
