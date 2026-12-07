'use client';

import React, { useEffect, useState } from 'react';
import type {
  AttendanceStatus,
  KaryakarSabhaAttendanceData,
  MandalSabhaEventItem,
} from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';
import { Check, Clock, X } from 'lucide-react';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, setQueryCacheData, useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

export default function KaryakarAttendancePage() {
  const { session, me, selectedMandal } = useAuth();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [search, setSearch] = useState('');
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const userScope = me?.user.id && selectedMandal?.mandalId
    ? `${me.user.id}:${selectedMandal.mandalId}`
    : null;

  const { data: sabhaListRes } = useCachedQuery<{ items: MandalSabhaEventItem[] }>(
    userScope ? `${userScope}:karyakar:sabha-events` : null,
    () =>
      apiFetch<{ items: MandalSabhaEventItem[] }>('/api/v1/karyakar/sabha-events', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && userScope), ttlMs: 45_000 }
  );

  const sabhas = sabhaListRes?.items ?? [];

  useEffect(() => {
    if (!selectedEventId && sabhas.length > 0) {
      const openFirst = sabhas.find((s) => s.status === 'OPEN') ?? sabhas[0];
      if (openFirst) setSelectedEventId(openFirst.id);
    }
  }, [sabhas, selectedEventId]);

  const attendanceKey =
    userScope && selectedEventId ? `${userScope}:karyakar:attendance:${selectedEventId}` : null;

  const {
    data,
    loading,
    error: queryError,
    refresh: refreshAttendance,
  } = useCachedQuery<KaryakarSabhaAttendanceData>(
    attendanceKey,
    () =>
      apiFetch<KaryakarSabhaAttendanceData>(`/api/v1/karyakar/attendance/${selectedEventId}`, {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && attendanceKey), ttlMs: 30_000 }
  );

  const error = actionError ?? queryError;

  async function markSingle(memberId: string, status: AttendanceStatus) {
    if (!session?.access_token || !selectedMandal?.mandalId || !data || !data.isEditable) return;
    const targetRow = data.rows.find((r) => r.memberId === memberId);
    if (!targetRow || targetRow.status === status) return;

    setActionError(null);
    setSavedMessage(null);
    setSavingMemberId(memberId);

    // Optimistic update for instant 0ms UI feedback
    if (attendanceKey) {
      const nextRows = data.rows.map((r) =>
        r.memberId === memberId ? { ...r, status } : r
      );
      const present = nextRows.filter((r) => r.status === 'PRESENT').length;
      const absent = nextRows.filter((r) => r.status === 'ABSENT').length;
      const pending = nextRows.filter((r) => r.status === 'PENDING').length;
      setQueryCacheData(attendanceKey, {
        ...data,
        rows: nextRows,
        summary: {
          ...data.summary,
          present,
          absent,
          pending,
        },
      });
    }

    try {
      const updated = await apiFetch<KaryakarSabhaAttendanceData>(
        `/api/v1/karyakar/attendance/${data.sabha.id}`,
        {
          method: 'PATCH',
          accessToken: session.access_token,
          mandalId: selectedMandal.mandalId,
          body: JSON.stringify({
            records: [
              {
                memberId,
                status,
                expectedUpdatedAt: targetRow.updatedAt,
              },
            ],
          }),
        }
      );
      if (attendanceKey) setQueryCacheData(attendanceKey, updated);
      if (userScope) {
        invalidateCachePrefix(`${userScope}:karyakar:dashboard`);
        invalidateCachePrefix(`${userScope}:karyakar:history`);
        invalidateCachePrefix(`${userScope}:karyakar:performance`);
      }
      setSavedMessage(`${targetRow.memberName}: saved as ${status}.`);
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : 'Failed to save attendance');
      await refreshAttendance();
    } finally {
      setSavingMemberId((prev) => (prev === memberId ? null : prev));
    }
  }

  const filteredRows = (data?.rows ?? []).filter((r) => {
    if (!search.trim()) return true;
    const t = search.trim().toLowerCase();
    return r.memberName.toLowerCase().includes(t) || (r.phone ?? '').toLowerCase().includes(t);
  });

  return (
    <KaryakarLayout title="Mark Attendance" breadcrumb="Mark Attendance">
      <MobileSearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search assigned Haribhakto..."
        filters={
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-64"
          >
            <option value="">Select Sabha Event...</option>
            {sabhas.map((s) => (
              <option key={s.id} value={s.id}>
                {s.sabhaDate} — {s.title} ({s.status})
              </option>
            ))}
          </select>
        }
      />

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {savedMessage && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {savedMessage}
        </div>
      )}

      {data && !data.isEditable && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          This Sabha is currently <strong>{data.sabha.status}</strong>. Sampark Karyakars can only
          mark attendance when a Sabha is <strong>OPEN</strong>.
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading attendance sheet...
        </div>
      ) : data ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-slate-500">Eligible</p>
              <p className="text-base font-bold">{data.summary.totalEligible}</p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-emerald-700">Present</p>
              <p className="text-base font-bold text-emerald-900">{data.summary.present}</p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-red-700">Absent</p>
              <p className="text-base font-bold text-red-900">{data.summary.absent}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-amber-800">Pending</p>
              <p className="text-base font-bold text-amber-900">{data.summary.pending}</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <div className="divide-y divide-stone-100">
              {filteredRows.map((row) => {
                const current = row.status;
                const isRowSaving = savingMemberId === row.memberId;
                return (
                  <div
                    key={row.memberId}
                    className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <InitialsAvatar
                        name={row.memberName}
                        tone={
                          current === 'PRESENT' ? 'emerald' : current === 'ABSENT' ? 'red' : 'amber'
                        }
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {row.memberName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {row.phone ?? 'No phone'} · {isRowSaving ? 'Saving...' : current}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:flex sm:gap-2">
                      {(['PRESENT', 'ABSENT', 'PENDING'] as const).map((st) => {
                        const Icon = st === 'PRESENT' ? Check : st === 'ABSENT' ? X : Clock;
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={!data.isEditable || isRowSaving}
                            onClick={() => void markSingle(row.memberId, st)}
                            className={`inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold transition-all duration-150 active:scale-[0.97] sm:px-3.5 sm:text-xs ${
                              current === st
                                ? st === 'PRESENT'
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : st === 'ABSENT'
                                    ? 'bg-red-600 text-white shadow-sm'
                                    : 'bg-amber-500 text-white shadow-sm'
                                : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                            } disabled:opacity-50`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span>{st}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </KaryakarLayout>
  );
}
