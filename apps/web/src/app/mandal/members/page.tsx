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
import { UserPlus } from 'lucide-react';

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
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setFormError(null);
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
          Add Haribhakto
        </button>
      }
    >
      <div className="sticky top-0 z-10 -mx-4 mb-4 grid grid-cols-1 gap-2.5 border-b border-stone-200/80 bg-[#FFFDF9]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:grid-cols-4 sm:gap-3 sm:rounded-2xl sm:border sm:bg-white/95 sm:p-4">
        <input
          type="search"
          placeholder="Search ID, name, phone, email..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Karyakars</option>
          {karyakars.map((k) => (
            <option key={k.userId} value={k.userId}>
              {k.fullName}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={unassignedOnly}
            onChange={(e) => {
              setPage(1);
              setUnassignedOnly(e.target.checked);
            }}
          />
          Unassigned / Needs Reassignment
        </label>
      </div>

      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading Haribhakto...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No Haribhakto found.
          </div>
        ) : (
          items.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/mandal/members/${m.id}`}
                    className="block truncate font-semibold text-slate-900 hover:underline"
                  >
                    {m.fullName}
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {m.phone ?? 'No phone'}
                  </p>
                </div>
                <StatusBadge status={m.status} />
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs text-slate-600">
                <p className="truncate">
                  Karyakar:{' '}
                  {m.assignedKaryakarName ? (
                    <span className="font-medium text-slate-800">
                      {m.assignedKaryakarName}
                      {!m.assignedKaryakarActive && (
                        <span className="ml-1 text-amber-700">(Inactive)</span>
                      )}
                    </span>
                  ) : (
                    <span className="text-amber-700">Unassigned</span>
                  )}
                </p>
                <p className="text-right">
                  Absences: <span className="font-medium text-slate-800">{m.consecutiveAbsences}</span>
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <span className="text-slate-500">Joined {m.joiningDate}</span>
                <Link
                  href={`/mandal/members/${m.id}`}
                  className="inline-flex min-h-[36px] items-center rounded-md border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Open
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
              <th className="px-4 py-3">Karyakar</th>
              <th className="px-4 py-3">Joining Date</th>
              <th className="px-4 py-3">Absences</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Profile</th>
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
                      Open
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
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAddMember}
            className="animate-scale-in max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">Register Haribhakto</h2>
            {formError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                {formError}
              </div>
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
            <div className="grid gap-3 sm:grid-cols-2">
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
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Assign Sampark Karyakar
              </label>
              <select
                value={form.assignedKaryakarId}
                onChange={(e) => setForm({ ...form, assignedKaryakarId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                Save Haribhakto
              </button>
            </div>
          </form>
        </div>
      )}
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
