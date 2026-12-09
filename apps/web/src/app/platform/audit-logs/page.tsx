'use client';

import React, { useMemo, useState } from 'react';
import type { PlatformActivityLogItem } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

export default function PlatformAuditLogsPage() {
  const { session, me } = useAuth();
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('');

  const { data, loading, error } = useCachedQuery<{ items: PlatformActivityLogItem[] }>(
    me?.user.id ? `${me.user.id}:platform:audit-logs` : null,
    () =>
      apiFetch<{ items: PlatformActivityLogItem[] }>('/api/v1/platform/activity-logs?limit=100', {
        accessToken: session!.access_token,
      }),
    { enabled: Boolean(session?.access_token && me?.user.id), ttlMs: 20_000 }
  );

  const allItems = data?.items ?? [];
  const entityTypes = useMemo(
    () => Array.from(new Set(allItems.map((i) => i.entityType))).sort(),
    [allItems]
  );

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (entityFilter && item.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        item.action.toLowerCase().includes(q) ||
        item.entityType.toLowerCase().includes(q) ||
        (item.actorName ?? '').toLowerCase().includes(q) ||
        (item.mandalName ?? '').toLowerCase().includes(q)
      );
    });
  }, [allItems, entityFilter, search]);

  return (
    <PlatformLayout title="Audit Logs">
      <MobileSearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search action, actor, or Mandal..."
        activeFilterCount={entityFilter ? 1 : 0}
        onClearFilters={() => setEntityFilter('')}
        filters={
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-48"
          >
            <option value="">All Entity Types</option>
            {entityTypes.map((et) => (
              <option key={et} value={et}>
                {et}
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

      {/* Mobile List */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">No audit records found.</div>
        ) : (
          <div className="divide-y divide-stone-100">
            {items.map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <InitialsAvatar name={log.actorName ?? 'System'} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{log.action}</p>
                    <p className="truncate text-xs text-slate-500">
                      {log.actorName ?? 'System'} · {log.mandalName ?? log.entityType}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {new Date(log.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white md:block">
        <table className="min-w-full divide-y divide-stone-200 text-xs">
          <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Mandal</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Timestamp (IST)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-0">
                  <TableSkeleton rows={5} cols={5} />
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No audit records match your filter.
                </td>
              </tr>
            ) : (
              items.map((log) => (
                <tr key={log.id} className="hover:bg-[#FFFDF9]">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{log.action}</td>
                  <td className="px-4 py-2.5 text-slate-700">{log.actorName ?? 'System'}</td>
                  <td className="px-4 py-2.5 text-slate-600">{log.mandalName ?? 'Platform'}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                    {log.entityType}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {new Date(log.createdAt).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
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
