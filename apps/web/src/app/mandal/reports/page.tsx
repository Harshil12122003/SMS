'use client';

import React from 'react';
import Link from 'next/link';
import type { MandalReportsData } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { KpiGridSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { Download } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

export default function MandalReportsPage() {
  const { session, me, selectedMandal } = useAuth();
  const { data, loading } = useCachedQuery<MandalReportsData>(
    me?.user.id && selectedMandal?.mandalId
      ? `${me.user.id}:${selectedMandal.mandalId}:mandal:reports`
      : null,
    () =>
      apiFetch<MandalReportsData>('/api/v1/mandal/reports', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && me?.user.id && selectedMandal?.mandalId), ttlMs: 30_000 }
  );

  function handleExportCsv() {
    if (!data) return;
    const rows: string[] = [
      ['Rank', 'Karyakar', 'Members', 'Present Events', 'Eligible Events', 'Attendance %'].join(','),
      ...data.teamRankings.map((t, idx) =>
        [
          idx + 1,
          `"${t.karyakarName.replace(/"/g, '""')}"`,
          t.memberCount,
          t.presentMemberEvents,
          t.eligibleMemberEvents,
          `${t.attendancePercentage}%`,
        ].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mandal-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <MandalLayout
      title="Rankings & Reports"
      breadcrumb="Reports"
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
          <KpiGridSkeleton count={4} />
          <TableSkeleton rows={5} cols={5} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Overall Mandal Attendance</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.overallAttendancePercentage}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Completed Sabhas</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.totalCompletedSabhas}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Active / Inactive Members</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {data.activeMembers} / {data.inactiveMembers}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
              <p className="text-xs text-amber-800">Absence Warnings (2+)</p>
              <p className="mt-1 text-2xl font-bold text-amber-900">
                {data.absenceWarnings.length}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Percentages are calculated strictly within {selectedMandal?.mandalName} across
            eligible COMPLETED Sabhas on or after each member&apos;s joining date.
            CANCELLED events and PENDING records do not count as absences.
          </p>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Team-Wise Attendance Ranking
              </h2>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {data.teamRankings.length === 0 ? (
                  <p className="text-slate-500">No Karyakar teams yet.</p>
                ) : (
                  data.teamRankings.map((t, idx) => (
                    <div key={t.karyakarId} className="flex items-center justify-between py-2.5">
                      <div>
                        <span className="mr-2 font-bold text-slate-400">#{idx + 1}</span>
                        <Link
                          href={`/mandal/karyakars/${t.karyakarId}`}
                          className="font-semibold text-slate-900 hover:underline"
                        >
                          {t.karyakarName}
                        </Link>
                        <p className="text-slate-500">
                          {t.memberCount} members · {t.presentMemberEvents}/{t.eligibleMemberEvents}{' '}
                          member-events
                        </p>
                      </div>
                      <span className="text-sm font-bold text-slate-900">
                        {t.attendancePercentage}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Consecutive Absence Warnings
              </h2>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {data.absenceWarnings.length === 0 ? (
                  <p className="text-slate-500">No active members with 2+ consecutive absences.</p>
                ) : (
                  data.absenceWarnings.map((m) => (
                    <div key={m.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <Link
                          href={`/mandal/members/${m.id}`}
                          className="font-semibold text-slate-900 hover:underline"
                        >
                          {m.fullName}
                        </Link>
                        <p className="text-slate-500">
                          Karyakar: {m.assignedKaryakarName ?? 'Unassigned'}
                        </p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                        {m.consecutiveAbsences} absences
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Member Attendance Statistics</h2>
            </div>
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Karyakar</th>
                  <th className="px-4 py-3">Present / Eligible</th>
                  <th className="px-4 py-3">Percentage</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.memberStats.map((m) => (
                  <tr key={m.memberId}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{m.fullName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{m.karyakarName ?? 'Unassigned'}</td>
                    <td className="px-4 py-2.5">
                      {m.presentCount} / {m.eligibleCount}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{m.attendancePercentage}%</td>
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
    </MandalLayout>
  );
}
