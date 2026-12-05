import type { AttendanceStatus, SabhaStatus } from '@baps-sabha/shared';
import { AUTO_DEACTIVATE_CONSECUTIVE_ABSENCES } from '@baps-sabha/shared';

export interface EngineSabhaEvent {
  id: string;
  sabhaDate: string;
  status: SabhaStatus;
  createdAt?: string;
}

export interface EngineAttendanceRecord {
  sabhaEventId: string;
  memberId: string;
  status: AttendanceStatus;
}

export interface MemberAttendanceMetrics {
  eligibleCompletedCount: number;
  presentCount: number;
  attendancePercentage: number;
  consecutiveAbsences: number;
  shouldAutoDeactivate: boolean;
}

export function computeMemberMetrics(
  joiningDate: string,
  currentStatus: 'ACTIVE' | 'DEACTIVATED',
  allEvents: EngineSabhaEvent[],
  attendanceByEventId: Map<string, AttendanceStatus>,
  threshold: number = AUTO_DEACTIVATE_CONSECUTIVE_ABSENCES
): MemberAttendanceMetrics {
  // Only COMPLETED events on or after joiningDate are eligible; CANCELLED/OPEN/SCHEDULED are excluded.
  const eligibleCompleted = allEvents
    .filter((e) => e.status === 'COMPLETED' && e.sabhaDate >= joiningDate)
    .sort((a, b) => b.sabhaDate.localeCompare(a.sabhaDate));

  let presentCount = 0;
  for (const ev of eligibleCompleted) {
    if (attendanceByEventId.get(ev.id) === 'PRESENT') {
      presentCount += 1;
    }
  }

  let consecutiveAbsences = 0;
  for (const ev of eligibleCompleted) {
    const st = attendanceByEventId.get(ev.id) ?? 'PENDING';
    if (st === 'PRESENT') {
      break;
    }
    if (st === 'ABSENT') {
      consecutiveAbsences += 1;
    }
    // PENDING does not increment and does not break the streak
  }

  const eligibleCompletedCount = eligibleCompleted.length;
  const attendancePercentage =
    eligibleCompletedCount === 0
      ? 0
      : Math.round((presentCount / eligibleCompletedCount) * 1000) / 10;

  return {
    eligibleCompletedCount,
    presentCount,
    attendancePercentage,
    consecutiveAbsences,
    shouldAutoDeactivate: currentStatus === 'ACTIVE' && consecutiveAbsences >= threshold,
  };
}

export function computeTeamMetrics(
  members: { id: string; joiningDate: string }[],
  allEvents: EngineSabhaEvent[],
  attendanceRows: EngineAttendanceRecord[]
): { presentMemberEvents: number; eligibleMemberEvents: number; attendancePercentage: number } {
  const completedEvents = allEvents.filter((e) => e.status === 'COMPLETED');
  const attLookup = new Map<string, AttendanceStatus>();
  for (const row of attendanceRows) {
    attLookup.set(`${row.sabhaEventId}:${row.memberId}`, row.status);
  }

  let presentMemberEvents = 0;
  let eligibleMemberEvents = 0;

  for (const member of members) {
    for (const ev of completedEvents) {
      if (ev.sabhaDate >= member.joiningDate) {
        eligibleMemberEvents += 1;
        if (attLookup.get(`${ev.id}:${member.id}`) === 'PRESENT') {
          presentMemberEvents += 1;
        }
      }
    }
  }

  const attendancePercentage =
    eligibleMemberEvents === 0
      ? 0
      : Math.round((presentMemberEvents / eligibleMemberEvents) * 1000) / 10;

  return { presentMemberEvents, eligibleMemberEvents, attendancePercentage };
}
