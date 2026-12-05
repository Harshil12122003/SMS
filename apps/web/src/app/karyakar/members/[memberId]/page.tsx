'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { KaryakarMemberProfileData } from '@baps-sabha/shared';
import { KaryakarLayout } from '@/components/karyakar/KaryakarLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

export default function KaryakarMemberDetailPage() {
  const { memberId } = useParams<{ memberId: string }>();
  const { session, selectedMandal } = useAuth();
  const [profile, setProfile] = useState<KaryakarMemberProfileData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.access_token || !selectedMandal?.mandalId || !memberId) return;
    setLoading(true);
    setError(null);
    apiFetch<KaryakarMemberProfileData>(`/api/v1/karyakar/members/${memberId}`, {
      accessToken: session.access_token,
      mandalId: selectedMandal.mandalId,
    })
      .then(setProfile)
      .catch((err) => setError(err instanceof ApiRequestError ? err.message : 'Access denied'))
      .finally(() => setLoading(false));
  }, [memberId, selectedMandal?.mandalId, session?.access_token]);

  return (
    <KaryakarLayout
      title={profile?.member.fullName ?? 'Haribhakto Profile'}
      breadcrumb="My Haribhakto / Profile"
      actions={
        <Link
          href="/karyakar/members"
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          Back
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading profile...
        </div>
      ) : error || !profile ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error ?? 'Member not found in your assigned team.'}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  {profile.member.fullName}
                </h2>
                <StatusBadge status={profile.member.status} />
              </div>
              <p className="mt-1 font-mono text-xs text-slate-500">ID: {profile.member.id}</p>
              <p className="mt-2 text-xs text-slate-600">
                Phone: {profile.member.phone ?? '—'} · Joined: {profile.member.joiningDate}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Attendance Rate</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {profile.attendancePercentage}%
              </p>
              <p className="text-xs text-slate-500">
                {profile.presentCount}/{profile.eligibleCompletedCount} Sabhas · Absences:{' '}
                {profile.member.consecutiveAbsences}
              </p>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Attendance History</h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {profile.attendanceHistory.length === 0 ? (
                <p className="text-slate-500">No attendance records in your assignment window.</p>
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
        </div>
      )}
    </KaryakarLayout>
  );
}
