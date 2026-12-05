'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

export default function AccessDeniedPage() {
  const { me, logout } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <span className="inline-flex rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          403 · Access Denied
        </span>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          Unauthorized Access
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account does not have permission to view this resource or your
          Mandal membership is currently inactive or suspended.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {me && (
            <Link
              href="/select-mandal"
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Switch Context
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
