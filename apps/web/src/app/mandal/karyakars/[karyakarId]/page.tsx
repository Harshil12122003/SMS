'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { KaryakarProfileData } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

export default function KaryakarProfilePage() {
  const { karyakarId } = useParams<{ karyakarId: string }>();
  const { session, selectedMandal } = useAuth();
  const [profile, setProfile] = useState<KaryakarProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editForm, setEditForm] = useState({ fullName: '', phone: '' });
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    if (!session?.access_token || !selectedMandal?.mandalId || !karyakarId) return;
    setLoading(true);
    try {
      const res = await apiFetch<KaryakarProfileData>(
        `/api/v1/mandal/karyakars/${karyakarId}`,
        { accessToken: session.access_token, mandalId: selectedMandal.mandalId }
      );
      setProfile(res);
      setEditForm({ fullName: res.karyakar.fullName, phone: res.karyakar.phone ?? '' });
    } finally {
      setLoading(false);
    }
  }, [karyakarId, selectedMandal?.mandalId, session?.access_token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setSaved(false);
    await apiFetch(`/api/v1/mandal/karyakars/${karyakarId}`, {
      method: 'PATCH',
      accessToken: session.access_token,
      mandalId: selectedMandal.mandalId,
      body: JSON.stringify({ fullName: editForm.fullName, phone: editForm.phone || null }),
    });
    setSaved(true);
    await load();
  }

  return (
    <MandalLayout
      title={profile?.karyakar.fullName ?? 'Karyakar Profile'}
      breadcrumb="Karyakars / Profile"
      actions={
        <Link
          href="/mandal/karyakars"
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          Back
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading Karyakar profile...
        </div>
      ) : !profile ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Karyakar not found.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleSave}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Karyakar Details</h2>
                <StatusBadge status={profile.karyakar.status} />
              </div>
              {saved && (
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  Karyakar updated.
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Changes
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Team Attendance</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {profile.karyakar.teamAttendancePercentage}%
              </p>
              <p className="text-xs text-slate-500">
                {profile.karyakar.assignedMemberCount} assigned Haribhakto
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Assigned Haribhakto</h3>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {profile.members.length === 0 ? (
                  <p className="text-slate-500">No members assigned.</p>
                ) : (
                  profile.members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between py-2">
                      <Link
                        href={`/mandal/members/${m.id}`}
                        className="font-medium text-slate-900 hover:underline"
                      >
                        {m.fullName}
                      </Link>
                      <StatusBadge status={m.status} />
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Team Sabha History</h3>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {profile.teamHistory.length === 0 ? (
                  <p className="text-slate-500">No completed Sabhas yet.</p>
                ) : (
                  profile.teamHistory.map((h) => (
                    <div key={h.sabhaEventId} className="flex justify-between py-2">
                      <span>
                        {h.sabhaDate} · {h.title}
                      </span>
                      <span className="font-semibold">
                        {h.presentCount}/{h.eligibleCount} ({h.percentage}%)
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </MandalLayout>
  );
}
