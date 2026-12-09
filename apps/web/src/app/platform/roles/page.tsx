'use client';

import React from 'react';
import {
  MANDAL_ROLE_PERMISSIONS,
  PLATFORM_ROLE_PERMISSIONS,
  SUPPORT_ACCESS_PERMISSIONS,
} from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { ShieldCheck, Users } from 'lucide-react';

const ROLE_CARDS = [
  {
    key: 'SUPER_ADMIN',
    name: 'Platform Super Admin',
    scope: 'Platform-wide',
    description:
      'Manages Mandals, Nirikshak assignments, global user accounts, audit logs, and time-limited support access.',
    permissions: PLATFORM_ROLE_PERMISSIONS.SUPER_ADMIN,
  },
  {
    key: 'NIRIKSHAK',
    name: 'Mandal Nirikshak',
    scope: 'Assigned Mandal',
    description:
      'Full operational lead for a single Mandal: Haribhakto, Sampark Karyakars, Sabha scheduling, attendance corrections, visitors, and reports.',
    permissions: MANDAL_ROLE_PERMISSIONS.NIRIKSHAK,
  },
  {
    key: 'SAMPARK_KARYAKAR',
    name: 'Sampark Karyakar',
    scope: 'Assigned Team',
    description:
      'Team-scoped seva console for assigned Haribhakto and marking attendance while a Sabha is OPEN.',
    permissions: MANDAL_ROLE_PERMISSIONS.SAMPARK_KARYAKAR,
  },
] as const;

export default function PlatformRolesPage() {
  return (
    <PlatformLayout title="Roles & Permissions">
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-3">
          {ROLE_CARDS.map((role) => (
            <section
              key={role.key}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF8EE] text-[#D97706]">
                    {role.key === 'SUPER_ADMIN' ? (
                      <ShieldCheck className="h-4 w-4 text-[#ED2124]" />
                    ) : (
                      <Users className="h-4 w-4" />
                    )}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {role.scope}
                  </span>
                </div>
                <h2 className="mt-3 text-base font-bold text-slate-900">{role.name}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{role.description}</p>
              </div>

              <div className="mt-4 border-t border-stone-100 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Permissions ({role.permissions.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {role.permissions.map((perm) => (
                    <span
                      key={perm}
                      className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[11px] text-slate-700"
                    >
                      {perm}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            Audited Support Access Scope (Read-Only)
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            When a Super Admin holds an active, time-boxed support grant for a Mandal, only these
            read-only permissions are granted:
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {SUPPORT_ACCESS_PERMISSIONS.map((perm) => (
              <span
                key={perm}
                className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] text-amber-800"
              >
                {perm}
              </span>
            ))}
          </div>
        </section>
      </div>
    </PlatformLayout>
  );
}
