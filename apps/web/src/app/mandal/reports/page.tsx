'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { MandalReportsData } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { KpiGridSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { Award, Calendar, Download, FileSpreadsheet, Users } from 'lucide-react';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

type ReportTab = 'MEMBERS' | 'SABHAS' | 'KARYAKARS';
type ReportFilter = 'ALL' | 'WARNINGS';

export default function MandalReportsPage() {
  const { session, me, selectedMandal } = useAuth();
  const [activeTab, setActiveTab] = useState<ReportTab>('MEMBERS');
  const [search, setSearch] = useState('');
  const [karyakarFilter, setKaryakarFilter] = useState('');
  const [sabhaFilter, setSabhaFilter] = useState('');
  const [reportFilter, setReportFilter] = useState<ReportFilter>('ALL');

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

  const filteredMembers = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();

    return data.memberStats.filter((m) => {
      if (term) {
        const matchName = m.fullName.toLowerCase().includes(term);
        const matchKar = (m.karyakarName ?? '').toLowerCase().includes(term);
        if (!matchName && !matchKar) return false;
      }
      if (karyakarFilter && m.karyakarName !== karyakarFilter) return false;
      if (sabhaFilter && !m.attendedSabhaIds.includes(sabhaFilter)) {
        return false;
      }
      if (reportFilter === 'WARNINGS' && m.consecutiveAbsences < 2) {
        return false;
      }
      return true;
    });
  }, [data, karyakarFilter, reportFilter, sabhaFilter, search]);

  function handleExportCsv() {
    if (!data) return;
    const rows: string[] = [
      [
        'Rank',
        'Haribhakt',
        'Sampark Karyakar',
        'Sabhas Attended',
        'Eligible Sabhas',
        'Attendance %',
        'Absence Streak',
        'Status',
      ].join(','),
      ...filteredMembers.map((m) =>
        [
          m.rank,
          `"${m.fullName.replace(/"/g, '""')}"`,
          `"${(m.karyakarName ?? 'Unassigned').replace(/"/g, '""')}"`,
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
    link.download = `mandal-attendance-rank-${new Date().toISOString().slice(0, 10)}.csv`;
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
            className="hidden min-h-[36px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#231F20] transition-colors hover:border-[#E69B24] hover:bg-[#FFF8EE] sm:inline-flex"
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
        <div className="space-y-5">
          {/* Compact Search + Filter Bar */}
          <MobileSearchFilterBar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search Haribhakt or Karyakar..."
            activeFilterCount={
              (karyakarFilter ? 1 : 0) + (sabhaFilter ? 1 : 0) + (reportFilter !== 'ALL' ? 1 : 0)
            }
            onClearFilters={() => {
              setKaryakarFilter('');
              setSabhaFilter('');
              setReportFilter('ALL');
            }}
            trailingAction={
              <button
                type="button"
                onClick={handleExportCsv}
                aria-label="Download Excel CSV"
                title="Download Excel (CSV)"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 active:scale-95"
              >
                <FileSpreadsheet className="h-4 w-4" />
              </button>
            }
            filters={
              <>
                <select
                  value={karyakarFilter}
                  onChange={(e) => setKaryakarFilter(e.target.value)}
                  className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-44"
                >
                  <option value="">All Karyakars</option>
                  {data.teamRankings.map((k) => (
                    <option key={k.karyakarId} value={k.karyakarName}>
                      {k.karyakarName}
                    </option>
                  ))}
                </select>
                <select
                  value={sabhaFilter}
                  onChange={(e) => setSabhaFilter(e.target.value)}
                  className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-48"
                >
                  <option value="">All Completed Sabhas</option>
                  {data.sabhaBreakdown
                    .filter((s) => s.status === 'COMPLETED')
                    .map((s) => (
                      <option key={s.sabhaEventId} value={s.sabhaEventId}>
                        {s.sabhaDate} — {s.title}
                      </option>
                    ))}
                </select>
                <select
                  value={reportFilter}
                  onChange={(e) => setReportFilter(e.target.value as ReportFilter)}
                  className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-44"
                >
                  <option value="ALL">All Haribhakto</option>
                  <option value="WARNINGS">Absence Warnings (2+)</option>
                </select>
              </>
            }
          />

          {/* KPI Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-xs text-stone-500">Overall Attendance</p>
              <p className="mt-1 text-2xl font-bold text-[#231F20]">
                {data.overallAttendancePercentage}%
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-xs text-stone-500">Completed Sabhas</p>
              <p className="mt-1 text-2xl font-bold text-[#231F20]">
                {data.totalCompletedSabhas}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="text-xs text-emerald-800">Active Haribhakto</p>
              <p className="mt-1 text-2xl font-bold text-emerald-900">{data.activeMembers}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <p className="text-xs text-amber-800">Absence Warnings (2+)</p>
              <p className="mt-1 text-2xl font-bold text-amber-900">
                {data.absenceWarnings.length}
              </p>
            </div>
          </div>

          <p className="text-xs text-stone-500">
            Attendance Rank is ordered by overall <strong>Attendance %</strong>, total Sabhas attended, and lowest absence streak.
          </p>

          {/* Report View Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'MEMBERS', label: `Haribhakt Rank (${filteredMembers.length})`, icon: Award },
                { id: 'SABHAS', label: `Sabha Breakdown (${data.sabhaBreakdown.length})`, icon: Calendar },
                { id: 'KARYAKARS', label: `Karyakar Teams (${data.teamRankings.length})`, icon: Users },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-[#231F20] text-white'
                      : 'border border-stone-200 bg-white text-stone-700 hover:bg-[#FFF8EE]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#FBBF24]' : 'text-stone-400'}`} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Ranked Haribhakto */}
          {activeTab === 'MEMBERS' && (
            <>
              {/* Compact Mobile List */}
              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
                {filteredMembers.length === 0 ? (
                  <div className="p-6 text-center text-sm text-stone-500">
                    No Haribhakto match the selected filters.
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {filteredMembers.map((m) => (
                      <Link
                        key={m.memberId}
                        href={`/mandal/members/${m.memberId}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FFFDF9]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <InitialsAvatar
                            name={m.fullName}
                            tone={m.consecutiveAbsences >= 3 ? 'red' : m.consecutiveAbsences >= 2 ? 'amber' : 'default'}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#231F20]">
                              <span className="mr-1.5 text-xs font-bold text-[#B45309]">#{m.rank}</span>
                              {m.fullName}
                            </p>
                            <p className="truncate text-xs text-stone-500">
                              {m.karyakarName ?? 'Unassigned'} · {m.presentCount}/{m.eligibleCount} Sabhas
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-emerald-700">{m.attendancePercentage}%</p>
                          <p className="text-[11px] text-stone-500">
                            {m.consecutiveAbsences >= 2 ? `Streak ${m.consecutiveAbsences}` : m.status}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Desktop Flat Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white md:block">
                <table className="min-w-full divide-y divide-stone-200 text-xs">
                  <thead className="bg-[#FFFDF9] text-left font-semibold uppercase text-stone-500">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Haribhakt</th>
                      <th className="px-4 py-3">Sampark Karyakar</th>
                      <th className="px-4 py-3">Sabhas Attended</th>
                      <th className="px-4 py-3">Attendance %</th>
                      <th className="px-4 py-3">Absence Streak</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredMembers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                          No Haribhakto match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredMembers.map((m) => (
                        <tr key={m.memberId} className="hover:bg-[#FFFDF9]">
                          <td className="px-4 py-2.5 font-bold text-[#B45309]">#{m.rank}</td>
                          <td className="px-4 py-2.5 font-semibold text-[#231F20]">
                            <Link href={`/mandal/members/${m.memberId}`} className="hover:underline">
                              {m.fullName}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5 text-stone-600">
                            {m.karyakarName ?? 'Unassigned'}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#231F20]">
                            {m.presentCount} / {m.eligibleCount}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-[#231F20]">
                            {m.attendancePercentage}%
                          </td>
                          <td className={`px-4 py-2.5 font-semibold ${m.consecutiveAbsences >= 2 ? 'text-amber-700' : 'text-stone-600'}`}>
                            {m.consecutiveAbsences}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={m.status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* TAB 2: All Sabhas Breakdown */}
          {activeTab === 'SABHAS' && (
            <>
              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
                <div className="divide-y divide-stone-100">
                  {data.sabhaBreakdown.map((s) => (
                    <div key={s.sabhaEventId} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <InitialsAvatar
                          name={s.title}
                          tone={s.status === 'OPEN' ? 'amber' : s.status === 'COMPLETED' ? 'emerald' : 'default'}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#231F20]">{s.title}</p>
                          <p className="truncate text-xs text-stone-500">
                            {s.sabhaDate} · {s.startTime} · Visitors: {s.visitorCount}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            P: {s.presentCount} · A: {s.absentCount} · Pend: {s.pendingCount}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold text-emerald-700">{s.attendancePercentage}%</p>
                        <div className="mt-0.5">
                          <StatusBadge status={s.status} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white md:block">
                <table className="min-w-full divide-y divide-stone-200 text-xs">
                  <thead className="bg-[#FFFDF9] text-left font-semibold uppercase text-stone-500">
                    <tr>
                      <th className="px-4 py-3">Sabha</th>
                      <th className="px-4 py-3">Date &amp; Start (IST)</th>
                      <th className="px-4 py-3">Attendance %</th>
                      <th className="px-4 py-3">Present / Absent / Pending</th>
                      <th className="px-4 py-3">Visitors</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.sabhaBreakdown.map((s) => (
                      <tr key={s.sabhaEventId} className="hover:bg-[#FFFDF9]">
                        <td className="px-4 py-2.5 font-semibold text-[#231F20]">{s.title}</td>
                        <td className="px-4 py-2.5 text-stone-600">
                          {s.sabhaDate} · {s.startTime}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-[#231F20]">
                          {s.attendancePercentage}% ({s.presentCount}/{s.totalEligible})
                        </td>
                        <td className="px-4 py-2.5 text-stone-600">
                          {s.presentCount} / {s.absentCount} / {s.pendingCount}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[#231F20]">{s.visitorCount}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={s.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* TAB 3: Sampark Karyakar Teams */}
          {activeTab === 'KARYAKARS' && (
            <>
              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
                <div className="divide-y divide-stone-100">
                  {data.teamRankings.map((t) => (
                    <Link
                      key={t.karyakarId}
                      href={`/mandal/karyakars/${t.karyakarId}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FFFDF9]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <InitialsAvatar name={t.karyakarName} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#231F20]">
                            <span className="mr-1.5 text-xs font-bold text-[#B45309]">#{t.rank}</span>
                            {t.karyakarName}
                          </p>
                          <p className="truncate text-xs text-stone-500">
                            {t.memberCount} Haribhakto · {t.presentMemberEvents}/{t.eligibleMemberEvents} attended
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-bold text-emerald-700">
                        {t.attendancePercentage}%
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white md:block">
                <table className="min-w-full divide-y divide-stone-200 text-xs">
                  <thead className="bg-[#FFFDF9] text-left font-semibold uppercase text-stone-500">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Sampark Karyakar</th>
                      <th className="px-4 py-3">Members</th>
                      <th className="px-4 py-3">Attendance %</th>
                      <th className="px-4 py-3">Attended / Eligible</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.teamRankings.map((t) => (
                      <tr key={t.karyakarId} className="hover:bg-[#FFFDF9]">
                        <td className="px-4 py-2.5 font-bold text-[#B45309]">#{t.rank}</td>
                        <td className="px-4 py-2.5 font-semibold text-[#231F20]">
                          <Link href={`/mandal/karyakars/${t.karyakarId}`} className="hover:underline">
                            {t.karyakarName}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5">{t.memberCount}</td>
                        <td className="px-4 py-2.5 font-bold text-[#231F20]">
                          {t.attendancePercentage}%
                        </td>
                        <td className="px-4 py-2.5 text-stone-600">
                          {t.presentMemberEvents} / {t.eligibleMemberEvents}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </MandalLayout>
  );
}
