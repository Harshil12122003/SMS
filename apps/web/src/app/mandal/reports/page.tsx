'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { MandalReportsData } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { KpiGridSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { Award, Calendar, Clock, Download, Timer, Users } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

type ReportTab = 'MEMBERS' | 'SABHAS' | 'KARYAKARS';
type PunctualityFilter = 'ALL' | 'ON_TIME' | 'LATE' | 'WARNINGS';

function formatIstTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDuration(mins: number | null): string {
  if (mins === null) return '—';
  if (mins < 1) return '< 1 min';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export default function MandalReportsPage() {
  const { session, me, selectedMandal } = useAuth();
  const [activeTab, setActiveTab] = useState<ReportTab>('MEMBERS');
  const [search, setSearch] = useState('');
  const [karyakarFilter, setKaryakarFilter] = useState('');
  const [sabhaFilter, setSabhaFilter] = useState('');
  const [punctualityFilter, setPunctualityFilter] = useState<PunctualityFilter>('ALL');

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
      if (sabhaFilter) {
        if (punctualityFilter === 'ON_TIME') {
          if (!m.onTimeSabhaIds.includes(sabhaFilter)) return false;
        } else if (punctualityFilter === 'LATE') {
          if (!m.attendedSabhaIds.includes(sabhaFilter) || m.onTimeSabhaIds.includes(sabhaFilter)) {
            return false;
          }
        } else if (!m.attendedSabhaIds.includes(sabhaFilter)) {
          return false;
        }
      } else {
        if (punctualityFilter === 'ON_TIME' && m.onTimeCount === 0) return false;
        if (punctualityFilter === 'LATE' && m.lateCount === 0) return false;
        if (punctualityFilter === 'WARNINGS' && m.consecutiveAbsences < 2) return false;
      }
      return true;
    });
  }, [data, karyakarFilter, punctualityFilter, sabhaFilter, search]);

  const totalOnTimeArrivals = useMemo(
    () => (data ? data.memberStats.reduce((sum, m) => sum + m.onTimeCount, 0) : 0),
    [data]
  );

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
        'On-Time Count',
        'Late Count',
        'Punctuality %',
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
          m.onTimeCount,
          m.lateCount,
          `${m.punctualityPercentage}%`,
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
        <div className="space-y-5">
          {/* Sticky Filter Bar */}
          <div className="sticky -top-4 z-10 -mx-4 grid grid-cols-2 gap-2 border-b border-stone-200 bg-[#FFFDF9] px-4 py-3 sm:-top-6 sm:mx-0 sm:grid-cols-2 sm:gap-3 sm:rounded-2xl sm:border sm:bg-white sm:p-4 lg:grid-cols-4">
            <input
              type="search"
              placeholder="Search Haribhakt or Karyakar..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="col-span-2 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none sm:col-span-1"
            />
            <select
              value={karyakarFilter}
              onChange={(e) => setKaryakarFilter(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
            >
              <option value="">All Sampark Karyakars</option>
              {data.teamRankings.map((k) => (
                <option key={k.karyakarId} value={k.karyakarName}>
                  {k.karyakarName}
                </option>
              ))}
            </select>
            <select
              value={sabhaFilter}
              onChange={(e) => setSabhaFilter(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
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
              value={punctualityFilter}
              onChange={(e) => setPunctualityFilter(e.target.value as PunctualityFilter)}
              className="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
            >
              <option value="ALL">All Ranks &amp; Attendance</option>
              <option value="ON_TIME">On-Time Arrivals</option>
              <option value="LATE">Late Arrivals</option>
              <option value="WARNINGS">Absence Warnings (2+)</option>
            </select>
          </div>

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
              <p className="text-xs text-emerald-800">On-Time Arrivals</p>
              <p className="mt-1 text-2xl font-bold text-emerald-900">{totalOnTimeArrivals}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <p className="text-xs text-amber-800">Absence Warnings (2+)</p>
              <p className="mt-1 text-2xl font-bold text-amber-900">
                {data.absenceWarnings.length}
              </p>
            </div>
          </div>

          <p className="text-xs text-stone-500">
            Attendance Rank prioritizes Haribhakto marked <strong>PRESENT on or before Sabha start time (IST)</strong>, followed by overall attendance % and total Sabhas attended.
          </p>

          {/* Report View Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'MEMBERS', label: `Haribhakt Rank (${filteredMembers.length})`, icon: Award },
                { id: 'SABHAS', label: `All Sabhas & Duration (${data.sabhaBreakdown.length})`, icon: Calendar },
                { id: 'KARYAKARS', label: `Karyakar Marking (${data.teamRankings.length})`, icon: Users },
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
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {filteredMembers.length === 0 ? (
                  <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
                    No Haribhakto match the selected filters.
                  </div>
                ) : (
                  filteredMembers.map((m) => (
                    <div
                      key={m.memberId}
                      className="rounded-2xl border border-stone-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex rounded-md bg-[#FFF8EE] px-2 py-0.5 text-xs font-bold text-[#B45309]">
                              #{m.rank}
                            </span>
                            <Link
                              href={`/mandal/members/${m.memberId}`}
                              className="truncate font-semibold text-[#231F20] hover:underline"
                            >
                              {m.fullName}
                            </Link>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-stone-500">
                            Karyakar: {m.karyakarName ?? 'Unassigned'}
                          </p>
                        </div>
                        <StatusBadge status={m.status} />
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#FFFDF9] p-2.5 text-center text-xs">
                        <div>
                          <p className="text-[11px] text-stone-500">Attended</p>
                          <p className="font-bold text-[#231F20]">
                            {m.presentCount} / {m.eligibleCount}
                          </p>
                          <p className="text-[11px] font-semibold text-[#D97706]">
                            {m.attendancePercentage}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-stone-500">On-Time</p>
                          <p className="font-bold text-emerald-700">{m.onTimeCount}</p>
                          <p className="text-[11px] text-emerald-700">
                            {m.punctualityPercentage}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-stone-500">Late</p>
                          <p className="font-bold text-amber-700">{m.lateCount}</p>
                          <p className="text-[11px] text-stone-500">
                            {formatIstTime(m.lastMarkedAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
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
                      <th className="px-4 py-3">On-Time</th>
                      <th className="px-4 py-3">Late</th>
                      <th className="px-4 py-3">Last Marked (IST)</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredMembers.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-8 text-center text-stone-500">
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
                          <td className="px-4 py-2.5 font-semibold text-emerald-700">
                            {m.onTimeCount} ({m.punctualityPercentage}%)
                          </td>
                          <td className="px-4 py-2.5 text-amber-700">{m.lateCount}</td>
                          <td className="px-4 py-2.5 text-stone-500">
                            {formatIstTime(m.lastMarkedAt)}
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

          {/* TAB 2: All Sabhas % & Marking Time Duration */}
          {activeTab === 'SABHAS' && (
            <>
              <div className="space-y-3 md:hidden">
                {data.sabhaBreakdown.map((s) => (
                  <div key={s.sabhaEventId} className="rounded-2xl border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#231F20]">{s.title}</p>
                        <p className="text-xs text-stone-500">
                          {s.sabhaDate} · Start {s.startTime} IST
                        </p>
                      </div>
                      <StatusBadge status={s.status} />
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#FFFDF9] p-2.5 text-center text-xs">
                      <div>
                        <p className="text-[11px] text-stone-500">Attendance</p>
                        <p className="font-bold text-[#231F20]">{s.attendancePercentage}%</p>
                        <p className="text-[11px] text-stone-500">
                          P:{s.presentCount} A:{s.absentCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-stone-500">On-Time / Late</p>
                        <p className="font-bold text-emerald-700">
                          {s.onTimeCount} / {s.lateCount}
                        </p>
                        <p className="text-[11px] text-stone-500">Visitors: {s.visitorCount}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-stone-500">Duration</p>
                        <p className="font-bold text-[#B45309]">
                          {formatDuration(s.markingDurationMinutes)}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {formatIstTime(s.firstMarkedAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white md:block">
                <table className="min-w-full divide-y divide-stone-200 text-xs">
                  <thead className="bg-[#FFFDF9] text-left font-semibold uppercase text-stone-500">
                    <tr>
                      <th className="px-4 py-3">Sabha</th>
                      <th className="px-4 py-3">Date &amp; Start (IST)</th>
                      <th className="px-4 py-3">Attendance %</th>
                      <th className="px-4 py-3">On-Time / Late</th>
                      <th className="px-4 py-3">First → Last Marked (IST)</th>
                      <th className="px-4 py-3">Marking Duration</th>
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
                        <td className="px-4 py-2.5">
                          <span className="font-semibold text-emerald-700">{s.onTimeCount}</span> /{' '}
                          <span className="text-amber-700">{s.lateCount}</span>
                        </td>
                        <td className="px-4 py-2.5 text-stone-600">
                          {formatIstTime(s.firstMarkedAt)} → {formatIstTime(s.lastMarkedAt)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#B45309]">
                          <span className="inline-flex items-center gap-1">
                            <Timer className="h-3.5 w-3.5" />
                            {formatDuration(s.markingDurationMinutes)}
                          </span>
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

          {/* TAB 3: Sampark Karyakar Marking Activity */}
          {activeTab === 'KARYAKARS' && (
            <>
              <div className="space-y-3 md:hidden">
                {data.teamRankings.map((t) => (
                  <div key={t.karyakarId} className="rounded-2xl border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="mr-2 rounded-md bg-[#FFF8EE] px-2 py-0.5 text-xs font-bold text-[#B45309]">
                          #{t.rank}
                        </span>
                        <Link
                          href={`/mandal/karyakars/${t.karyakarId}`}
                          className="font-semibold text-[#231F20] hover:underline"
                        >
                          {t.karyakarName}
                        </Link>
                        <p className="mt-1 text-xs text-stone-500">
                          {t.memberCount} Haribhakto · {t.presentMemberEvents}/{t.eligibleMemberEvents} attended
                        </p>
                      </div>
                      <span className="text-base font-bold text-[#231F20]">
                        {t.attendancePercentage}%
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-stone-100 pt-2 text-xs text-stone-600">
                      <span className="text-emerald-700">
                        On-Time: {t.onTimeCount} ({t.punctualityPercentage}%)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-stone-400" />
                        {formatIstTime(t.lastMarkedAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white md:block">
                <table className="min-w-full divide-y divide-stone-200 text-xs">
                  <thead className="bg-[#FFFDF9] text-left font-semibold uppercase text-stone-500">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Sampark Karyakar</th>
                      <th className="px-4 py-3">Members</th>
                      <th className="px-4 py-3">Attendance %</th>
                      <th className="px-4 py-3">On-Time Arrivals</th>
                      <th className="px-4 py-3">Last Marked (IST)</th>
                      <th className="px-4 py-3">Marking Span</th>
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
                          {t.attendancePercentage}% ({t.presentMemberEvents}/{t.eligibleMemberEvents})
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-emerald-700">
                          {t.onTimeCount} ({t.punctualityPercentage}%)
                        </td>
                        <td className="px-4 py-2.5 text-stone-600">{formatIstTime(t.lastMarkedAt)}</td>
                        <td className="px-4 py-2.5 text-stone-600">
                          {formatDuration(t.markingDurationMinutes)}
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
