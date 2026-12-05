'use client';

import React, { useState } from 'react';
import type { PlatformUserItem } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuth } from '@/context/AuthContext';
import { User } from 'lucide-react';

export default function PlatformUsersPage() {
  const { session, me } = useAuth();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);

  const userId = me?.user.id ?? null;
  const q = debouncedSearch.trim() ? `?search=${encodeURIComponent(debouncedSearch.trim())}` : '';

  const { data, loading, refresh } = useCachedQuery<{ items: PlatformUserItem[] }>(
    userId ? `${userId}:platform:users:${q}` : null,
    () =>
      apiFetch<{ items: PlatformUserItem[] }>(`/api/v1/platform/users${q}`, {
        accessToken: session!.access_token,
      }),
    { enabled: Boolean(session?.access_token && userId), ttlMs: 45_000 }
  );

  const items = data?.items ?? [];

  async function handleToggleUser(u: PlatformUserItem) {
    if (!session?.access_token) return;
    await apiFetch(`/api/v1/platform/users/${u.id}/status`, {
      method: 'PATCH',
      accessToken: session.access_token,
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    if (userId) invalidateCachePrefix(`${userId}:platform:`);
    await refresh();
  }

  return (
    <PlatformLayout title="Platform Users" breadcrumb="Platform Users">
      <div className="sticky top-0 z-10 -mx-4 mb-4 border-b border-stone-200/80 bg-[#FFFDF9]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:bg-white/95 sm:p-4">
        <input
          type="search"
          placeholder="Search global users by name, email, or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading users...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No users found.
          </div>
        ) : (
          items.map((u) => (
            <div key={u.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate font-semibold text-slate-900">
                    <User className="h-4 w-4 shrink-0 text-slate-500" />
                    <span className="truncate">{u.fullName}</span>
                  </p>
                  <p className="truncate text-xs text-slate-500">{u.email}</p>
                </div>
                <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
              </div>
              <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                <p>
                  Platform Roles:{' '}
                  <span className="font-medium text-slate-800">
                    {u.platformRoles.length > 0 ? u.platformRoles.join(', ') : '—'}
                  </span>
                </p>
                <p className="line-clamp-2">
                  Memberships:{' '}
                  <span className="text-slate-800">
                    {u.memberships.length === 0
                      ? 'None'
                      : u.memberships.map((m) => `${m.mandalName} (${m.role})`).join(', ')}
                  </span>
                </p>
              </div>
              {u.id !== me?.user.id && (
                <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleUser(u)}
                    className="min-h-[36px] rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {u.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Platform Roles</th>
              <th className="px-4 py-3">Mandal Memberships</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading users...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No users found.
                </td>
              </tr>
            ) : (
              items.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{u.fullName}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {u.platformRoles.length > 0 ? u.platformRoles.join(', ') : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {u.memberships.length === 0
                      ? 'None'
                      : u.memberships.map((m) => `${m.mandalName} (${m.role})`).join(', ')}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.id !== me?.user.id && (
                      <button
                        type="button"
                        onClick={() => void handleToggleUser(u)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </PlatformLayout>
  );
}
