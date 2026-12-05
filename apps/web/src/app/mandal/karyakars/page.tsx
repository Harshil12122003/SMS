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
import { UserCheck, UserPlus } from 'lucide-react';

function KaryakarsContent() {
  const { session, me, selectedMandal } = useAuth();
  const searchParams = useSearchParams();
  const [showAdd, setShowAdd] = useState(searchParams.get('add') === '1');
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

  const items = data?.items ?? [];

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setFormError(null);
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
      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading Karyakars...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No Sampark Karyakars in this Mandal yet.
          </div>
        ) : (
          items.map((k) => (
            <div key={k.membershipId} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/mandal/karyakars/${k.userId}`}
                    className="flex items-center gap-1.5 truncate font-semibold text-slate-900 hover:underline"
                  >
                    <UserCheck className="h-4 w-4 shrink-0 text-amber-700" />
                    <span className="truncate">{k.fullName}</span>
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {k.email} {k.phone ? `· ${k.phone}` : ''}
                  </p>
                </div>
                <StatusBadge status={k.status} />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Members: <span className="font-semibold text-slate-900">{k.assignedMemberCount}</span>
                </span>
                <span>
                  Team Attendance:{' '}
                  <span className="font-semibold text-slate-900">{k.teamAttendancePercentage}%</span>
                </span>
              </div>
              <div className="mt-3 flex gap-2 border-t border-slate-100 pt-2.5">
                <Link
                  href={`/mandal/karyakars/${k.userId}`}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Profile
                </Link>
                <button
                  type="button"
                  onClick={() => void handleToggle(k)}
                  className="min-h-[36px] flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {k.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Karyakar</th>
              <th className="px-4 py-3">Assigned Members</th>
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
                    <p className="text-xs text-slate-500">
                      {k.email} {k.phone ? `· ${k.phone}` : ''}
                    </p>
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

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAdd}
            className="animate-scale-in max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">Add Sampark Karyakar</h2>
            <p className="text-xs text-slate-600">
              Existing global accounts are reused by email; new accounts receive an
              email invitation.
            </p>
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
            <div>
              <label className="block text-xs font-medium text-slate-700">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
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
              <label className="block text-xs font-medium text-slate-700">
                Initial Password (min 8 chars, optional)
              </label>
              <input
                type="password"
                minLength={8}
                placeholder="Set for immediate login without email invite"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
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
                Save Karyakar
              </button>
            </div>
          </form>
        </div>
      )}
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
