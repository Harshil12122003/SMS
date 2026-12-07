'use client';

import React from 'react';
import Link from 'next/link';
import type { KaryakarDashboardData } from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { KpiGridSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Users,
} from 'lucide-react';

export default function KaryakarDashboardPage() {
  const { session, me, selectedMandal } = useAuth();
  const { data, loading, error } = useCachedQuery<KaryakarDashboardData>(
    me?.user.id && selectedMandal?.mandalId
      ? `${me.user.id}:${selectedMandal.mandalId}:karyakar:dashboard`
      : null,
    () =>
      apiFetch<KaryakarDashboardData>('/api/v1/karyakar/dashboard', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    {
      enabled: Boolean(session?.access_token && me?.user.id && selectedMandal?.mandalId),
      ttlMs: 30_000,
    }
  );

  return (
    <KaryakarLayout
      title="Team Overview"
      breadcrumb="Overview"
      actions={
        <>
          <Link
            href="/karyakar/members"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Users className="h-3.5 w-3.5 text-slate-500" />
            My Haribhakto
          </Link>
          <Link
            href="/karyakar/attendance"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-amber-300" />
            Mark Attendance
          </Link>
        </>
      }
    >
      {loading && (
        <div className="space-y-6">
          <KpiGridSkeleton count={4} />
          <TableSkeleton rows={4} cols={3} />
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {!loading && !error && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div
              style={{ animationDelay: '0ms' }}
              className="animate-fade-in-up group rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E69B24]/60 hover:shadow-md sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-stone-500">Assigned Haribhakto</p>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-[#231F20] transition-transform duration-200 group-hover:scale-110">
                  <Users className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#231F20]">
                <AnimatedNumber value={data.stats.assignedActiveMembers} />
              </p>
            </div>
            <div
              style={{ animationDelay: '60ms' }}
              className="animate-fade-in-up group rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E69B24]/60 hover:shadow-md sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-stone-500">Latest Attendance</p>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 transition-transform duration-200 group-hover:scale-110">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#231F20]">
                {data.stats.latestTeamAttendancePercentage !== null ? (
                  <AnimatedNumber value={data.stats.latestTeamAttendancePercentage} suffix="%" />
                ) : (
                  '—'
                )}
              </p>
              <p className="mt-1 truncate text-xs text-stone-500">
                {data.stats.latestSabhaDate ?? 'No completed Sabha yet'}
              </p>
            </div>
            <div
              style={{ animationDelay: '120ms' }}
              className="animate-fade-in-up group rounded-2xl border border-[#E69B24]/40 bg-amber-50/70 p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-amber-900">Pending</p>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-[#D97706] transition-transform duration-200 group-hover:scale-110">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#231F20]">
                <AnimatedNumber value={data.stats.pendingAttendanceCount} />
              </p>
              <Link
                href="/karyakar/attendance"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#B45309] hover:underline"
              >
                Mark now
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div
              style={{ animationDelay: '180ms' }}
              className="animate-fade-in-up group rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E69B24]/60 hover:shadow-md sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-stone-500">Warnings</p>
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#ED2124] transition-transform duration-200 group-hover:scale-110">
                  <AlertTriangle className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#231F20]">
                <AnimatedNumber value={data.stats.membersWithAbsenceWarnings} />
              </p>
              <Link
                href="/karyakar/members?filter=warnings"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#ED2124] hover:underline"
              >
                Follow-ups
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {data.upcomingSabha && (
            <div
              className={`flex flex-col gap-4 rounded-2xl border p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
                data.upcomingSabha.status === 'OPEN'
                  ? 'border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-white'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100/80 text-amber-800">
                  <Calendar className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                    {data.upcomingSabha.status === 'OPEN' ? 'Open Sabha Now' : 'Upcoming Sabha'}
                  </p>
                  <p className="mt-0.5 truncate text-base font-bold text-slate-900">
                    {data.upcomingSabha.title}
                  </p>
                  <p className="text-xs text-slate-600">
                    {data.upcomingSabha.sabhaDate} at {data.upcomingSabha.startTime} (
                    {data.upcomingSabha.timezone})
                  </p>
                </div>
              </div>
              {data.upcomingSabha.status === 'OPEN' && (
                <Link
                  href="/karyakar/attendance"
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 sm:w-auto"
                >
                  <ClipboardCheck className="h-4 w-4 text-amber-300" />
                  Open Attendance Sheet
                </Link>
              )}
            </div>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Recent Sabha History</h2>
              <Link
                href="/karyakar/attendance"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-amber-700 hover:underline"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Attendance
              </Link>
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {data.recentSabhas.length === 0 ? (
                <p className="py-4 text-slate-500">No Sabha records yet.</p>
              ) : (
                data.recentSabhas.map((s) => (
                  <div
                    key={s.sabhaEventId}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{s.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span>{s.sabhaDate}</span>
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                          P: {s.presentCount}
                        </span>
                        <span className="rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700">
                          A: {s.absentCount}
                        </span>
                        {s.pendingCount > 0 && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
                            Pending: {s.pendingCount}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {s.attendancePercentage}%
                      </span>
                      <StatusBadge status={s.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </KaryakarLayout>
  );
}
