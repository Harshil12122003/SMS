'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { KaryakarPerformanceData, MandalMemberItem } from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuth } from '@/context/AuthContext';
import { ChevronRight, Download, FileSpreadsheet, UserPlus } from 'lucide-react';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';
import { ModalDialog } from '@/components/ui/ModalDialog';

type MemberFilter = 'ALL' | 'ACTIVE' | 'DEACTIVATED' | 'WARNINGS';

function KaryakarMembersContent() {
  const { session, me, selectedMandal } = useAuth();
  const searchParams = useSearchParams();
  const initialFilter = searchParams.get('filter') === 'warnings' ? 'WARNINGS' : 'ALL';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MemberFilter>(initialFilter);
  const debouncedSearch = useDebouncedValue(search, 250);
  const [showAdd, setShowAdd] = useState(false);
  const [savingMember, setSavingMember] = useState(false);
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

  const { data: perfRes } = useCachedQuery<KaryakarPerformanceData>(
    cachePrefix ? `${cachePrefix}performance` : null,
    () =>
      apiFetch<KaryakarPerformanceData>('/api/v1/karyakar/performance', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && cachePrefix), ttlMs: 30_000 }
  );

  const perfByMember = useMemo(() => {
    const map = new Map<string, { presentCount: number; eligibleCount: number; attendancePercentage: number }>();
    for (const p of perfRes?.memberPerformance ?? []) {
      map.set(p.memberId, {
        presentCount: p.presentCount,
        eligibleCount: p.eligibleCount,
        attendancePercentage: p.attendancePercentage,
      });
    }
    return map;
  }, [perfRes]);

  const allItems = res?.items ?? [];
  const items = useMemo(() => {
    return allItems.filter((m) => {
      if (statusFilter === 'ACTIVE') return m.status === 'ACTIVE';
      if (statusFilter === 'DEACTIVATED') return m.status === 'DEACTIVATED';
      if (statusFilter === 'WARNINGS') return m.status === 'ACTIVE' && m.consecutiveAbsences >= 2;
      return true;
    });
  }, [allItems, statusFilter]);

  function handleExportCsv() {
    const rows = [
      ['Haribhakt', 'Phone', 'Joining Date', 'Attendance %', 'Absence Streak', 'Status'].join(','),
      ...items.map((m) => {
        const perf = perfByMember.get(m.id);
        return [
          `"${m.fullName.replace(/"/g, '""')}"`,
          `"${(m.phone ?? '').replace(/"/g, '""')}"`,
          m.joiningDate,
          perf ? `${perf.attendancePercentage}%` : '—',
          m.consecutiveAbsences,
          m.status,
        ].join(',');
      }),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `my-haribhakto-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId || savingMember) return;
    setFormError(null);
    setSavingMember(true);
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
    } finally {
      setSavingMember(false);
    }
  }

  return (
    <KaryakarLayout
      title="My Haribhakto"
      breadcrumb="My Haribhakto"
      actions={
        <>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            className="hidden min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#231F20] hover:border-[#E69B24] hover:bg-[#FFF8EE] disabled:opacity-50 sm:inline-flex"
          >
            <Download className="h-3.5 w-3.5 text-[#D97706]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <UserPlus className="h-3.5 w-3.5 text-amber-300" />
            Add Haribhakt
          </button>
        </>
      }
    >
      <MobileSearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search assigned Haribhakto..."
        activeFilterCount={statusFilter !== 'ALL' ? 1 : 0}
        onClearFilters={() => setStatusFilter('ALL')}
        trailingAction={
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            aria-label="Download Excel CSV"
            title="Download Excel (CSV)"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 active:scale-95 disabled:opacity-40"
          >
            <FileSpreadsheet className="h-4 w-4" />
          </button>
        }
        filters={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as MemberFilter)}
            className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-52"
          >
            <option value="ALL">All Haribhakto ({allItems.length})</option>
            <option value="ACTIVE">Active Only</option>
            <option value="WARNINGS">Absence Warnings (2+)</option>
            <option value="DEACTIVATED">Deactivated</option>
          </select>
        }
      />

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
        {loading ? (
          <div className="p-6 text-center text-sm text-stone-500">
            Loading Haribhakto...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-stone-500">
            No Haribhakto match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {items.map((m) => {
              const perf = perfByMember.get(m.id);
              return (
                <Link
                  key={m.id}
                  href={`/karyakar/members/${m.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FFFDF9]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <InitialsAvatar
                      name={m.fullName}
                      tone={m.status === 'DEACTIVATED' ? 'red' : m.consecutiveAbsences >= 2 ? 'amber' : 'default'}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#231F20]">{m.fullName}</p>
                      <p className="truncate text-xs text-stone-500">
                        {m.phone ?? `Joined ${m.joiningDate}`}
                        {m.consecutiveAbsences >= 2 ? ` · Streak ${m.consecutiveAbsences}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-right">
                    <div>
                      <p className="text-sm font-bold text-emerald-700">
                        {perf ? `${perf.attendancePercentage}%` : '—'}
                      </p>
                      <p className="text-[11px] text-stone-500">{m.status}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-stone-400" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Haribhakt</th>
              <th className="px-4 py-3">Joining Date</th>
              <th className="px-4 py-3">Attendance %</th>
              <th className="px-4 py-3">Absence Streak</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-0">
                  <TableSkeleton rows={4} cols={6} />
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No Haribhakto match the current filter.
                </td>
              </tr>
            ) : (
              items.map((m) => {
                const perf = perfByMember.get(m.id);
                return (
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
                  <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                    {perf ? `${perf.attendancePercentage}% (${perf.presentCount}/${perf.eligibleCount})` : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">
                    <span
                      className={
                        m.consecutiveAbsences >= 3
                          ? 'rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-800'
                          : m.consecutiveAbsences >= 2
                            ? 'rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800'
                            : 'text-slate-700'
                      }
                    >
                      {m.consecutiveAbsences}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={m.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/karyakar/members/${m.id}`}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      View Details
                    </Link>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Register Haribhakt"
        subtitle="New Haribhakt will be automatically assigned to your team."
        icon={<UserPlus className="h-4 w-4" />}
        disabled={savingMember}
      >
        <form onSubmit={handleAdd} className="space-y-3.5">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Rajeshbhai Patel"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="mt-1.5 h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Phone Number
              </label>
              <input
                type="tel"
                placeholder="e.g. 9876543210"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Joining Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 border-t border-stone-100 pt-3.5 dark:border-slate-800">
            <button
              type="button"
              disabled={savingMember}
              onClick={() => setShowAdd(false)}
              className="min-h-[38px] rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-stone-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMember}
              className="min-h-[38px] rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {savingMember ? 'Saving...' : 'Save Haribhakt'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </KaryakarLayout>
  );
}

export default function KaryakarMembersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading Haribhakto...</div>}>
      <KaryakarMembersContent />
    </Suspense>
  );
}
