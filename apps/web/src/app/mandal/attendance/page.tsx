'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  AttendanceStatus,
  MandalSabhaEventItem,
  SabhaAttendanceDetail,
} from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { Check, Clock, X } from 'lucide-react';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, setQueryCacheData, useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

function AttendanceContent() {
  const { session, me, selectedMandal } = useAuth();
  const searchParams = useSearchParams();

  const [selectedSabhaId, setSelectedSabhaId] = useState(searchParams.get('sabhaId') ?? '');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const userScope = me?.user.id && selectedMandal?.mandalId
    ? `${me.user.id}:${selectedMandal.mandalId}`
    : null;

  const { data: sabhaRes } = useCachedQuery<{ items: MandalSabhaEventItem[] }>(
    userScope ? `${userScope}:mandal:sabha-events` : null,
    () =>
      apiFetch<{ items: MandalSabhaEventItem[] }>('/api/v1/mandal/sabha-events', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && userScope), ttlMs: 45_000 }
  );

  const sabhas = sabhaRes?.items ?? [];

  useEffect(() => {
    if (!selectedSabhaId && sabhas[0]) {
      setSelectedSabhaId(sabhas[0].id);
    }
  }, [sabhas, selectedSabhaId]);

  const detailKey =
    userScope && selectedSabhaId ? `${userScope}:mandal:attendance:${selectedSabhaId}` : null;

  const {
    data: detail,
    loading,
    error: queryError,
    refresh: refreshDetail,
  } = useCachedQuery<SabhaAttendanceDetail>(
    detailKey,
    () =>
      apiFetch<SabhaAttendanceDetail>(`/api/v1/mandal/attendance/${selectedSabhaId}`, {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && detailKey), ttlMs: 30_000 }
  );

  const error = actionError ?? queryError;

  async function markSingle(memberId: string, status: AttendanceStatus) {
    if (!session?.access_token || !selectedMandal?.mandalId || !selectedSabhaId) return;
    setActionError(null);

    // Optimistic update for instant UI responsiveness
    if (detail && detailKey) {
      const nextRows = detail.rows.map((r) =>
        r.memberId === memberId ? { ...r, attendanceStatus: status } : r
      );
      const presentCount = nextRows.filter((r) => r.attendanceStatus === 'PRESENT').length;
      const absentCount = nextRows.filter((r) => r.attendanceStatus === 'ABSENT').length;
      const pendingCount = nextRows.filter((r) => r.attendanceStatus === 'PENDING').length;
      setQueryCacheData(detailKey, {
        ...detail,
        rows: nextRows,
        summary: {
          ...detail.summary,
          presentCount,
          absentCount,
          pendingCount,
        },
      });
      void refreshDetail();
    }

    try {
      const res = await apiFetch<SabhaAttendanceDetail>('/api/v1/mandal/attendance', {
        method: 'PUT',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({
          sabhaEventId: selectedSabhaId,
          records: [{ memberId, status }],
          correctionReason:
            detail?.sabha.status === 'COMPLETED' ? correctionReason || undefined : undefined,
        }),
      });
      if (detailKey) setQueryCacheData(detailKey, res);
      if (userScope) invalidateCachePrefix(`${userScope}:mandal:dashboard`);
      void refreshDetail();
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : 'Failed to update attendance');
      void refreshDetail();
    }
  }

  const filteredRows = (detail?.rows ?? []).filter((r) => {
    if (statusFilter && r.attendanceStatus !== statusFilter) return false;
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      return (
        r.memberName.toLowerCase().includes(term) ||
        (r.assignedKaryakarName ?? '').toLowerCase().includes(term)
      );
    }
    return true;
  });

  return (
    <MandalLayout title="Attendance Monitoring" breadcrumb="Attendance">
      <div className="sticky top-0 z-10 -mx-4 mb-4 grid grid-cols-1 gap-2.5 border-b border-stone-200/80 bg-[#FFFDF9]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:grid-cols-3 sm:gap-3 sm:rounded-2xl sm:border sm:bg-white/95 sm:p-4">
        <input
          type="search"
          placeholder="Search member or Karyakar..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
        />
        <select
          value={selectedSabhaId}
          onChange={(e) => setSelectedSabhaId(e.target.value)}
          className="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
        >
          <option value="">Select Sabha Event...</option>
          {sabhas.map((s) => (
            <option key={s.id} value={s.id}>
              {s.sabhaDate} — {s.title} ({s.status})
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="PRESENT">PRESENT</option>
          <option value="ABSENT">ABSENT</option>
          <option value="PENDING">PENDING</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {detail && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Eligible</p>
              <p className="text-xl font-bold text-slate-900">{detail.summary.totalEligible}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-xs text-emerald-700">Present</p>
              <p className="text-xl font-bold text-emerald-900">{detail.summary.present}</p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-xs text-red-700">Absent</p>
              <p className="text-xl font-bold text-red-900">{detail.summary.absent}</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs text-amber-800">Pending ({detail.summary.attendancePercentage}%)</p>
              <p className="text-xl font-bold text-amber-900">{detail.summary.pending}</p>
            </div>
          </div>

          {detail.sabha.status === 'COMPLETED' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <label className="block text-xs font-semibold text-amber-900">
                Audited Post-Completion Correction Reason (required to edit finalized attendance)
              </label>
              <input
                type="text"
                placeholder="Enter reason before changing attendance..."
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          )}

          {/* Mobile Card List */}
          <div className="space-y-2.5 md:hidden">
            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                Loading attendance...
              </div>
            ) : (
              filteredRows.map((row) => (
                <div
                  key={row.memberId}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{row.memberName}</p>
                      <p className="text-xs text-slate-500">
                        {row.assignedKaryakarName ?? 'Unassigned'} · Joined {row.joiningDate}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                      {row.attendanceStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['PRESENT', 'ABSENT', 'PENDING'] as const).map((st) => {
                      const Icon = st === 'PRESENT' ? Check : st === 'ABSENT' ? X : Clock;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={
                            detail.sabha.status === 'CANCELLED' ||
                            detail.sabha.status === 'SCHEDULED'
                          }
                          onClick={() => void markSingle(row.memberId, st)}
                          className={`inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold transition-all duration-150 active:scale-[0.97] ${
                            row.attendanceStatus === st
                              ? st === 'PRESENT'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : st === 'ABSENT'
                                  ? 'bg-red-600 text-white shadow-sm'
                                  : 'bg-amber-500 text-white shadow-sm'
                              : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                          } disabled:opacity-40`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{st}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Assigned Karyakar</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Mark / Correct</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      Loading attendance...
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr key={row.memberId}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{row.memberName}</p>
                        <p className="text-xs text-slate-500">Joined {row.joiningDate}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {row.assignedKaryakarName ?? 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{row.attendanceStatus}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          {(['PRESENT', 'ABSENT', 'PENDING'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={
                                detail.sabha.status === 'CANCELLED' ||
                                detail.sabha.status === 'SCHEDULED'
                              }
                              onClick={() => void markSingle(row.memberId, st)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                                row.attendanceStatus === st
                                  ? 'bg-slate-900 text-white'
                                  : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                              } disabled:opacity-40`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </MandalLayout>
  );
}

export default function MandalAttendancePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading...</div>}>
      <AttendanceContent />
    </Suspense>
  );
}
