'use client';

import React from 'react';
import Link from 'next/link';
import type { KaryakarPerformanceData } from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { KpiGridSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { Download } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

export default function KaryakarPerformancePage() {
  const { session, me, selectedMandal } = useAuth();
  const { data, loading } = useCachedQuery<KaryakarPerformanceData>(
    me?.user.id && selectedMandal?.mandalId
      ? `${me.user.id}:${selectedMandal.mandalId}:karyakar:performance`
      : null,
    () =>
      apiFetch<KaryakarPerformanceData>('/api/v1/karyakar/performance', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && me?.user.id && selectedMandal?.mandalId), ttlMs: 30_000 }
  );

  function handleExportCsv() {
    if (!data) return;
    const rows: string[] = [
      ['Member', 'Present', 'Eligible', 'Percentage', 'Absence Streak', 'Status'].join(','),
      ...data.memberPerformance.map((m) =>
        [
          `"${m.fullName.replace(/"/g, '""')}"`,
          m.presentCount,
          m.eligibleCount,
          `${m.attendancePercentage}%`,
          m.consecutiveAbsences,
          m.status,
        ].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `team-performance-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <KaryakarLayout
      title="Team Performance"
      breadcrumb="Team Performance"
      actions={
        data ? (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#231F20] transition-colors hover:border-[#E69B24] hover:bg-[#FFF8EE]"
          >
            <Download className="h-3.5 w-3.5 text-[#D97706]" />
            Export CSV
          </button>
        ) : undefined
      }
    >
      {loading || !data ? (
        <div className="space-y-6">
          <KpiGridSkeleton count={3} />
          <TableSkeleton rows={5} cols={5} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Team Attendance Percentage</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.teamAttendancePercentage}%
              </p>
              <p className="text-xs text-slate-500">
                {data.presentMemberEvents} / {data.eligibleMemberEvents} eligible member-events
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Completed Sabhas</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.sabhaPerformance.length}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
              <p className="text-xs text-amber-800">Members Needing Follow-Up</p>
              <p className="mt-1 text-2xl font-bold text-amber-900">
                {data.followUpNeeded.length}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Team performance is calculated strictly across your assigned Haribhakto for eligible
            COMPLETED Sabhas. Cancelled events and PENDING entries do not count as absences.
          </p>

          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Member-Wise Attendance</h2>
            </div>
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Present / Eligible</th>
                  <th className="px-4 py-3">Percentage</th>
                  <th className="px-4 py-3">Absence Streak</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.memberPerformance.map((m) => (
                  <tr key={m.memberId}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <Link href={`/karyakar/members/${m.memberId}`} className="hover:underline">
                        {m.fullName}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">
                      {m.presentCount} / {m.eligibleCount}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{m.attendancePercentage}%</td>
                    <td className="px-4 py-2.5">{m.consecutiveAbsences}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </KaryakarLayout>
  );
}
