'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { MandalDashboardData } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { InitialsAvatar } from '@/components/ui/MobileSearchFilterBar';
import { KpiGridSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { apiFetch } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useMandalRealtime } from '@/lib/useMandalRealtime';
import { useAuth } from '@/context/AuthContext';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Plus,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';

export default function MandalDashboardPage() {
  const { session, me, selectedMandal } = useAuth();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const userScope =
    me?.user.id && selectedMandal?.mandalId
      ? `${me.user.id}:${selectedMandal.mandalId}`
      : null;

  const { data, loading, error, refresh } = useCachedQuery<MandalDashboardData>(
    userScope ? `${userScope}:mandal:dashboard` : null,
    () =>
      apiFetch<MandalDashboardData>('/api/v1/mandal/dashboard', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    {
      enabled: Boolean(session?.access_token && userScope),
      ttlMs: 30_000,
    }
  );

  useMandalRealtime(selectedMandal?.mandalId, () => {
    if (userScope) invalidateCachePrefix(`${userScope}:mandal:`);
    void refresh();
  }, Boolean(session?.access_token && userScope));

  return (
    <MandalLayout
      title="Mandal Overview"
      breadcrumb="Overview"
      actions={
        <>
          <Link
            href="/mandal/members?add=1"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <UserPlus className="h-3.5 w-3.5 text-slate-500" />
            Add Haribhakt
          </Link>
          <Link
            href="/mandal/karyakars?add=1"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <UserCheck className="h-3.5 w-3.5 text-slate-500" />
            Add Karyakar
          </Link>
          <Link
            href="/mandal/sabhas?create=1"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-amber-300" />
            Create Sabha
          </Link>
        </>
      }
      mobileHeaderAction={
        <div className="relative">
          <button
            type="button"
            onClick={() => setQuickAddOpen((prev) => !prev)}
            aria-expanded={quickAddOpen}
            aria-label="Quick Add"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs transition-transform active:scale-95"
          >
            {quickAddOpen ? (
              <X className="h-4 w-4 text-amber-300" />
            ) : (
              <Plus className="h-4 w-4 text-amber-300" />
            )}
          </button>

          {quickAddOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setQuickAddOpen(false)}
              />
              <div className="animate-scale-in absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xl">
                <Link
                  href="/mandal/members?add=1"
                  onClick={() => setQuickAddOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#231F20] hover:bg-[#FFF8EE]"
                >
                  <UserPlus className="h-4 w-4 text-[#D97706]" />
                  Add Haribhakt
                </Link>
                <Link
                  href="/mandal/karyakars?add=1"
                  onClick={() => setQuickAddOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#231F20] hover:bg-[#FFF8EE]"
                >
                  <UserCheck className="h-4 w-4 text-[#D97706]" />
                  Add Karyakar
                </Link>
                <Link
                  href="/mandal/sabhas?create=1"
                  onClick={() => setQuickAddOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#231F20] hover:bg-[#FFF8EE]"
                >
                  <CalendarPlus className="h-4 w-4 text-emerald-600" />
                  Create Sabha
                </Link>
              </div>
            </>
          )}
        </div>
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
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[
              { label: 'Active Haribhakto', value: data.stats.activeMembers, suffix: '', icon: Users, tone: 'bg-stone-100 text-[#231F20]' },
              { label: 'Inactive Haribhakto', value: data.stats.inactiveMembers, suffix: '', icon: UserX, tone: 'bg-stone-100 text-stone-500' },
              { label: 'Active Karyakars', value: data.stats.activeKaryakars, suffix: '', icon: UserCheck, tone: 'bg-amber-50 text-[#D97706]' },
              {
                label: 'Latest Attendance',
                value: data.stats.latestSabhaAttendancePercentage,
                suffix: '%',
                sub: data.stats.latestSabhaDate ?? 'No completed Sabha yet',
                icon: CheckCircle2,
                tone: 'bg-emerald-50 text-emerald-700',
              },
            ].map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  style={{ animationDelay: `${idx * 60}ms` }}
                  className="animate-fade-in-up group rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E69B24]/60 hover:shadow-md sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-stone-500">{kpi.label}</p>
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110 ${kpi.tone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#231F20]">
                    {kpi.value !== null ? (
                      <AnimatedNumber value={kpi.value} suffix={kpi.suffix} />
                    ) : (
                      '—'
                    )}
                  </p>
                  {kpi.sub && <p className="mt-1 truncate text-xs text-stone-500">{kpi.sub}</p>}
                </div>
              );
            })}
          </div>

          {/* Alerts & Quick Links */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  <span className="truncate">
                    Absence Warnings ({data.stats.membersWithAbsenceWarnings})
                  </span>
                </h2>
                <Link
                  href="/mandal/reports"
                  className="shrink-0 whitespace-nowrap text-xs font-medium text-amber-800 hover:underline"
                >
                  View
                </Link>
              </div>
              <p className="mt-1 text-xs text-amber-800">
                2+ consecutive absences (4 = auto-deactivate).
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  Unassigned ({data.stats.unassignedMembersCount})
                </h2>
                <Link
                  href="/mandal/members?unassigned=1"
                  className="shrink-0 whitespace-nowrap text-xs font-medium text-amber-700 hover:underline"
                >
                  Assign
                </Link>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Active Haribhakto without a Karyakar.
              </p>
            </div>
          </div>

          {/* Recent Sabhas */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Recent Sabha Events</h2>
              <Link
                href="/mandal/attendance"
                className="shrink-0 whitespace-nowrap text-xs font-medium text-amber-700 hover:underline"
              >
                Open attendance
              </Link>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {data.recentSabhas.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">No Sabha events created yet.</p>
              ) : (
                data.recentSabhas.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <InitialsAvatar
                        name={s.title}
                        tone={s.status === 'OPEN' ? 'amber' : s.status === 'COMPLETED' ? 'emerald' : 'default'}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{s.title}</p>
                        <p className="truncate text-xs text-slate-500">
                          {s.sabhaDate} · {s.startTime} · P:{s.presentCount} A:{s.absentCount}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </MandalLayout>
  );
}
