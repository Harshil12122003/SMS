'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ApiRequestError } from '@/lib/apiClient';

export default function SelectMandalPage() {
  const router = useRouter();
  const { loading, session, me, selectMandal, logout } = useAuth();
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!session || !me)) {
      router.replace('/login');
    }
  }, [loading, me, router, session]);

  if (loading || !me) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-600">Loading your Mandals...</p>
      </div>
    );
  }

  const isSuperAdmin = me.platformRoles.includes('SUPER_ADMIN');

  async function handleSelectMandal(mandalId: string) {
    setErrorMessage(null);
    setSelectingId(mandalId);
    try {
      const result = await selectMandal(mandalId);
      router.replace(result.redirectTo);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to select Mandal');
      }
    } finally {
      setSelectingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Multi-Mandal Context
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Select Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as {me.user.fullName} ({me.user.email})
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>

        {errorMessage && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errorMessage}
          </div>
        )}

        <div className="mt-6 space-y-3">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => router.push('/platform')}
              className="flex w-full items-center justify-between rounded-xl border border-amber-200 bg-amber-50 p-4 text-left hover:bg-amber-100/70"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Platform Super Admin Console
                </p>
                <p className="text-xs text-slate-600">
                  Manage Mandals, Nirikshak assignments, and platform audit logs
                </p>
              </div>
              <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                SUPER_ADMIN
              </span>
            </button>
          )}

          {me.mandalMemberships.map((m) => {
            const isAvailable =
              m.membershipStatus === 'ACTIVE' && m.mandalStatus === 'ACTIVE';

            return (
              <button
                key={m.membershipId}
                type="button"
                disabled={!isAvailable || selectingId === m.mandalId}
                onClick={() => void handleSelectMandal(m.mandalId)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-70"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {m.mandalName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {m.city}, {m.state} · Mandal Status: {m.mandalStatus}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                    {m.role}
                  </span>
                  {selectingId === m.mandalId && (
                    <span className="text-xs text-slate-500">Opening...</span>
                  )}
                </div>
              </button>
            );
          })}

          {me.mandalMemberships.length === 0 && !isSuperAdmin && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No active Mandal memberships found for your account.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
