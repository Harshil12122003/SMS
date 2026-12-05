'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { MandalMemberItem } from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuth } from '@/context/AuthContext';
import { UserPlus } from 'lucide-react';

export default function KaryakarMembersPage() {
  const { session, me, selectedMandal } = useAuth();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [showAdd, setShowAdd] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    joiningDate: new Date().toISOString().slice(0, 10),
  });

  const cachePrefix =
    me?.user.id && selectedMandal?.mandalId
      ? `${me.user.id}:${selectedMandal.mandalId}:karyakar:`
      : null;

  const { data: res, loading, refresh } = useCachedQuery<{ items: MandalMemberItem[] }>(
    cachePrefix ? `${cachePrefix}members:${debouncedSearch.trim()}` : null,
    () => {
      const q = debouncedSearch.trim()
        ? `?search=${encodeURIComponent(debouncedSearch.trim())}`
        : '';
      return apiFetch<{ items: MandalMemberItem[] }>(`/api/v1/karyakar/members${q}`, {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      });
    },
    { enabled: Boolean(session?.access_token && cachePrefix), ttlMs: 30_000 }
  );
  const items = res?.items ?? [];

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setFormError(null);
    try {
      await apiFetch('/api/v1/karyakar/members', {
        method: 'POST',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({
          fullName: form.fullName,
          phone: form.phone || undefined,
          joiningDate: form.joiningDate,
        }),
      });
      setShowAdd(false);
      setForm({ fullName: '', phone: '', joiningDate: new Date().toISOString().slice(0, 10) });
      if (cachePrefix) invalidateCachePrefix(cachePrefix);
      await refresh();
    } catch (err) {
      setFormError(err instanceof ApiRequestError ? err.message : 'Failed to add member');
    }
  }

  return (
    <KaryakarLayout
      title="My Haribhakto"
      breadcrumb="My Haribhakto"
      actions={
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <UserPlus className="h-3.5 w-3.5 text-amber-300" />
          Add Haribhakto
        </button>
      }
    >
      <div className="sticky top-0 z-10 -mx-4 mb-4 border-b border-stone-200/80 bg-[#FFFDF9]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:bg-white/95 sm:p-4">
        <input
          type="search"
          placeholder="Search assigned Haribhakto by name, phone, or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#E69B24] focus:outline-none"
        />
      </div>

      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading Haribhakto...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No Haribhakto assigned to your team yet.
          </div>
        ) : (
          items.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/karyakar/members/${m.id}`}
                    className="block truncate font-semibold text-slate-900 hover:underline"
                  >
                    {m.fullName}
                  </Link>
                  <p className="truncate text-xs text-slate-500">{m.phone ?? 'No phone'}</p>
                </div>
                <StatusBadge status={m.status} />
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                <span>Joined {m.joiningDate}</span>
                <span>
                  Absences: <span className="font-medium text-slate-800">{m.consecutiveAbsences}</span>
                </span>
              </div>

              <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5">
                <Link
                  href={`/karyakar/members/${m.id}`}
                  className="inline-flex min-h-[36px] items-center rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  View
                </Link>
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
              <th className="px-4 py-3">Joining Date</th>
              <th className="px-4 py-3">Consecutive Absences</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Profile</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-0">
                  <TableSkeleton rows={4} cols={5} />
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No Haribhakto assigned to your team yet.
                </td>
              </tr>
            ) : (
              items.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/karyakar/members/${m.id}`}
                      className="font-semibold text-slate-900 hover:underline"
                    >
                      {m.fullName}
                    </Link>
                    <p className="text-xs text-slate-500">{m.phone ?? 'No phone'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{m.joiningDate}</td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">
                    {m.consecutiveAbsences}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={m.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/karyakar/members/${m.id}`}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAdd}
            className="animate-scale-in max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">Add Haribhakto to My Team</h2>
            {formError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{formError}</div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Joining Date *</label>
              <input
                type="date"
                required
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </KaryakarLayout>
  );
}
