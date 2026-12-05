'use client';

import React from 'react';
import Link from 'next/link';
import type { KaryakarAbsenceWarningItem } from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

export default function KaryakarAbsenceWarningsPage() {
  const { session, me, selectedMandal } = useAuth();
  const { data, loading } = useCachedQuery<{ items: KaryakarAbsenceWarningItem[] }>(
    me?.user.id && selectedMandal?.mandalId
      ? `${me.user.id}:${selectedMandal.mandalId}:karyakar:absence-warnings`
      : null,
    () =>
      apiFetch<{ items: KaryakarAbsenceWarningItem[] }>('/api/v1/karyakar/absence-warnings', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    {
      enabled: Boolean(session?.access_token && me?.user.id && selectedMandal?.mandalId),
      ttlMs: 45_000,
    }
  );
  const items = data?.items ?? [];

  return (
    <KaryakarLayout title="Absence Warnings" breadcrumb="Absence Warnings">
      <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        Four consecutive ABSENT records across eligible completed Sabhas trigger automatic
        deactivation (reactivation can only be performed by the Mandal Nirikshak). PENDING and
        CANCELLED events do not count toward absence streaks.
      </div>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading absence warnings...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No consecutive absence warnings in your team.
          </div>
        ) : (
          items.map((w) => (
            <div key={w.memberId} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/karyakar/members/${w.memberId}`}
                    className="block truncate font-semibold text-slate-900 hover:underline"
                  >
                    {w.fullName}
                  </Link>
                  <p className="font-mono text-xs text-slate-500">{w.memberId.slice(0, 8)}</p>
                </div>
                <span
                  className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    w.warningLevel === 'CRITICAL'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {w.warningLevel}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs text-slate-600">
                <span>
                  Streak: <strong className="text-slate-900">{w.consecutiveAbsences}</strong>
                </span>
                <span className="text-right">Last present: {w.lastPresentDate ?? 'None yet'}</span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Consecutive Absences</th>
              <th className="px-4 py-3">Last Present Date</th>
              <th className="px-4 py-3">Most Recent Eligible Sabha</th>
              <th className="px-4 py-3">Level</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading absence warnings...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No consecutive absence warnings in your team.
                </td>
              </tr>
            ) : (
              items.map((w) => (
                <tr key={w.memberId}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/karyakar/members/${w.memberId}`}
                      className="font-semibold text-slate-900 hover:underline"
                    >
                      {w.fullName}
                    </Link>
                    <p className="font-mono text-xs text-slate-500">{w.memberId.slice(0, 8)}</p>
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-900">{w.consecutiveAbsences}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {w.lastPresentDate ?? 'None yet'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {w.mostRecentEligibleDate ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        w.warningLevel === 'CRITICAL'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {w.warningLevel}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </KaryakarLayout>
  );
}
