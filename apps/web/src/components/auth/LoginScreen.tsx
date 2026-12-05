'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CalendarCheck,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { ThemeToggleButton } from '@/components/ui/ThemeToggleButton';
import { useAuth } from '@/context/AuthContext';

function MandalaBackdropPattern() {
  return (
    <svg
      viewBox="0 0 400 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 text-[#E69B24]/15"
      aria-hidden="true"
    >
      <circle cx="200" cy="200" r="180" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 6" />
      <circle cx="200" cy="200" r="140" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="200" cy="200" r="100" stroke="currentColor" strokeWidth="1.2" strokeDasharray="4 4" />
      <circle cx="200" cy="200" r="60" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M200 20L218 110L308 92L240 160L320 200L240 240L308 308L218 290L200 380L182 290L92 308L160 240L80 200L160 160L92 92L182 110L200 20Z"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}

function BrandedLoadingScreen({ message }: { message: string }) {
  return (
    <div className="animate-fade-in flex min-h-screen flex-col items-center justify-center bg-[#FAF7F2] px-4">
      <div className="flex flex-col items-center text-center">
        <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-stone-200 bg-white p-2.5 shadow-md">
          <img
            src="/baps-logo.jpg"
            alt="BAPS Swaminarayan"
            className="h-full w-full object-contain"
          />
          <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#ED2124] text-white shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
        </div>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-[#ED2124]">
          Jay Swaminarayan
        </p>
        <h1 className="mt-1 text-lg font-bold text-[#231F20]">{message}</h1>
        <div className="mt-4 h-1.5 w-48 overflow-hidden rounded-full bg-stone-200">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#E69B24]" />
        </div>
      </div>
    </div>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason');
  const { session, me, loading: authLoading, refreshMe } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    reason === 'expired' ? 'Your session has expired. Please sign in again.' : null
  );

  useEffect(() => {
    if (!authLoading && session && me) {
      router.replace(me.recommendedRoute);
    }
  }, [authLoading, me, router, session]);

  if (authLoading) {
    return <BrandedLoadingScreen message="Checking your session..." />;
  }

  if (session && me) {
    return <BrandedLoadingScreen message="Opening your Sabha console..." />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage(
        'Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.session) {
        setErrorMessage(error?.message ?? 'Invalid email or password');
        return;
      }

      const profile = await refreshMe(data.session);
      if (profile) {
        router.replace(profile.recommendedRoute);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#FAF7F2]">
      <div className="fixed top-4 right-4 z-30">
        <ThemeToggleButton />
      </div>
      {/* Mobile Top BAPS Header Banner */}
      <div className="relative overflow-hidden bg-[#231F20] px-5 pt-8 pb-14 text-white lg:hidden">
        <MandalaBackdropPattern />
        <div className="animate-fade-in-up relative mx-auto flex max-w-md flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#E69B24] bg-white p-1.5 shadow-md">
            <img
              src="/baps-logo.jpg"
              alt="BAPS Swaminarayan"
              className="h-full w-full object-contain"
            />
          </div>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-0.5 text-[11px] font-semibold tracking-wider text-[#FBBF24] uppercase">
            <Sparkles className="h-3 w-3" />
            Jay Swaminarayan
          </span>
          <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
            BAPS Sabha Management
          </h2>
          <p className="mt-1 text-xs text-stone-300">
            Weekly Satsang Sabha &amp; Sampark Karyakar Seva Console
          </p>
        </div>
      </div>

      {/* Main Centered Container */}
      <main className="relative mx-auto flex min-h-[calc(100vh-13rem)] max-w-5xl items-start justify-center px-4 pb-10 sm:px-6 lg:min-h-screen lg:items-center lg:py-10">
        <div className="animate-scale-in -mt-7 grid w-full overflow-hidden rounded-3xl border border-white/70 bg-white/85 shadow-xl backdrop-blur-xl lg:mt-0 lg:grid-cols-12">
          {/* Desktop Left BAPS Heritage & Seva Panel */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#231F20] p-10 text-white lg:col-span-6 lg:flex">
            <MandalaBackdropPattern />

            <div className="relative">
              <div className="flex items-center gap-3.5">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[#E69B24] bg-white p-1.5 shadow-md">
                  <img
                    src="/baps-logo.jpg"
                    alt="BAPS Swaminarayan"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#FBBF24]">
                    <Sparkles className="h-3 w-3" />
                    Jay Swaminarayan
                  </span>
                  <p className="text-sm font-semibold text-white">
                    Multi-Mandal Satsang Portal
                  </p>
                </div>
              </div>

              <h2 className="mt-8 text-3xl leading-tight font-bold tracking-tight text-white">
                BAPS Sabha Management System
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-stone-300">
                Organized seva for weekly Sabha scheduling, Haribhakto attendance,
                Sampark Karyakar follow-ups, and Mandal-level insights.
              </p>

              <div className="mt-8 space-y-3.5">
                <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-3.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E69B24]/20 text-[#FBBF24]">
                    <CalendarCheck className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">Weekly Sabha Attendance</p>
                    <p className="mt-0.5 text-xs text-stone-300">
                      Fast mobile-first attendance marking and visitor count tracking.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-3.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ED2124]/20 text-rose-300">
                    <Users className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">Sampark Karyakar Seva</p>
                    <p className="mt-0.5 text-xs text-stone-300">
                      Dedicated portals for Nirikshaks, Karyakars, and Platform Admins.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-3.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E69B24]/20 text-[#FBBF24]">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">Mandal-Scoped Security</p>
                    <p className="mt-0.5 text-xs text-stone-300">
                      Strict Mandal isolation with PostgreSQL Row Level Security.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative mt-8 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-stone-400">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#E69B24]" />
                Asia/Kolkata (IST)
              </span>
              <span>Authorized Seva Access</span>
            </div>
          </aside>

          {/* Right Sign-in Form Panel */}
          <section className="relative flex flex-col justify-center bg-white/80 p-6 backdrop-blur-md sm:p-10 lg:col-span-6">
            {/* Simple solid BAPS saffron top accent bar */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-[#E69B24]"
            />

            <div className="mx-auto w-full max-w-sm">
              <div className="mb-6">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8EE] px-2.5 py-1 text-[11px] font-semibold text-[#B45309] ring-1 ring-[#E69B24]/40">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#ED2124]" />
                  Mandal &amp; Platform Portal
                </span>
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#231F20]">
                  Sign in
                </h1>
                <p className="mt-1 text-sm text-stone-600">
                  Enter your credentials to access your Sabha console.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="animate-fade-in mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-[#231F20]">
                    Email address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block min-h-[46px] w-full rounded-xl border border-stone-300 bg-[#FFFDF9] py-2.5 pr-3.5 pl-10 text-sm text-[#231F20] transition-all focus:border-[#E69B24] focus:bg-white focus:ring-2 focus:ring-[#E69B24]/25 focus:outline-none"
                      placeholder="name@example.org"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="password" className="block text-sm font-medium text-[#231F20]">
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-[#ED2124] hover:text-[#B91C1C] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block min-h-[46px] w-full rounded-xl border border-stone-300 bg-[#FFFDF9] py-2.5 pr-11 pl-10 text-sm text-[#231F20] transition-all focus:border-[#E69B24] focus:bg-white focus:ring-2 focus:ring-[#E69B24]/25 focus:outline-none"
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-stone-400 hover:bg-[#FFF8EE] hover:text-[#B45309]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#231F20] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#383334] active:scale-[0.98] disabled:opacity-60 dark:bg-[#E69B24] dark:text-[#14110F] dark:hover:bg-[#F5AD38]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-[#E69B24] dark:text-[#14110F]" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4 text-[#E69B24] dark:text-[#14110F]" />
                      <span>Sign in</span>
                    </>
                  )}
                </button>
              </form>

              <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-stone-500">
                <Clock className="h-3.5 w-3.5 text-[#E69B24]" />
                <span>Standardized on Asia/Kolkata · BAPS Sabha Seva</span>
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export function LoginScreen() {
  return (
    <Suspense fallback={<BrandedLoadingScreen message="Loading Sabha Console..." />}>
      <LoginFormContent />
    </Suspense>
  );
}
