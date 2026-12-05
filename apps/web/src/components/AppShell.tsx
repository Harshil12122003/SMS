'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

export function AppShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { me, selectedMandal, logout } = useAuth();
  const hasMultipleDestinations =
    (me?.mandalMemberships.filter(
      (m) => m.membershipStatus === 'ACTIVE' && m.mandalStatus === 'ACTIVE'
    ).length ?? 0) > 1 || (me?.platformRoles.includes('SUPER_ADMIN') ?? false);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold tracking-tight text-slate-900">
              BAPS Sabha Management
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-sm font-medium text-slate-600">{title}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {selectedMandal && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                {selectedMandal.mandalName} · {selectedMandal.role}
              </span>
            )}
            {me && (
              <span className="text-xs text-slate-600">{me.user.fullName}</span>
            )}
            {hasMultipleDestinations && (
              <Link
                href="/select-mandal"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Switch Context
              </Link>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
