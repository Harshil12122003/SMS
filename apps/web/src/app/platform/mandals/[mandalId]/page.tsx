'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { PlatformMandal } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function MandalDetailPage() {
  const params = useParams<{ mandalId: string }>();
  const mandalId = params.mandalId;
  const { session } = useAuth();

  const [mandal, setMandal] = useState<PlatformMandal | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    address: '',
    city: '',
    state: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
  });

  const load = useCallback(async () => {
    if (!session?.access_token || !mandalId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ mandal: PlatformMandal }>(
        `/api/v1/platform/mandals/${mandalId}`,
        { accessToken: session.access_token }
      );
      setMandal(res.mandal);
      setEditForm({
        name: res.mandal.name,
        address: res.mandal.address ?? '',
        city: res.mandal.city,
        state: res.mandal.state,
        contactName: res.mandal.contactName ?? '',
        contactPhone: res.mandal.contactPhone ?? '',
        contactEmail: res.mandal.contactEmail ?? '',
      });
    } finally {
      setLoading(false);
    }
  }, [mandalId, session?.access_token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await apiFetch<{ mandal: PlatformMandal }>(
        `/api/v1/platform/mandals/${mandalId}`,
        {
          method: 'PATCH',
          accessToken: session.access_token,
          body: JSON.stringify({
            name: editForm.name,
            address: editForm.address || null,
            city: editForm.city,
            state: editForm.state,
            contactName: editForm.contactName || null,
            contactPhone: editForm.contactPhone || null,
            contactEmail: editForm.contactEmail || null,
          }),
        }
      );
      setMandal(res.mandal);
      setMessage('Mandal details updated.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PlatformLayout
      title={mandal?.name ?? 'Mandal Profile'}
      breadcrumb="Mandals / Profile"
      actions={
        <Link
          href="/platform/mandals"
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Back to Mandals
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading Mandal profile...
        </div>
      ) : !mandal ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Mandal not found.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Mandal Information</h2>
              <StatusBadge status={mandal.status} />
            </div>

            {message && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                {message}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Name</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Unique Code</label>
                <input
                  type="text"
                  disabled
                  value={mandal.slug}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">City</label>
                <input
                  type="text"
                  required
                  value={editForm.city}
                  onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">State</label>
                <input
                  type="text"
                  required
                  value={editForm.state}
                  onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Address</label>
                <input
                  type="text"
                  value={editForm.address}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>

          <div className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Assigned Nirikshak</h2>
              {mandal.nirikshak ? (
                <div className="mt-3 text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">{mandal.nirikshak.fullName}</p>
                  <p>{mandal.nirikshak.email}</p>
                  <div className="mt-2">
                    <StatusBadge status={mandal.nirikshak.membershipStatus} />
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">No Nirikshak assigned.</p>
              )}
              <Link
                href="/platform/nirikshaks"
                className="mt-3 inline-block text-xs font-medium text-amber-700 hover:underline"
              >
                Manage Nirikshak →
              </Link>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
              <h2 className="text-sm font-semibold text-slate-900">Operational Metadata</h2>
              <p className="mt-2">
                Created: {new Date(mandal.createdAt).toLocaleDateString()}
              </p>
              {mandal.settings && (
                <>
                  <p className="mt-1">
                    Sabha: {WEEKDAYS[mandal.settings.sabhaWeekday]} at{' '}
                    {mandal.settings.sabhaStartTime}
                  </p>
                  <p className="mt-1">Timezone: {mandal.settings.timezone}</p>
                  <p className="mt-1">
                    Auto-deactivate threshold: {mandal.settings.autoDeactivateAbsences} absences
                  </p>
                </>
              )}
            </section>
          </div>
        </div>
      )}
    </PlatformLayout>
  );
}
