'use client';

import React, { useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function InitialsAvatar({
  name,
  tone = 'default',
}: {
  name: string;
  tone?: 'default' | 'amber' | 'emerald' | 'red';
}) {
  const toneCls =
    tone === 'emerald'
      ? 'bg-emerald-600 text-white'
      : tone === 'amber'
        ? 'bg-[#E69B24] text-[#14110F]'
        : tone === 'red'
          ? 'bg-[#ED2124] text-white'
          : 'bg-[#231F20] text-white dark:bg-[#1E293B] dark:text-stone-100';

  return (
    <span
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold tracking-wide shadow-2xs ${toneCls}`}
    >
      {getInitials(name)}
    </span>
  );
}

export function MobileSearchFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  activeFilterCount = 0,
  onClearFilters,
  filters,
  trailingAction,
  sticky = true,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  activeFilterCount?: number;
  onClearFilters?: () => void;
  filters?: React.ReactNode;
  trailingAction?: React.ReactNode;
  sticky?: boolean;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <div
      className={`${
        sticky ? 'sticky -top-4 z-10 sm:-top-6' : ''
      } -mx-4 mb-4 border-b border-stone-200 bg-[#FFFDF9] px-4 py-2.5 sm:mx-0 sm:rounded-2xl sm:border sm:bg-white sm:p-3.5`}
    >
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-10 w-full min-w-0 rounded-xl border border-stone-200 bg-white pr-8 pl-9 text-sm text-[#231F20] focus:border-[#E69B24] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {filters && (
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            aria-label="Toggle filters"
            className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors sm:hidden ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[#E69B24] bg-[#FFF8EE] text-[#B45309]'
                : 'border-stone-200 bg-white text-stone-600'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ED2124] px-1 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        )}

        {trailingAction && <div className="shrink-0 sm:hidden">{trailingAction}</div>}

        {/* Desktop inline filters */}
        {filters && (
          <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            {filters}
            {activeFilterCount > 0 && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex h-10 items-center gap-1 rounded-xl border border-stone-200 px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile collapsible filters */}
      {filters && filtersOpen && (
        <div className="animate-fade-in mt-2.5 grid grid-cols-1 gap-2 border-t border-stone-200/80 pt-2.5 sm:hidden">
          {filters}
          {activeFilterCount > 0 && onClearFilters && (
            <button
              type="button"
              onClick={() => {
                onClearFilters();
                setFiltersOpen(false);
              }}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
              Clear Filters ({activeFilterCount})
            </button>
          )}
        </div>
      )}
    </div>
  );
}
