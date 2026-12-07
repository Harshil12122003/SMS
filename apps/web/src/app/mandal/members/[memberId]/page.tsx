'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { MandalKaryakarItem, MemberProfileData } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

export default function MemberProfilePage() {
  const { memberId } = useParams<{ memberId: string }>();
  const { session, selectedMandal } = useAuth();
  const [profile, setProfile] = useState<MemberProfileData | null>(null);
  const [karyakars, setKaryakars] = useState<MandalKaryakarItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editForm, setEditForm] = useState({ fullName: '', phone: '', address: '' });
  const [transferKaryakarId, setTransferKaryakarId] = useState('');
  const [reactivateReason, setReactivateReason] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session?.access_token || !selectedMandal?.mandalId || !memberId) return;
    setLoading(true);
    try {
      const [prof, kar] = await Promise.all([
        apiFetch<MemberProfileData>(`/api/v1/mandal/members/${memberId}`, {
          accessToken: session.access_token,
          mandalId: selectedMandal.mandalId,
        }),
        apiFetch<{ items: MandalKaryakarItem[] }>('/api/v1/mandal/karyakars', {
          accessToken: session.access_token,
          mandalId: selectedMandal.mandalId,
        }),
      ]);
      setProfile(prof);
      setKaryakars(kar.items);
      setEditForm({
        fullName: prof.member.fullName,
        phone: prof.member.phone ?? '',
        address: prof.member.address ?? '',
      });
      setTransferKaryakarId(prof.member.assignedKaryakarId ?? '');
    } finally {
      setLoading(false);
    }
  }, [memberId, selectedMandal?.mandalId, session?.access_token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    await apiFetch(`/api/v1/mandal/members/${memberId}`, {
      method: 'PATCH',
      accessToken: session.access_token,
      mandalId: selectedMandal.mandalId,
      body: JSON.stringify({
        fullName: editForm.fullName,
        phone: editForm.phone || null,
        address: editForm.address || null,
      }),
    });
    setMessage('Member details saved.');
    await load();
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    await apiFetch(`/api/v1/mandal/members/${memberId}/transfer`, {
      method: 'POST',
      accessToken: session.access_token,
      mandalId: selectedMandal.mandalId,
      body: JSON.stringify({
        newKaryakarId: transferKaryakarId || null,
        reason: 'Nirikshak member transfer',
      }),
    });
    setMessage('Member assignment updated.');
    await load();
  }

  async function handleReactivate(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    await apiFetch(`/api/v1/mandal/members/${memberId}/reactivate`, {
      method: 'POST',
      accessToken: session.access_token,
      mandalId: selectedMandal.mandalId,
      body: JSON.stringify({ reason: reactivateReason }),
    });
    setReactivateReason('');
    setMessage('Member reactivated.');
    await load();
  }

  return (
    <MandalLayout
      title={profile?.member.fullName ?? 'Haribhakto Profile'}
      breadcrumb="Haribhakto / Profile"
      actions={
        <Link
          href="/mandal/members"
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          Back to List
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading Haribhakt profile...
        </div>
      ) : !profile ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Haribhakt not found.
        </div>
      ) : (
        <div className="space-y-6">
          {message && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
              {message}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleUpdate}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Haribhakt Details</h2>
                  <p className="font-mono text-xs text-slate-500">
                    Permanent ID: {profile.member.id}
                  </p>
                </div>
                <StatusBadge status={profile.member.status} />
              </div>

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
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Details
              </button>
            </form>

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-medium text-slate-500">Attendance Rate</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {profile.attendancePercentage}%
                </p>
                <p className="text-xs text-slate-500">
                  {profile.presentCount} / {profile.eligibleCompletedCount} eligible completed
                  Sabhas · Streak: {profile.member.consecutiveAbsences} absences
                </p>
              </div>

              <form
                onSubmit={handleTransfer}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
              >
                <h3 className="text-sm font-semibold text-slate-900">Transfer Karyakar</h3>
                <select
                  value={transferKaryakarId}
                  onChange={(e) => setTransferKaryakarId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                <button
                  type="submit"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Update Assignment
                </button>
              </form>

              {profile.member.status === 'DEACTIVATED' && (
                <form
                  onSubmit={handleReactivate}
                  className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-5"
                >
                  <h3 className="text-sm font-semibold text-amber-900">Reactivate Member</h3>
                  <input
                    type="text"
                    required
                    minLength={5}
                    placeholder="Reason for reactivation..."
                    value={reactivateReason}
                    onChange={(e) => setReactivateReason(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Reactivate Haribhakto
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Attendance History</h3>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {profile.attendanceHistory.length === 0 ? (
                  <p className="text-slate-500">No records.</p>
                ) : (
                  profile.attendanceHistory.map((a) => (
                    <div key={a.attendanceId} className="flex justify-between py-2">
                      <span>
                        {a.sabhaDate} · {a.sabhaTitle}
                      </span>
                      <span className="font-semibold">{a.status}</span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Assignment History</h3>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {profile.assignmentHistory.length === 0 ? (
                  <p className="text-slate-500">No transfers recorded.</p>
                ) : (
                  profile.assignmentHistory.map((h) => (
                    <div key={h.id} className="py-2">
                      <p className="font-medium">
                        {h.previousKaryakarName ?? 'Unassigned'} →{' '}
                        {h.newKaryakarName ?? 'Unassigned'}
                      </p>
                      <p className="text-slate-500">
                        {new Date(h.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Status History</h3>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {profile.statusHistory.length === 0 ? (
                  <p className="text-slate-500">No status changes recorded.</p>
                ) : (
                  profile.statusHistory.map((s) => (
                    <div key={s.id} className="py-2">
                      <p className="font-medium">
                        {s.previousStatus} → {s.newStatus} ({s.triggeredByType})
                      </p>
                      <p className="text-slate-600">{s.reason}</p>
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
