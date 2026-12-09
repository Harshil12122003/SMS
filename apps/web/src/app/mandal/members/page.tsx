'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MandalKaryakarItem, MandalMemberItem } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuth } from '@/context/AuthContext';
import { ChevronRight, UserPlus } from 'lucide-react';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';
import { ModalDialog } from '@/components/ui/ModalDialog';

function MembersContent() {
  const { session, me, selectedMandal } = useAuth();
  const searchParams = useSearchParams();

  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState('');
  const [karyakarFilter, setKaryakarFilter] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(searchParams.get('unassigned') === '1');

  const [showAdd, setShowAdd] = useState(searchParams.get('add') === '1');
  const [savingMember, setSavingMember] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    address: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    assignedKaryakarId: '',
  });

  const userScope = me?.user.id && selectedMandal?.mandalId
    ? `${me.user.id}:${selectedMandal.mandalId}`
    : null;

  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
  if (statusFilter) params.set('status', statusFilter);
  if (karyakarFilter) params.set('karyakarId', karyakarFilter);
  if (unassignedOnly) params.set('unassignedOnly', 'true');
  const queryString = params.toString();

  const { data: memRes, loading, refresh: refreshMembers } = useCachedQuery<{
    items: MandalMemberItem[];
    total: number;
  }>(
    userScope ? `${userScope}:mandal:members:${queryString}` : null,
    () =>
      apiFetch<{ items: MandalMemberItem[]; total: number }>(
        `/api/v1/mandal/members?${queryString}`,
        { accessToken: session!.access_token, mandalId: selectedMandal!.mandalId }
      ),
    { enabled: Boolean(session?.access_token && userScope), ttlMs: 30_000 }
  );

  const { data: karRes } = useCachedQuery<{ items: MandalKaryakarItem[] }>(
    userScope ? `${userScope}:mandal:karyakars:dropdown` : null,
    () =>
      apiFetch<{ items: MandalKaryakarItem[] }>('/api/v1/mandal/karyakars', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && userScope), ttlMs: 120_000 }
  );

  const items = memRes?.items ?? [];
  const total = memRes?.total ?? 0;
  const karyakars = karRes?.items ?? [];

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId || savingMember) return;
    setFormError(null);
    setSavingMember(true);
    try {
      await apiFetch('/api/v1/mandal/members', {
        method: 'POST',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({
          fullName: form.fullName,
          phone: form.phone || undefined,
          email: form.email || undefined,
          address: form.address || undefined,
          joiningDate: form.joiningDate,
          assignedKaryakarId: form.assignedKaryakarId || undefined,
        }),
      });
      setShowAdd(false);
      setForm({
        fullName: '',
        phone: '',
        email: '',
        address: '',
        joiningDate: new Date().toISOString().slice(0, 10),
        assignedKaryakarId: '',
      });
      if (userScope) invalidateCachePrefix(`${userScope}:mandal:`);
      await refreshMembers();
    } catch (err) {
      setFormError(err instanceof ApiRequestError ? err.message : 'Failed to add member');
    } finally {
      setSavingMember(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <MandalLayout
      title="Haribhakto"
      breadcrumb="Haribhakto"
      actions={
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <UserPlus className="h-3.5 w-3.5 text-amber-300" />
          Add Haribhakt
        </button>
      }
    >
      <MobileSearchFilterBar
        search={search}
        onSearchChange={(val) => {
          setPage(1);
          setSearch(val);
        }}
        searchPlaceholder="Search name, phone, email..."
        activeFilterCount={
          (statusFilter ? 1 : 0) + (karyakarFilter ? 1 : 0) + (unassignedOnly ? 1 : 0)
        }
        onClearFilters={() => {
          setPage(1);
          setStatusFilter('');
          setKaryakarFilter('');
          setUnassignedOnly(false);
        }}
        filters={
          <>
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-36"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="DEACTIVATED">DEACTIVATED</option>
            </select>
            <select
              value={karyakarFilter}
              onChange={(e) => {
                setPage(1);
                setKaryakarFilter(e.target.value);
              }}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-44"
            >
              <option value="">All Karyakars</option>
              {karyakars.map((k) => (
                <option key={k.userId} value={k.userId}>
                  {k.fullName}
                </option>
              ))}
            </select>
            <label className="flex h-10 items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={unassignedOnly}
                onChange={(e) => {
                  setPage(1);
                  setUnassignedOnly(e.target.checked);
                }}
              />
              Unassigned Only
            </label>
          </>
        }
      />

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
        {loading ? (
          <div className="p-6 text-center text-sm text-stone-500">
            Loading Haribhakto...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-stone-500">
            No Haribhakto found.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {items.map((m) => (
              <Link
                key={m.id}
                href={`/mandal/members/${m.id}`}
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
                      {m.assignedKaryakarName ?? 'Unassigned'} · {m.phone ?? `Joined ${m.joiningDate}`}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={m.status} />
                  <ChevronRight className="h-4 w-4 text-stone-400" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Haribhakt</th>
              <th className="px-4 py-3">Sampark Karyakar</th>
              <th className="px-4 py-3">Joining Date</th>
              <th className="px-4 py-3">Absence Streak</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Loading Haribhakto...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No Haribhakto found.
                </td>
              </tr>
            ) : (
              items.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/mandal/members/${m.id}`}
                      className="font-semibold text-slate-900 hover:underline"
                    >
                      {m.fullName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {m.phone ?? 'No phone'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {m.assignedKaryakarName ? (
                      <span>
                        {m.assignedKaryakarName}
                        {!m.assignedKaryakarActive && (
                          <span className="ml-1 text-amber-700">(Inactive)</span>
                        )}
                      </span>
                    ) : (
                      <span className="text-amber-700">Unassigned</span>
                    )}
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
                      href={`/mandal/members/${m.id}`}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      View Details
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
        <span>
          Page {page} of {totalPages} ({total} total)
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[36px] rounded-xl border border-stone-200 bg-white px-3.5 py-1.5 font-medium text-[#231F20] hover:bg-[#FFF8EE] disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => p + 1);
              document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[36px] rounded-xl border border-stone-200 bg-white px-3.5 py-1.5 font-medium text-[#231F20] hover:bg-[#FFF8EE] disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      <ModalDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Register Haribhakt"
        subtitle="Add a Haribhakt to this Mandal and optionally assign a Sampark Karyakar."
        icon={<UserPlus className="h-4 w-4" />}
        disabled={savingMember}
      >
        <form onSubmit={handleAddMember} className="space-y-3.5">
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Assign Sampark Karyakar
            </label>
            <select
              value={form.assignedKaryakarId}
              onChange={(e) => setForm({ ...form, assignedKaryakarId: e.target.value })}
              className="mt-1.5 h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            >
              <option value="">Unassigned</option>
              {karyakars
                .filter((k) => k.status === 'ACTIVE')
                .map((k) => (
                  <option key={k.userId} value={k.userId}>
                    {k.fullName}
                  </option>
                ))}
            </select>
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
    </MandalLayout>
  );
}

export default function MandalMembersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading...</div>}>
      <MembersContent />
    </Suspense>
  );
}
