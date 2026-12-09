'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MandalSabhaEventItem, MandalSettingsData, SabhaStatus } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';
import { CalendarPlus } from 'lucide-react';
import { InitialsAvatar } from '@/components/ui/MobileSearchFilterBar';

function SabhasContent() {
  const { session, me, selectedMandal } = useAuth();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(searchParams.get('create') === '1');
  const [form, setForm] = useState({
    title: 'Weekly Satsang Sabha',
    sabhaDate: new Date().toISOString().slice(0, 10),
    startTime: '17:00',
    endTime: '19:00',
  });

  const userScope = me?.user.id && selectedMandal?.mandalId
    ? `${me.user.id}:${selectedMandal.mandalId}`
    : null;

  const { data, loading, refresh } = useCachedQuery<{
    items: MandalSabhaEventItem[];
    settings: MandalSettingsData;
  }>(
    userScope ? `${userScope}:mandal:sabhas-and-settings` : null,
    async () => {
      const [evRes, setRes] = await Promise.all([
        apiFetch<{ items: MandalSabhaEventItem[] }>('/api/v1/mandal/sabha-events', {
          accessToken: session!.access_token,
          mandalId: selectedMandal!.mandalId,
        }),
        apiFetch<{ settings: MandalSettingsData }>('/api/v1/mandal/settings', {
          accessToken: session!.access_token,
          mandalId: selectedMandal!.mandalId,
        }),
      ]);
      return { items: evRes.items, settings: setRes.settings };
    },
    { enabled: Boolean(session?.access_token && userScope), ttlMs: 45_000 }
  );

  const items = data?.items ?? [];

  useEffect(() => {
    if (data?.settings?.sabhaStartTime || data?.settings?.sabhaEndTime) {
      setForm((f) => ({
        ...f,
        startTime: data.settings.sabhaStartTime ?? f.startTime,
        endTime: data.settings.sabhaEndTime ?? f.endTime,
      }));
    }
  }, [data?.settings?.sabhaStartTime, data?.settings?.sabhaEndTime]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setError(null);
    try {
      await apiFetch('/api/v1/mandal/sabha-events', {
        method: 'POST',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      if (userScope) invalidateCachePrefix(`${userScope}:mandal:`);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to create Sabha');
    }
  }

  async function handleStatus(id: string, status: SabhaStatus) {
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setError(null);
    try {
      await apiFetch(`/api/v1/mandal/sabha-events/${id}/status`, {
        method: 'POST',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({ status }),
      });
      if (userScope) invalidateCachePrefix(`${userScope}:mandal:`);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to update status');
    }
  }

  return (
    <MandalLayout
      title="Sabha Events"
      breadcrumb="Sabha Events"
      actions={
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <CalendarPlus className="h-3.5 w-3.5 text-amber-300" />
          Create Sabha
        </button>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Loading Sabha events...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No Sabha events scheduled yet.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {items.map((ev) => (
              <div key={ev.id} className="space-y-2.5 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <InitialsAvatar
                      name={ev.title}
                      tone={ev.status === 'OPEN' ? 'amber' : ev.status === 'COMPLETED' ? 'emerald' : 'default'}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{ev.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {ev.sabhaDate} · {ev.startTime}{ev.endTime ? `–${ev.endTime}` : ''} · Visitors: {ev.visitorCount}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        P: {ev.presentCount} · A: {ev.absentCount} · Pend: {ev.pendingCount}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={ev.status} />
                </div>

                {(ev.status === 'SCHEDULED' || ev.status === 'OPEN' || ev.status === 'COMPLETED') && (
                  <div className="flex flex-wrap gap-1.5 pl-[52px]">
                    {ev.status === 'SCHEDULED' && (
                      <button
                        type="button"
                        onClick={() => void handleStatus(ev.id, 'OPEN')}
                        className="min-h-[32px] rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"
                      >
                        Open
                      </button>
                    )}
                    {(ev.status === 'OPEN' || ev.status === 'COMPLETED') && (
                      <Link
                        href={`/mandal/attendance?sabhaId=${ev.id}`}
                        className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        Attendance
                      </Link>
                    )}
                    {ev.status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() => void handleStatus(ev.id, 'COMPLETED')}
                        className="min-h-[32px] rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
                      >
                        Complete
                      </button>
                    )}
                    {(ev.status === 'SCHEDULED' || ev.status === 'OPEN') && (
                      <button
                        type="button"
                        onClick={() => void handleStatus(ev.id, 'CANCELLED')}
                        className="min-h-[32px] rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Sabha</th>
              <th className="px-4 py-3">Date & Time (IST)</th>
              <th className="px-4 py-3">Attendance</th>
              <th className="px-4 py-3">Visitors</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Loading Sabha events...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No Sabha events scheduled yet.
                </td>
              </tr>
            ) : (
              items.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{ev.title}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {ev.sabhaDate} · {ev.startTime}{ev.endTime ? `–${ev.endTime}` : ''} ({ev.timezone})
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    P: {ev.presentCount} · A: {ev.absentCount} · Pending: {ev.pendingCount}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">
                    {ev.visitorCount}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={ev.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {ev.status === 'SCHEDULED' && (
                        <button
                          type="button"
                          onClick={() => void handleStatus(ev.id, 'OPEN')}
                          className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Open
                        </button>
                      )}
                      {(ev.status === 'OPEN' || ev.status === 'COMPLETED') && (
                        <Link
                          href={`/mandal/attendance?sabhaId=${ev.id}`}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                        >
                          Attendance
                        </Link>
                      )}
                      {ev.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => void handleStatus(ev.id, 'COMPLETED')}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
                        >
                          Complete
                        </button>
                      )}
                      {(ev.status === 'SCHEDULED' || ev.status === 'OPEN') && (
                        <button
                          type="button"
                          onClick={() => void handleStatus(ev.id, 'CANCELLED')}
                          className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreate}
            className="animate-scale-in max-h-[85dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
          >
            <h2 className="text-base font-bold text-slate-900">Create Sabha</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700">Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Date *</label>
                <input
                  type="date"
                  required
                  value={form.sabhaDate}
                  onChange={(e) => setForm({ ...form, sabhaDate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Start Time (IST) *
                </label>
                <input
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  End Time (IST) *
                </label>
                <input
                  type="time"
                  required
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Create Sabha
              </button>
            </div>
          </form>
        </div>
      )}
    </MandalLayout>
  );
}

export default function MandalSabhasPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading...</div>}>
      <SabhasContent />
    </Suspense>
  );
}
