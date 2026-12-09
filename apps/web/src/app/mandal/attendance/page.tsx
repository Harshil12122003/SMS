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
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';
import { useToast } from '@/components/ui/ToastProvider';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, setQueryCacheData, useCachedQuery } from '@/lib/queryCache';
import { useMandalRealtime } from '@/lib/useMandalRealtime';
import { useAuth } from '@/context/AuthContext';

function AttendanceContent() {
  const { session, me, selectedMandal } = useAuth();
  const { showToast } = useToast();
  const searchParams = useSearchParams();

  const [selectedSabhaId, setSelectedSabhaId] = useState(searchParams.get('sabhaId') ?? '');
  const [search, setSearch] = useState('');
  const [karyakarFilter, setKaryakarFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [pendingBulkStatus, setPendingBulkStatus] = useState<AttendanceStatus | null>(null);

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
    if (!selectedSabhaId && sabhas.length > 0) {
      const openFirst = sabhas.find((s) => s.status === 'OPEN') ?? sabhas[0];
      if (openFirst) setSelectedSabhaId(openFirst.id);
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

  useMandalRealtime(
    selectedMandal?.mandalId,
    () => {
      if (detailKey) void refreshDetail();
    },
    Boolean(session?.access_token && detailKey)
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
      const present = nextRows.filter((r) => r.attendanceStatus === 'PRESENT').length;
      const absent = nextRows.filter((r) => r.attendanceStatus === 'ABSENT').length;
      const pending = nextRows.filter((r) => r.attendanceStatus === 'PENDING').length;
      const total = detail.summary.totalEligible;
      setQueryCacheData(detailKey, {
        ...detail,
        rows: nextRows,
        summary: {
          ...detail.summary,
          present,
          absent,
          pending,
          attendancePercentage: total === 0 ? 0 : Math.round((present / total) * 1000) / 10,
        },
      });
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
            detail?.sabha.status === 'COMPLETED'
              ? correctionReason.trim() || 'Nirikshak attendance update'
              : undefined,
        }),
      });
      if (detailKey) setQueryCacheData(detailKey, res);
      if (userScope) {
        invalidateCachePrefix(`${userScope}:mandal:dashboard`);
        invalidateCachePrefix(`${userScope}:mandal:reports`);
        invalidateCachePrefix(`${userScope}:mandal:sabha-events`);
      }
      setSavedMessage(`Updated attendance to ${status}.`);
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : 'Failed to update attendance');
      await refreshDetail();
    }
  }

  async function executeFilteredBulk(status: AttendanceStatus) {
    if (
      !session?.access_token ||
      !selectedMandal?.mandalId ||
      !selectedSabhaId ||
      filteredRows.length === 0
    ) {
      return;
    }
    setActionError(null);
    setSavedMessage(null);
    setBulkSaving(true);
    try {
      const res = await apiFetch<SabhaAttendanceDetail>('/api/v1/mandal/attendance', {
        method: 'PUT',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({
          sabhaEventId: selectedSabhaId,
          records: filteredRows.map((r) => ({ memberId: r.memberId, status })),
          correctionReason:
            detail?.sabha.status === 'COMPLETED'
              ? correctionReason.trim() || 'Nirikshak attendance update'
              : undefined,
        }),
      });
      if (detailKey) setQueryCacheData(detailKey, res);
      if (userScope) {
        invalidateCachePrefix(`${userScope}:mandal:dashboard`);
        invalidateCachePrefix(`${userScope}:mandal:reports`);
        invalidateCachePrefix(`${userScope}:mandal:sabha-events`);
      }
      setSavedMessage(`Marked ${filteredRows.length} Haribhakto as ${status}.`);
      showToast({
        type: 'success',
        title: `Updated ${filteredRows.length} Haribhakto`,
        description: `Saved as ${status}.`,
      });
    } catch (err) {
      const msg = err instanceof ApiRequestError ? err.message : 'Failed to update attendance';
      setActionError(msg);
      showToast({ type: 'error', title: 'Attendance update failed', description: msg });
    } finally {
      setBulkSaving(false);
    }
  }

  const karyakarOptions = Array.from(
    new Set((detail?.rows ?? []).map((r) => r.assignedKaryakarName).filter(Boolean) as string[])
  ).sort((a, b) => a.localeCompare(b));

  const filteredRows = (detail?.rows ?? []).filter((r) => {
    if (karyakarFilter && r.assignedKaryakarName !== karyakarFilter) return false;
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

  const canMark =
    detail && detail.sabha.status !== 'CANCELLED' && detail.sabha.status !== 'SCHEDULED';

  return (
    <MandalLayout
      title="Mark & Monitor Attendance"
      breadcrumb="Attendance"
      actions={
        canMark && filteredRows.length > 0 ? (
          <button
            type="button"
            disabled={bulkSaving}
            onClick={() => {
              if (filteredRows.length > 10 || detail?.sabha.status === 'COMPLETED') {
                setPendingBulkStatus('PRESENT');
              } else {
                void executeFilteredBulk('PRESENT');
              }
            }}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            Mark All Present ({filteredRows.length})
          </button>
        ) : undefined
      }
    >
      <MobileSearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search Haribhakt or Karyakar..."
        activeFilterCount={(karyakarFilter ? 1 : 0) + (statusFilter ? 1 : 0)}
        onClearFilters={() => {
          setKaryakarFilter('');
          setStatusFilter('');
        }}
        filters={
          <>
            <select
              value={selectedSabhaId}
              onChange={(e) => setSelectedSabhaId(e.target.value)}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-56"
            >
              <option value="">Select Sabha Event...</option>
              {sabhas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sabhaDate} — {s.title} ({s.status})
                </option>
              ))}
            </select>
            <select
              value={karyakarFilter}
              onChange={(e) => setKaryakarFilter(e.target.value)}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-44"
            >
              <option value="">All Karyakars</option>
              {karyakarOptions.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-36"
            >
              <option value="">All Statuses</option>
              <option value="PRESENT">PRESENT</option>
              <option value="ABSENT">ABSENT</option>
              <option value="PENDING">PENDING</option>
            </select>
          </>
        }
      />

      {savedMessage && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {savedMessage}
        </div>
      )}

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

          {/* Compact Mobile List */}
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
            {loading ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Loading attendance...
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {filteredRows.map((row) => (
                  <div key={row.memberId} className="space-y-2.5 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <InitialsAvatar
                          name={row.memberName}
                          tone={
                            row.attendanceStatus === 'PRESENT'
                              ? 'emerald'
                              : row.attendanceStatus === 'ABSENT'
                                ? 'red'
                                : 'amber'
                          }
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {row.memberName}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {row.assignedKaryakarName ?? 'Unassigned'} · Joined {row.joiningDate}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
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
                            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold transition-all duration-150 active:scale-[0.97] ${
                              row.attendanceStatus === st
                                ? st === 'PRESENT'
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : st === 'ABSENT'
                                    ? 'bg-red-600 text-white shadow-sm'
                                    : 'bg-amber-500 text-white shadow-sm'
                                : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                            } disabled:opacity-40`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span>{st}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Haribhakt</th>
                  <th className="px-4 py-3">Sampark Karyakar</th>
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

      <ConfirmDialog
        open={pendingBulkStatus !== null}
        title="Confirm Bulk Attendance Update"
        description={`Mark all ${filteredRows.length} filtered Haribhakto as ${pendingBulkStatus ?? 'PRESENT'}?${detail?.sabha.status === 'COMPLETED' ? ' This Sabha is already completed and the update will be logged in the audit trail.' : ''}`}
        confirmLabel={`Mark ${filteredRows.length} Present`}
        tone="primary"
        loading={bulkSaving}
        onCancel={() => setPendingBulkStatus(null)}
        onConfirm={() => {
          const st = pendingBulkStatus;
          setPendingBulkStatus(null);
          if (st) void executeFilteredBulk(st);
        }}
      />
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
