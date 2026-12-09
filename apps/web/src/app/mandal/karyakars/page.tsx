'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MandalKaryakarItem } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { invalidateCachePrefix, useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';
import { ChevronRight, UserPlus } from 'lucide-react';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';
import { ModalDialog } from '@/components/ui/ModalDialog';

function KaryakarsContent() {
  const { session, me, selectedMandal } = useAuth();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(searchParams.get('add') === '1');
  const [savingKaryakar, setSavingKaryakar] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' });

  const userScope = me?.user.id && selectedMandal?.mandalId
    ? `${me.user.id}:${selectedMandal.mandalId}`
    : null;

  const { data, loading, refresh } = useCachedQuery<{ items: MandalKaryakarItem[] }>(
    userScope ? `${userScope}:mandal:karyakars` : null,
    () =>
      apiFetch<{ items: MandalKaryakarItem[] }>('/api/v1/mandal/karyakars', {
        accessToken: session!.access_token,
        mandalId: selectedMandal!.mandalId,
      }),
    { enabled: Boolean(session?.access_token && userScope), ttlMs: 45_000 }
  );

  const allItems = data?.items ?? [];
  const items = allItems.filter((k) => {
    if (!search.trim()) return true;
    const t = search.trim().toLowerCase();
    return (
      k.fullName.toLowerCase().includes(t) ||
      k.email.toLowerCase().includes(t) ||
      (k.phone ?? '').toLowerCase().includes(t)
    );
  });

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId || savingKaryakar) return;
    setFormError(null);
    setSavingKaryakar(true);
    try {
      await apiFetch('/api/v1/mandal/karyakars', {
        method: 'POST',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone || undefined,
          password: form.password || undefined,
        }),
      });
      setShowAdd(false);
      setForm({ fullName: '', email: '', phone: '', password: '' });
      if (userScope) invalidateCachePrefix(`${userScope}:mandal:`);
      await refresh();
    } catch (err) {
      setFormError(err instanceof ApiRequestError ? err.message : 'Failed to add Karyakar');
    } finally {
      setSavingKaryakar(false);
    }
  }

  async function handleToggle(k: MandalKaryakarItem) {
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    const nextStatus = k.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    await apiFetch(`/api/v1/mandal/karyakars/${k.userId}/status`, {
      method: 'PATCH',
      accessToken: session.access_token,
      mandalId: selectedMandal.mandalId,
      body: JSON.stringify({ status: nextStatus }),
    });
    if (userScope) invalidateCachePrefix(`${userScope}:mandal:`);
    await refresh();
  }

  return (
    <MandalLayout
      title="Sampark Karyakars"
      breadcrumb="Sampark Karyakars"
      actions={
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <UserPlus className="h-3.5 w-3.5 text-amber-300" />
          Add Karyakar
        </button>
      }
    >
      <MobileSearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search Karyakar by name, email, phone..."
      />

      {/* Compact Mobile List */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Loading Karyakars...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No Sampark Karyakars match your search.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {items.map((k) => (
              <Link
                key={k.membershipId}
                href={`/mandal/karyakars/${k.userId}`}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <InitialsAvatar
                    name={k.fullName}
                    tone={k.status === 'ACTIVE' ? 'default' : 'amber'}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{k.fullName}</p>
                    <p className="truncate text-xs text-slate-500">
                      {k.assignedMemberCount} Haribhakto{k.phone ? ` · ${k.phone}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-right">
                  <div>
                    <p className="text-sm font-bold text-emerald-700">{k.teamAttendancePercentage}%</p>
                    <p className="text-[11px] text-slate-500">{k.status}</p>
                  </div>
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
              <th className="px-4 py-3">Sampark Karyakar</th>
              <th className="px-4 py-3">Haribhakto</th>
              <th className="px-4 py-3">Team Attendance %</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading Karyakars...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No Sampark Karyakars in this Mandal yet.
                </td>
              </tr>
            ) : (
              items.map((k) => (
                <tr key={k.membershipId}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/mandal/karyakars/${k.userId}`}
                      className="font-semibold text-slate-900 hover:underline"
                    >
                      {k.fullName}
                    </Link>
                    {k.phone && (
                      <p className="text-xs text-slate-500">{k.phone}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">
                    {k.assignedMemberCount}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                    {k.teamAttendancePercentage}%
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={k.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <Link
                        href={`/mandal/karyakars/${k.userId}`}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        Profile
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleToggle(k)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {k.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Register Sampark Karyakar"
        subtitle="Existing accounts are reused by email; new accounts receive an invite."
        icon={<UserPlus className="h-4 w-4" />}
        disabled={savingKaryakar}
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
              placeholder="e.g. Bhaveshbhai Patel"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="mt-1.5 h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                placeholder="name@example.org"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
              />
            </div>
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
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Initial Password (min 8 chars, optional)
            </label>
            <input
              type="password"
              minLength={8}
              placeholder="Set for immediate login without email invite"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="mt-1.5 h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 border-t border-stone-100 pt-3.5 dark:border-slate-800">
            <button
              type="button"
              disabled={savingKaryakar}
              onClick={() => setShowAdd(false)}
              className="min-h-[38px] rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-stone-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingKaryakar}
              className="min-h-[38px] rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {savingKaryakar ? 'Saving...' : 'Save Karyakar'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </MandalLayout>
  );
}

export default function MandalKaryakarsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading...</div>}>
      <KaryakarsContent />
    </Suspense>
  );
}
