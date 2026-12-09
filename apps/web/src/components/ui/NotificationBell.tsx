'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { KaryakarDashboardData, MandalDashboardData } from '@baps-sabha/shared';
import { AlertTriangle, Bell, Calendar, CheckCheck, Clock, Users } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { useCachedQuery } from '@/lib/queryCache';
import { useAuth } from '@/context/AuthContext';

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  href: string;
  tone: 'info' | 'warning' | 'critical';
  icon: 'sabha' | 'pending' | 'warning' | 'users';
}

const READ_STORAGE_KEY = 'baps_sabha_read_notifications_v1';

export function NotificationBell({ role }: { role: 'NIRIKSHAK' | 'SAMPARK_KARYAKAR' }) {
  const { session, me, selectedMandal } = useAuth();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(READ_STORAGE_KEY);
      if (raw) setReadIds(JSON.parse(raw) as string[]);
    } catch {
      // Ignore invalid storage
    }
  }, []);

  const mandalId = selectedMandal?.mandalId ?? null;
  const userId = me?.user.id ?? null;

  const { data: mandalDash } = useCachedQuery<MandalDashboardData>(
    role === 'NIRIKSHAK' && userId && mandalId ? `${userId}:${mandalId}:mandal:dashboard` : null,
    () =>
      apiFetch<MandalDashboardData>('/api/v1/mandal/dashboard', {
        accessToken: session!.access_token,
        mandalId: mandalId!,
      }),
    { enabled: role === 'NIRIKSHAK' && Boolean(session?.access_token && userId && mandalId), ttlMs: 30_000 }
  );

  const { data: karyakarDash } = useCachedQuery<KaryakarDashboardData>(
    role === 'SAMPARK_KARYAKAR' && userId && mandalId
      ? `${userId}:${mandalId}:karyakar:dashboard`
      : null,
    () =>
      apiFetch<KaryakarDashboardData>('/api/v1/karyakar/dashboard', {
        accessToken: session!.access_token,
        mandalId: mandalId!,
      }),
    {
      enabled: role === 'SAMPARK_KARYAKAR' && Boolean(session?.access_token && userId && mandalId),
      ttlMs: 30_000,
    }
  );

  const notifications = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

    if (role === 'NIRIKSHAK' && mandalDash) {
      const openSabha = mandalDash.recentSabhas.find((s) => s.status === 'OPEN');
      if (openSabha) {
        items.push({
          id: `open-sabha:${openSabha.id}:${openSabha.pendingCount}`,
          title: `${openSabha.title} is OPEN`,
          description: `${openSabha.pendingCount} pending attendance · ${openSabha.sabhaDate}`,
          href: `/mandal/attendance?sabhaId=${openSabha.id}`,
          tone: 'info',
          icon: 'sabha',
        });
      }
      const critical = mandalDash.absenceWarnings.filter((w) => w.consecutiveAbsences >= 3).length;
      if (critical > 0) {
        items.push({
          id: `critical-warnings:${mandalId}:${critical}`,
          title: `${critical} Critical Absence Warning(s)`,
          description: '3 consecutive absences — 1 more triggers auto-deactivation.',
          href: '/mandal/reports',
          tone: 'critical',
          icon: 'warning',
        });
      } else if (mandalDash.stats.membersWithAbsenceWarnings > 0) {
        items.push({
          id: `warnings:${mandalId}:${mandalDash.stats.membersWithAbsenceWarnings}`,
          title: `${mandalDash.stats.membersWithAbsenceWarnings} Absence Warning(s)`,
          description: 'Active Haribhakto with 2+ consecutive absences.',
          href: '/mandal/reports',
          tone: 'warning',
          icon: 'warning',
        });
      }
      if (mandalDash.stats.unassignedMembersCount > 0) {
        items.push({
          id: `unassigned:${mandalId}:${mandalDash.stats.unassignedMembersCount}`,
          title: `${mandalDash.stats.unassignedMembersCount} Unassigned Haribhakto`,
          description: 'Assign a Sampark Karyakar for follow-ups.',
          href: '/mandal/members?unassigned=1',
          tone: 'warning',
          icon: 'users',
        });
      }
    }

    if (role === 'SAMPARK_KARYAKAR' && karyakarDash) {
      if (karyakarDash.upcomingSabha?.status === 'OPEN') {
        items.push({
          id: `k-open:${karyakarDash.upcomingSabha.id}`,
          title: `${karyakarDash.upcomingSabha.title} is OPEN`,
          description: `${karyakarDash.stats.pendingAttendanceCount} pending in your team`,
          href: '/karyakar/attendance',
          tone: 'info',
          icon: 'sabha',
        });
      }
      if (karyakarDash.stats.pendingAttendanceCount > 0) {
        items.push({
          id: `k-pending:${mandalId}:${karyakarDash.stats.pendingAttendanceCount}`,
          title: `${karyakarDash.stats.pendingAttendanceCount} Pending Attendance`,
          description: 'Mark attendance for your assigned Haribhakto.',
          href: '/karyakar/attendance',
          tone: 'warning',
          icon: 'pending',
        });
      }
      if (karyakarDash.stats.membersWithAbsenceWarnings > 0) {
        items.push({
          id: `k-warn:${mandalId}:${karyakarDash.stats.membersWithAbsenceWarnings}`,
          title: `${karyakarDash.stats.membersWithAbsenceWarnings} Team Absence Warning(s)`,
          description: 'Follow up with members at 2+ consecutive absences.',
          href: '/karyakar/members?filter=warnings',
          tone: 'critical',
          icon: 'warning',
        });
      }
    }

    return items;
  }, [karyakarDash, mandalDash, mandalId, role]);

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;

  function markAllRead() {
    const next = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    setReadIds(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next.slice(-50)));
      } catch {
        // Ignore storage errors
      }
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 transition-colors hover:border-[#E69B24] hover:text-[#231F20] dark:border-zinc-700 dark:bg-[#1E222B] dark:text-stone-200"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ED2124] px-1 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="animate-scale-in absolute right-0 z-40 mt-2 w-72 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl sm:w-80">
            <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5">
              <span className="text-xs font-bold text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309] hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                All caught up. No pending alerts.
              </div>
            ) : (
              <div className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
                {notifications.map((n) => {
                  const isUnread = !readIds.includes(n.id);
                  const Icon =
                    n.icon === 'sabha'
                      ? Calendar
                      : n.icon === 'pending'
                        ? Clock
                        : n.icon === 'users'
                          ? Users
                          : AlertTriangle;
                  const toneCls =
                    n.tone === 'critical'
                      ? 'bg-red-50 text-red-700'
                      : n.tone === 'warning'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-emerald-50 text-emerald-700';

                  return (
                    <Link
                      key={n.id}
                      href={n.href}
                      onClick={() => {
                        if (isUnread) {
                          const next = [...readIds, n.id];
                          setReadIds(next);
                          if (typeof window !== 'undefined') {
                            try {
                              window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next.slice(-50)));
                            } catch {
                              // Ignore
                            }
                          }
                        }
                        setOpen(false);
                      }}
                      className="flex items-start gap-2.5 px-4 py-3 transition-colors hover:bg-[#FFFDF9]"
                    >
                      <span
                        className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${toneCls}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-slate-900">{n.title}</p>
                          {isUnread && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#ED2124]" />
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">{n.description}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
