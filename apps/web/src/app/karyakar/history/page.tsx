'use client';

import React from 'react';
import type { KaryakarHistoryItem } from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

export default function KaryakarHistoryPage() {
  const { session, me, selectedMandal } = useAuth();

  const { data, loading } = useCachedQuery<{ items: KaryakarHistoryItem[] }>(
    me?.user.id && selectedMandal?.mandalId
      ? `${me.user.id}:${selectedMandal.mandalId}:karyakar:history`
      : null,
    () =>
      apiFetch<{ items: KaryakarHistoryItem[] }>('/api/v1/karyakar/history', {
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
    <KaryakarLayout title="Team Attendance History" breadcrumb="Attendance History">
      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading attendance history...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No Sabha attendance history yet.
          </div>
        ) : (
          items.map((item) => (
            <div key={item.sabhaEventId} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.sabhaDate}</p>
                </div>
                <StatusBadge status={item.status} />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  P: {item.presentCount} · A: {item.absentCount} · Pending: {item.pendingCount} (of{' '}
                  {item.totalEligible})
                </span>
                <span className="font-bold text-slate-900">{item.attendancePercentage}%</span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Sabha</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Present / Absent / Pending</th>
              <th className="px-4 py-3 text-right">Team %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading attendance history...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No Sabha attendance history yet.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.sabhaEventId}>
                  <td className="px-4 py-3 font-medium text-slate-900">{item.title}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{item.sabhaDate}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    P: {item.presentCount} · A: {item.absentCount} · Pending: {item.pendingCount} (of{' '}
                    {item.totalEligible})
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {item.attendancePercentage}%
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
