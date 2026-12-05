'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Building2,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { useAuth } from '@/context/AuthContext';

export function ProfileView() {
  const { me, selectedMandal, logout } = useAuth();

  const activeMemberships =
    me?.mandalMemberships.filter(
      (m) => m.membershipStatus === 'ACTIVE' && m.mandalStatus === 'ACTIVE'
    ) ?? [];

  const hasMultiple =
    activeMemberships.length > 1 || (me?.platformRoles.includes('SUPER_ADMIN') ?? false);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Identity Summary Card */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#E69B24]/40 bg-[#FFF8EE] text-[#231F20]">
            <User className="h-7 w-7 text-[#D97706]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-bold text-[#231F20]">
                {me?.user.fullName ?? 'User'}
              </h2>
              <StatusBadge status={me?.user.isActive ? 'ACTIVE' : 'INACTIVE'} />
            </div>
            <p className="truncate text-xs text-stone-500">
              {me?.platformRoles.includes('SUPER_ADMIN')
                ? 'Platform Super Admin'
                : selectedMandal?.role ?? 'Mandal Member'}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3 border-t border-stone-100 pt-4 text-sm">
          <div className="flex items-center gap-3">
            <Mail className="h-4 w-4 shrink-0 text-stone-400" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-stone-400">
                Email
              </p>
              <p className="truncate font-medium text-[#231F20]">{me?.user.email ?? '—'}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Phone className="h-4 w-4 shrink-0 text-stone-400" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-stone-400">
                Phone
              </p>
              <p className="truncate font-medium text-[#231F20]">
                {me?.user.phone ?? 'Not provided'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Active Mandal & Roles Card */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-7">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[#231F20]">
          <ShieldCheck className="h-4 w-4 text-[#ED2124]" />
          Roles &amp; Mandal Access
        </h3>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-stone-200/80 bg-[#FFFDF9] p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
              Platform Roles
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(me?.platformRoles.length ?? 0) > 0 ? (
                me!.platformRoles.map((role) => <StatusBadge key={role} status={role} />)
              ) : (
                <span className="text-xs text-stone-500">Standard User</span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200/80 bg-[#FFFDF9] p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
              Active Mandal Context
            </p>
            {selectedMandal ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#231F20]">
                  {selectedMandal.mandalName}
                </span>
                <StatusBadge status={selectedMandal.role} />
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-stone-500">Platform Console</p>
            )}
          </div>
        </div>

        {activeMemberships.length > 0 && (
          <div className="mt-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
              Assigned Mandals ({activeMemberships.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {activeMemberships.map((m) => (
                <span
                  key={m.membershipId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-[#231F20]"
                >
                  <Building2 className="h-3.5 w-3.5 text-[#D97706]" />
                  {m.mandalName} ({m.role})
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Direct Account Actions Card */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-12">
        <h3 className="text-sm font-semibold text-[#231F20]">Account Actions</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {hasMultiple && (
            <Link
              href="/select-mandal"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-stone-200 bg-[#FFFDF9] px-4 py-2.5 text-sm font-semibold text-[#231F20] transition-all hover:border-[#E69B24] hover:bg-[#FFF8EE] active:scale-[0.98]"
            >
              <ArrowLeftRight className="h-4 w-4 text-[#D97706]" />
              Switch Mandal / Console
            </Link>
          )}

          <Link
            href="/forgot-password"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-stone-200 bg-[#FFFDF9] px-4 py-2.5 text-sm font-semibold text-[#231F20] transition-all hover:border-[#E69B24] hover:bg-[#FFF8EE] active:scale-[0.98]"
          >
            <KeyRound className="h-4 w-4 text-stone-600" />
            Reset Password
          </Link>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#231F20] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#383334] active:scale-[0.98]"
          >
            <LogOut className="h-4 w-4 text-[#E69B24]" />
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
