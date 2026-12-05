'use client';

import React, { useEffect, useState } from 'react';
import type { PlatformMandal, PlatformNirikshakItem } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuth } from '@/context/AuthContext';
import { ShieldCheck, UserPlus } from 'lucide-react';

export default function PlatformNirikshaksPage() {
  const { session, me } = useAuth();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);

  const [showAssign, setShowAssign] = useState(false);
  const [assignForm, setAssignForm] = useState({
    mandalId: '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });
  const [assignError, setAssignError] = useState<string | null>(null);

  const userId = me?.user.id ?? null;
  const q = debouncedSearch.trim() ? `?search=${encodeURIComponent(debouncedSearch.trim())}` : '';

  const { data: nirRes, loading, refresh: refreshNirikshaks } = useCachedQuery<{
    items: PlatformNirikshakItem[];
  }>(
    userId ? `${userId}:platform:nirikshaks:${q}` : null,
    () =>
      apiFetch<{ items: PlatformNirikshakItem[] }>(`/api/v1/platform/nirikshaks${q}`, {
        accessToken: session!.access_token,
      }),
    { enabled: Boolean(session?.access_token && userId), ttlMs: 45_000 }
  );

  const { data: mandalRes } = useCachedQuery<{ items: PlatformMandal[] }>(
    userId ? `${userId}:platform:mandals:dropdown` : null,
    () =>
      apiFetch<{ items: PlatformMandal[] }>('/api/v1/platform/mandals?page=1&pageSize=50', {
        accessToken: session!.access_token,
      }),
    { enabled: Boolean(session?.access_token && userId), ttlMs: 120_000 }
  );

  const items = nirRes?.items ?? [];
  const mandals = mandalRes?.items ?? [];

  useEffect(() => {
    if (!assignForm.mandalId && mandals[0]) {
      setAssignForm((f) => ({ ...f, mandalId: mandals[0].id }));
    }
  }, [assignForm.mandalId, mandals]);

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token) return;
    setAssignError(null);
    try {
      await apiFetch(`/api/v1/platform/mandals/${assignForm.mandalId}/nirikshak`, {
        method: 'POST',
        accessToken: session.access_token,
        body: JSON.stringify({
          fullName: assignForm.fullName,
          email: assignForm.email,
          phone: assignForm.phone || undefined,
          password: assignForm.password || undefined,
        }),
      });
      setShowAssign(false);
      setAssignForm((f) => ({ ...f, fullName: '', email: '', phone: '', password: '' }));
      if (userId) invalidateCachePrefix(`${userId}:platform:`);
      await refreshNirikshaks();
    } catch (err) {
      setAssignError(err instanceof ApiRequestError ? err.message : 'Failed to assign Nirikshak');
    }
  }

  async function handleToggleMembership(item: PlatformNirikshakItem) {
    if (!session?.access_token) return;
    const nextStatus = item.membershipStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    await apiFetch(`/api/v1/platform/nirikshaks/${item.membershipId}/status`, {
      method: 'PATCH',
      accessToken: session.access_token,
      body: JSON.stringify({ status: nextStatus }),
    });
    if (userId) invalidateCachePrefix(`${userId}:platform:`);
    await refreshNirikshaks();
  }

  return (
    <PlatformLayout
      title="Nirikshaks"
      breadcrumb="Nirikshaks"
      actions={
        <button
          type="button"
          onClick={() => setShowAssign(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <UserPlus className="h-3.5 w-3.5 text-amber-300" />
          Assign / Replace Nirikshak
        </button>
      }
    >
      <div className="sticky top-0 z-10 -mx-4 mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 bg-[#FFFDF9]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:bg-white/95 sm:p-3.5">
        <input
          type="search"
          placeholder="Search Nirikshak..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
        />
        <span className="text-xs font-medium text-stone-500">
          {items.length} Nirikshak(s)
        </span>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
            Loading Nirikshaks...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
            No Nirikshaks found.
          </div>
        ) : (
          items.map((n) => (
            <div key={n.membershipId} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate font-semibold text-[#231F20]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#ED2124]" />
                    <span className="truncate">{n.fullName}</span>
                  </p>
                  <p className="truncate text-xs text-stone-500">{n.email}</p>
                </div>
                <StatusBadge status={n.membershipStatus} />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-stone-600">
                <span className="truncate">
                  Mandal: <span className="font-medium text-[#231F20]">{n.mandalName}</span>
                </span>
              </div>
              <div className="mt-3 flex justify-end border-t border-stone-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => void handleToggleMembership(n)}
                  className="min-h-[36px] rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-[#231F20] hover:bg-[#FFF8EE]"
                >
                  {n.membershipStatus === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-xs md:block">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-[#FFFDF9] text-left text-xs font-semibold uppercase text-stone-500">
            <tr>
              <th className="px-4 py-3">Nirikshak</th>
              <th className="px-4 py-3">Assigned Mandal</th>
              <th className="px-4 py-3">Membership</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                  Loading Nirikshaks...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                  No Nirikshaks found.
                </td>
              </tr>
            ) : (
              items.map((n) => (
                <tr key={n.membershipId} className="transition-colors hover:bg-[#FFFDF9]">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#231F20]">{n.fullName}</p>
                    <p className="text-xs text-stone-500">{n.email}</p>
                  </td>
                  <td className="px-4 py-3 font-medium text-[#231F20]">
                    {n.mandalName}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={n.membershipStatus} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleToggleMembership(n)}
                      className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-[#231F20] hover:bg-[#FFF8EE]"
                    >
                      {n.membershipStatus === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAssign}
            className="animate-scale-in max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">Assign or Replace Nirikshak</h2>
            <p className="text-xs text-slate-600">
              Assigning a new Nirikshak deactivates the previous primary Nirikshak
              for that Mandal only without affecting other Mandals.
            </p>
            {assignError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                {assignError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">Target Mandal *</label>
              <select
                required
                value={assignForm.mandalId}
                onChange={(e) => setAssignForm({ ...assignForm, mandalId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {mandals.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.slug})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name *</label>
              <input
                type="text"
                required
                value={assignForm.fullName}
                onChange={(e) => setAssignForm({ ...assignForm, fullName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Email *</label>
              <input
                type="email"
                required
                value={assignForm.email}
                onChange={(e) => setAssignForm({ ...assignForm, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={assignForm.phone}
                onChange={(e) => setAssignForm({ ...assignForm, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Initial Password (min 8 chars, optional)
              </label>
              <input
                type="password"
                minLength={8}
                placeholder="Set for immediate login without email invite"
                value={assignForm.password}
                onChange={(e) => setAssignForm({ ...assignForm, password: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAssign(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Assign
              </button>
            </div>
          </form>
        </div>
      )}
    </PlatformLayout>
  );
}
