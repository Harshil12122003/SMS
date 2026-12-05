'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AuthGuard } from '@/components/AuthGuard';
import { ThemeToggleButton } from '@/components/ui/ThemeToggleButton';
import { useAuth } from '@/context/AuthContext';
import {
  Building2,
  ChevronRight,
  KeyRound,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/platform', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard, bottom: true },
  { href: '/platform/mandals', label: 'Mandals', shortLabel: 'Mandals', icon: Building2, bottom: true },
  { href: '/platform/nirikshaks', label: 'Nirikshaks', shortLabel: 'Nirikshaks', icon: ShieldCheck, bottom: true },
  { href: '/platform/users', label: 'Platform Users', shortLabel: 'Users', icon: Users, bottom: true },
  { href: '/platform/support-access', label: 'Support Access', shortLabel: 'Support', icon: KeyRound, bottom: false },
  { href: '/platform/settings', label: 'Platform Settings', shortLabel: 'Settings', icon: Settings, bottom: false },
  { href: '/platform/profile', label: 'My Profile', shortLabel: 'Profile', icon: User, bottom: true },
] as const;

export function PlatformLayout({
  title,
  breadcrumb,
  actions,
  children,
}: {
  title: string;
  breadcrumb?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { me } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <AuthGuard requiredPlatformRole="SUPER_ADMIN">
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#FFFDF9] lg:flex-row">
        {/* Mobile sidebar backdrop */}
        {mobileNavOpen && (
          <div
            className="animate-fade-in fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-16 items-center justify-between border-b border-stone-200 px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/baps-logo.jpg"
                alt="BAPS"
                className="h-9 w-9 shrink-0 rounded-lg border border-[#E69B24]/40 bg-white object-contain p-0.5 shadow-2xs"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#ED2124]">
                  BAPS Sabha
                </p>
                <p className="truncate text-sm font-bold text-[#231F20]">Platform Admin</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Platform navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/platform'
                  ? pathname === '/platform'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#231F20] text-white'
                      : 'text-stone-700 hover:bg-[#FFF8EE] hover:text-[#231F20]'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FBBF24]' : 'text-stone-500'}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-200 p-3">
            <Link
              href="/platform/profile"
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-[#FFFDF9] px-3 py-2.5 transition-colors hover:border-[#E69B24] hover:bg-[#FFF8EE]"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#231F20]">
                  {me?.user.fullName}
                </p>
                <p className="truncate text-[11px] text-stone-500">{me?.user.email}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />
            </Link>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="shrink-0 border-b border-stone-200 bg-white/95 backdrop-blur">
            <div className="flex h-14 items-center justify-between gap-2 px-3.5 sm:h-16 sm:px-6">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-[#231F20] hover:bg-[#FFF8EE] lg:hidden"
                  aria-label="Open navigation"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[11px] text-stone-500">
                    Platform Console {breadcrumb ? ` / ${breadcrumb}` : ''}
                  </p>
                  <h1 className="truncate text-base font-bold text-[#231F20] sm:text-lg">{title}</h1>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {actions && <div className="hidden sm:flex sm:items-center sm:gap-2">{actions}</div>}
                <ThemeToggleButton />
              </div>
            </div>
            {actions && (
              <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 px-3.5 py-2 sm:hidden">
                {actions}
              </div>
            )}
          </header>

          <main
            key={pathname}
            className="animate-fade-in-up min-h-0 w-full min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
          >
            {children}
          </main>
        </div>

        {/* Static Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile quick navigation"
          className="grid shrink-0 grid-cols-5 border-t border-stone-200 bg-white/95 backdrop-blur lg:hidden"
        >
          {NAV_ITEMS.filter((i) => i.bottom).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/platform' ? pathname === '/platform' : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-medium transition-all duration-150 active:scale-95 ${
                  active ? 'text-[#231F20]' : 'text-stone-500 hover:text-[#231F20]'
                }`}
              >
                {active && (
                  <span className="animate-scale-in absolute top-0 h-0.5 w-7 rounded-full bg-[#ED2124]" />
                )}
                <Icon
                  className={`h-5 w-5 transition-transform duration-150 ${
                    active ? 'scale-110 text-[#D97706]' : 'text-stone-400'
                  }`}
                />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </AuthGuard>
  );
}
