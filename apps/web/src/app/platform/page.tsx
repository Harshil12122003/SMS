'use client';

import React from 'react';
import Link from 'next/link';
import type { PlatformOverviewData } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { KpiGridSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';
import { Building2, CheckCircle2, PauseCircle, Plus, ShieldCheck, Users } from 'lucide-react';

export default function PlatformOverviewPage() {
  const { session, me } = useAuth();
  const { data, loading, error } = useCachedQuery<PlatformOverviewData>(
    me?.user.id ? `${me.user.id}:platform:overview` : null,
    () =>
      apiFetch<PlatformOverviewData>('/api/v1/platform/overview', {
        accessToken: session!.access_token,
      }),
    { enabled: Boolean(session?.access_token && me?.user.id), ttlMs: 30_000 }
  );

  return (
    <PlatformLayout
      title="Platform Overview"
      breadcrumb="Overview"
      actions={
        <Link
          href="/platform/mandals?create=1"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5 text-amber-300" />
          Create Mandal
        </Link>
      }
    >
      {loading && (
        <div className="space-y-6">
          <KpiGridSkeleton count={5} />
          <TableSkeleton rows={5} cols={3} />
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {!loading && !error && data && (
        <div className="space-y-6">
          {/* Bento Grid Stats */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
            {/* Hero Bento Card */}
            <div
              style={{ animationDelay: '0ms' }}
              className="animate-fade-in-up group col-span-2 flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E69B24]/60 lg:col-span-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-500">Total Mandals</span>
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF8EE] text-[#D97706] transition-transform duration-200 group-hover:scale-110">
                  <Building2 className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-4">
                <p className="text-4xl font-bold tracking-tight text-[#231F20]">
                  <AnimatedNumber value={data.stats.totalMandals} />
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {data.stats.activeMandals} active · {data.stats.suspendedMandals} suspended
                </p>
              </div>
            </div>

            {/* Secondary Bento Tiles */}
            <div className="col-span-2 grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-8 lg:grid-cols-4">
              {[
                { label: 'Active Mandals', value: data.stats.activeMandals, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
                { label: 'Suspended', value: data.stats.suspendedMandals, icon: PauseCircle, tone: 'bg-amber-50 text-[#D97706]' },
                { label: 'Nirikshaks', value: data.stats.totalNirikshaks, icon: ShieldCheck, tone: 'bg-rose-50 text-[#ED2124]' },
                { label: 'Platform Users', value: data.stats.totalUsers, icon: Users, tone: 'bg-stone-100 text-[#231F20]' },
              ].map((kpi, idx) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    style={{ animationDelay: `${(idx + 1) * 60}ms` }}
                    className="animate-fade-in-up group flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E69B24]/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-stone-500">{kpi.label}</p>
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110 ${kpi.tone}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-3 text-2xl font-bold text-[#231F20]">
                      <AnimatedNumber value={kpi.value} />
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {data.stats.totalMandals === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <h2 className="text-base font-semibold text-slate-900">
                No Mandals registered yet
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Create your first Mandal, assign its Nirikshak, and initialize
                weekly Sabha settings.
              </p>
              <Link
                href="/platform/mandals?create=1"
                className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Create First Mandal
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Recent Mandals */}
              <section
                style={{ animationDelay: '180ms' }}
                className="animate-fade-in-up rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs transition-shadow duration-200 hover:shadow-md lg:col-span-2"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Recent Mandal Registrations
                  </h2>
                  <Link
                    href="/platform/mandals"
                    className="text-xs font-medium text-amber-700 hover:underline"
                  >
                    View all
                  </Link>
                </div>
                <div className="mt-4 divide-y divide-slate-100">
                  {data.recentMandals.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <div>
                        <Link
                          href={`/platform/mandals/${m.id}`}
                          className="font-medium text-slate-900 hover:underline"
                        >
                          {m.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {m.slug} · {m.city}, {m.state}
                        </p>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </PlatformLayout>
  );
}
