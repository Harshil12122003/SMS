'use client';

import React from 'react';
import { BapsLogo } from '@/components/ui/BapsLogo';

export function SignatureSplashScreen({
  subtitle = 'Preparing your Sabha console...',
}: {
  subtitle?: string;
}) {
  return (
    <div className="animate-fade-in relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-white px-6 text-[#231F20]">
      {/* Subtle Saffron Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-80 w-80 rounded-full bg-[#E69B24]/10 blur-3xl"
      />

      {/* Subtle Heritage Mandala Rings */}
      <svg
        viewBox="0 0 400 400"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute h-[440px] w-[440px] text-[#E69B24]/15"
        aria-hidden="true"
      >
        <circle cx="200" cy="200" r="185" stroke="currentColor" strokeWidth="1" strokeDasharray="6 6" />
        <circle cx="200" cy="200" r="140" stroke="currentColor" strokeWidth="1" />
        <circle cx="200" cy="200" r="95" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" />
      </svg>

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[#E69B24]/60 bg-white p-2.5 shadow-[0_12px_36px_rgba(230,155,36,0.16)]">
          <BapsLogo className="h-full w-full object-contain" />
        </div>

        <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.26em] text-[#D97706]">
          Jay Swaminarayan
        </p>
        <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#231F20]">
          BAPS Sabha Management
        </h1>
        <p className="mt-1 text-xs text-stone-500">{subtitle}</p>

        {/* Smooth Gold Shimmer Track */}
        <div className="mt-6 h-1 w-44 overflow-hidden rounded-full bg-stone-200">
          <div className="animate-splash-shimmer h-full w-1/2 rounded-full bg-gradient-to-r from-[#E69B24] via-[#FBBF24] to-[#E69B24]" />
        </div>
      </div>
    </div>
  );
}
