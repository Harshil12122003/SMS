'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MandalStatus, PlatformMandal } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuth } from '@/context/AuthContext';
import { Plus } from 'lucide-react';
import { InitialsAvatar, MobileSearchFilterBar } from '@/components/ui/MobileSearchFilterBar';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface ListMandalsResponse {
  items: PlatformMandal[];
  total: number;
  page: number;
  pageSize: number;
}

function MandalsContent() {
  const { session } = useAuth();
  const searchParams = useSearchParams();

  const [items, setItems] = useState<PlatformMandal[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [locationFilter, setLocationFilter] = useState('');
  const debouncedLocation = useDebouncedValue(locationFilter, 250);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Mandal 5-step modal
  const [showCreate, setShowCreate] = useState(searchParams.get('create') === '1');
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    address: '',
    city: '',
    state: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    nirikshakName: '',
    nirikshakEmail: '',
    nirikshakPhone: '',
    nirikshakPassword: '',
    sabhaWeekday: 0,
    sabhaStartTime: '17:00',
  });

  // Confirm suspend/archive modal
  const [lifecycleTarget, setLifecycleTarget] = useState<{
    mandal: PlatformMandal;
    action: 'SUSPENDED' | 'ARCHIVED';
  } | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState('');

  const loadMandals = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (debouncedLocation.trim()) params.set('location', debouncedLocation.trim());

      const res = await apiFetch<ListMandalsResponse>(
        `/api/v1/platform/mandals?${params.toString()}`,
        { accessToken: session.access_token }
      );
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Mandals');
    } finally {
      setLoading(false);
    }
  }, [debouncedLocation, page, debouncedSearch, session?.access_token, statusFilter]);

  useEffect(() => {
    void loadMandals();
  }, [loadMandals]);

  async function handleCreateSubmit() {
    if (!session?.access_token) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await apiFetch('/api/v1/platform/mandals', {
        method: 'POST',
        accessToken: session.access_token,
        body: JSON.stringify({
          mandal: {
            name: form.name,
            code: form.code,
            address: form.address || undefined,
            city: form.city,
            state: form.state,
            contactName: form.contactName || undefined,
            contactPhone: form.contactPhone || undefined,
            contactEmail: form.contactEmail || undefined,
          },
          nirikshak: {
            fullName: form.nirikshakName,
            email: form.nirikshakEmail,
            phone: form.nirikshakPhone || undefined,
            password: form.nirikshakPassword || undefined,
          },
          settings: {
            sabhaWeekday: Number(form.sabhaWeekday),
            sabhaStartTime: form.sabhaStartTime,
            timezone: 'Asia/Kolkata',
          },
        }),
      });
      setShowCreate(false);
      setStep(1);
      await loadMandals();
    } catch (err) {
      setFormError(err instanceof ApiRequestError ? err.message : 'Failed to create Mandal');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivate(mandalId: string) {
    if (!session?.access_token) return;
    await apiFetch(`/api/v1/platform/mandals/${mandalId}/activate`, {
      method: 'POST',
      accessToken: session.access_token,
    });
    await loadMandals();
  }

  async function handleLifecycleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !lifecycleTarget) return;
    const endpoint = lifecycleTarget.action === 'SUSPENDED' ? 'suspend' : 'archive';
    await apiFetch(`/api/v1/platform/mandals/${lifecycleTarget.mandal.id}/${endpoint}`, {
      method: 'POST',
      accessToken: session.access_token,
      body: JSON.stringify({ reason: lifecycleReason }),
    });
    setLifecycleTarget(null);
    setLifecycleReason('');
    await loadMandals();
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <PlatformLayout
      title="Mandals"
      breadcrumb="Mandals"
      actions={
        <button
          type="button"
          onClick={() => {
            setShowCreate(true);
            setStep(1);
            setFormError(null);
          }}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5 text-amber-300" />
          Create Mandal
        </button>
      }
    >
      {/* Compact Search + Filters */}
      <MobileSearchFilterBar
        search={search}
        onSearchChange={(val) => {
          setPage(1);
          setSearch(val);
        }}
        searchPlaceholder="Search mandal..."
        activeFilterCount={(locationFilter ? 1 : 0) + (statusFilter ? 1 : 0)}
        onClearFilters={() => {
          setPage(1);
          setLocationFilter('');
          setStatusFilter('');
        }}
        filters={
          <>
            <input
              type="search"
              placeholder="City or state..."
              value={locationFilter}
              onChange={(e) => {
                setPage(1);
                setLocationFilter(e.target.value);
              }}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-44"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value as MandalStatus | '');
              }}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm focus:border-[#E69B24] focus:outline-none sm:w-36"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
            <span className="hidden text-xs font-medium text-stone-500 sm:inline">
              {total} Mandal(s)
            </span>
          </>
        }
      />

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Compact Mobile List */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden">
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Loading Mandals...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No Mandals match the current filters.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {items.map((m) => (
              <div key={m.id} className="space-y-2.5 px-4 py-3">
                <Link
                  href={`/platform/mandals/${m.id}`}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <InitialsAvatar
                      name={m.name}
                      tone={m.status === 'ACTIVE' ? 'emerald' : m.status === 'SUSPENDED' ? 'amber' : 'default'}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{m.name}</p>
                      <p className="truncate text-xs text-stone-500">
                        {m.city}, {m.state} · {m.nirikshak ? m.nirikshak.fullName : 'Unassigned'}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={m.status} />
                </Link>

                <div className="flex flex-wrap items-center gap-1.5 pl-[52px]">
                  <Link
                    href={`/platform/mandals/${m.id}`}
                    className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    View
                  </Link>
                  {m.status !== 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => void handleActivate(m.id)}
                      className="min-h-[32px] rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      Activate
                    </button>
                  )}
                  {m.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => setLifecycleTarget({ mandal: m, action: 'SUSPENDED' })}
                      className="min-h-[32px] rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                    >
                      Suspend
                    </button>
                  )}
                  {m.status !== 'ARCHIVED' && (
                    <button
                      type="button"
                      onClick={() => setLifecycleTarget({ mandal: m, action: 'ARCHIVED' })}
                      className="min-h-[32px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Mandal</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3">Nirikshak</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading Mandals...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No Mandals match the current filters.
                </td>
              </tr>
            ) : (
              items.map((m) => (
                <tr key={m.id} className="transition-colors hover:bg-[#FFFDF9]">
                  <td className="px-4 py-3">
                    <Link
                      href={`/platform/mandals/${m.id}`}
                      className="font-semibold text-[#231F20] hover:underline"
                    >
                      {m.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {m.city}, {m.state}
                  </td>
                  <td className="px-4 py-3">
                    {m.nirikshak ? (
                      <span className="font-medium text-[#231F20]">{m.nirikshak.fullName}</span>
                    ) : (
                      <span className="text-xs text-[#D97706]">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={m.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        href={`/platform/mandals/${m.id}`}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        View
                      </Link>
                      {m.status !== 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => void handleActivate(m.id)}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          Activate
                        </button>
                      )}
                      {m.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => setLifecycleTarget({ mandal: m, action: 'SUSPENDED' })}
                          className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                        >
                          Suspend
                        </button>
                      )}
                      {m.status !== 'ARCHIVED' && (
                        <button
                          type="button"
                          onClick={() => setLifecycleTarget({ mandal: m, action: 'ARCHIVED' })}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[36px] rounded-xl border border-stone-200 bg-white px-3.5 py-1.5 font-medium text-[#231F20] hover:bg-[#FFF8EE] disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => p + 1);
              document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[36px] rounded-xl border border-stone-200 bg-white px-3.5 py-1.5 font-medium text-[#231F20] hover:bg-[#FFF8EE] disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {/* Create Mandal 5-Step Modal */}
      {showCreate && (
        <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="animate-scale-in max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase text-amber-700">
                  Step {step} of 4
                </p>
                <h2 className="text-lg font-bold text-slate-900">Create Mandal</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-sm text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {formError}
              </div>
            )}

            <div className="mt-5 space-y-4">
              {step === 1 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">Mandal Name *</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Unique Code *</label>
                    <input
                      type="text"
                      placeholder="ahmedabad-east"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.toLowerCase() })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">City *</label>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">State *</label>
                    <input
                      type="text"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Address</label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Assign or invite the primary Mandal Nirikshak. Existing global
                    users are automatically reused by email.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Nirikshak Full Name *
                    </label>
                    <input
                      type="text"
                      value={form.nirikshakName}
                      onChange={(e) => setForm({ ...form, nirikshakName: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Nirikshak Email *
                    </label>
                    <input
                      type="email"
                      value={form.nirikshakEmail}
                      onChange={(e) => setForm({ ...form, nirikshakEmail: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Phone</label>
                    <input
                      type="text"
                      value={form.nirikshakPhone}
                      onChange={(e) => setForm({ ...form, nirikshakPhone: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Initial Password (min 8 chars, optional)
                    </label>
                    <input
                      type="password"
                      minLength={8}
                      placeholder="Leave blank to send email invite or reuse existing user"
                      value={form.nirikshakPassword}
                      onChange={(e) => setForm({ ...form, nirikshakPassword: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Weekly Sabha Day *
                    </label>
                    <select
                      value={form.sabhaWeekday}
                      onChange={(e) => setForm({ ...form, sabhaWeekday: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {WEEKDAYS.map((day, idx) => (
                        <option key={day} value={idx}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Start Time (24h) *
                    </label>
                    <input
                      type="time"
                      value={form.sabhaStartTime}
                      onChange={(e) => setForm({ ...form, sabhaStartTime: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    Initialized defaults: Weekly frequency · <strong>Asia/Kolkata</strong>{' '}
                    timezone · Manual attendance · <strong>4 consecutive absences</strong>{' '}
                    auto-deactivation threshold.
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                  <p>
                    <strong>Mandal:</strong> {form.name} ({form.code}) — {form.city}, {form.state}
                  </p>
                  <p>
                    <strong>Nirikshak:</strong> {form.nirikshakName} ({form.nirikshakEmail})
                  </p>
                  <p>
                    <strong>Sabha Schedule:</strong> Every {WEEKDAYS[form.sabhaWeekday]} at{' '}
                    {form.sabhaStartTime} (Asia/Kolkata)
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 disabled:opacity-50"
              >
                Back
              </button>
              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(4, s + 1))}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCreateSubmit()}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {submitting ? 'Creating...' : 'Confirm & Activate Mandal'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Suspend / Archive Modal */}
      {lifecycleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleLifecycleConfirm}
            className="animate-scale-in max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
          >
            <h2 className="text-base font-bold text-slate-900">
              {lifecycleTarget.action === 'SUSPENDED' ? 'Suspend Mandal' : 'Archive Mandal'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Confirm action for <strong>{lifecycleTarget.mandal.name}</strong>. This
              blocks Mandal logins and operational updates.
            </p>
            <textarea
              required
              minLength={5}
              rows={3}
              placeholder="Enter audit reason (min 5 characters)..."
              value={lifecycleReason}
              onChange={(e) => setLifecycleReason(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setLifecycleTarget(null);
                  setLifecycleReason('');
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </PlatformLayout>
  );
}

export default function PlatformMandalsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading...</div>}>
      <MandalsContent />
    </Suspense>
  );
}
