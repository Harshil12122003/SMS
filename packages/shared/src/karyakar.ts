import { z } from 'zod';
import { AttendanceStatusSchema, MemberStatusSchema, SabhaStatusSchema } from './enums.js';
import { UuidSchema } from './schemas.js';
import type { MandalMemberItem, MandalSabhaEventItem, MemberAttendanceHistoryItem } from './mandal.js';

export const KaryakarMarkAttendanceSchema = z.object({
  records: z
    .array(
      z.object({
        memberId: UuidSchema,
        status: AttendanceStatusSchema,
        expectedUpdatedAt: z.string().nullable().optional(),
      })
    )
    .min(1)
    .max(200),
});
export type KaryakarMarkAttendanceInput = z.infer<typeof KaryakarMarkAttendanceSchema>;

export interface KaryakarDashboardData {
  stats: {
    assignedActiveMembers: number;
    latestSabhaDate: string | null;
    latestTeamAttendancePercentage: number | null;
    membersWithAbsenceWarnings: number;
    pendingAttendanceCount: number;
  };
  monthlyTrend: { month: string; attendancePercentage: number }[];
  recentSabhas: {
    sabhaEventId: string;
    title: string;
    sabhaDate: string;
    status: z.infer<typeof SabhaStatusSchema>;
    presentCount: number;
    absentCount: number;
    pendingCount: number;
    attendancePercentage: number;
  }[];
  upcomingSabha: MandalSabhaEventItem | null;
}

export interface KaryakarMemberProfileData {
  member: MandalMemberItem;
  attendancePercentage: number;
  eligibleCompletedCount: number;
  presentCount: number;
  attendanceHistory: MemberAttendanceHistoryItem[];
}

export interface KaryakarAttendanceRow {
  memberId: string;
  memberName: string;
  phone: string | null;
  joiningDate: string;
  status: z.infer<typeof AttendanceStatusSchema>;
  updatedAt: string | null;
}

export interface KaryakarSabhaAttendanceData {
  sabha: MandalSabhaEventItem;
  isEditable: boolean;
  rows: KaryakarAttendanceRow[];
  summary: {
    totalEligible: number;
    present: number;
    absent: number;
    pending: number;
  };
}

export interface KaryakarHistoryItem {
  sabhaEventId: string;
  title: string;
  sabhaDate: string;
  status: z.infer<typeof SabhaStatusSchema>;
  totalEligible: number;
  presentCount: number;
  absentCount: number;
  pendingCount: number;
  attendancePercentage: number;
}

export interface KaryakarPerformanceData {
  teamAttendancePercentage: number;
  presentMemberEvents: number;
  eligibleMemberEvents: number;
  memberPerformance: {
    memberId: string;
    fullName: string;
    status: z.infer<typeof MemberStatusSchema>;
    presentCount: number;
    eligibleCount: number;
    attendancePercentage: number;
    consecutiveAbsences: number;
  }[];
  sabhaPerformance: KaryakarHistoryItem[];
  monthlyTrend: { month: string; attendancePercentage: number }[];
  followUpNeeded: MandalMemberItem[];
}

export interface KaryakarAbsenceWarningItem {
  memberId: string;
  fullName: string;
  consecutiveAbsences: number;
  lastPresentDate: string | null;
  mostRecentEligibleDate: string | null;
  warningLevel: 'WATCH' | 'CRITICAL';
}
