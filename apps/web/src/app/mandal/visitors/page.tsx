'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { MandalSabhaEventItem, MandalVisitorRecord } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { UserPlus } from 'lucide-react';
import { InitialsAvatar } from '@/components/ui/MobileSearchFilterBar';

export default function MandalVisitorsPage() {
  const { session, selectedMandal } = useAuth();
  const [visitors, setVisitors] = useState<MandalVisitorRecord[]>([]);
  const [sabhas, setSabhas] = useState<MandalSabhaEventItem[]>([]);
  const [sabhaEventId, setSabhaEventId] = useState('');
  const [visitorCount, setVisitorCount] = useState(0);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    const [vRes, sRes] = await Promise.all([
      apiFetch<{ items: MandalVisitorRecord[] }>('/api/v1/mandal/visitors', {
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
      }),
      apiFetch<{ items: MandalSabhaEventItem[] }>('/api/v1/mandal/sabha-events', {
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
      }),
    ]);
    setVisitors(vRes.items);
    const activeSabhas = sRes.items.filter((s) => s.status !== 'CANCELLED');
    setSabhas(activeSabhas);
    if (!sabhaEventId && activeSabhas[0]) {
      setSabhaEventId(activeSabhas[0].id);
    }
  }, [sabhaEventId, selectedMandal?.mandalId, session?.access_token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId || !sabhaEventId) return;
    setError(null);
    setSaved(false);
    try {
      await apiFetch(`/api/v1/mandal/visitors/${sabhaEventId}`, {
        method: 'PUT',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({
          visitorCount: Number(visitorCount),
          notes: notes || undefined,
        }),
      });
      setSaved(true);
      await load();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to save visitor count');
    }
  }

  return (
    <MandalLayout title="Session-Only Visitors" breadcrumb="Visitors">
      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
        >
          <h2 className="text-sm font-semibold text-slate-900">Record Sabha Visitor Count</h2>
          <p className="text-xs text-slate-600">
            Visitors are session-only counts and do not create permanent
            Haribhakto records.
          </p>
          {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div>}
          {saved && (
            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Visitor count saved.
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700">Sabha Event *</label>
            <select
              required
              value={sabhaEventId}
              onChange={(e) => setSabhaEventId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {sabhas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sabhaDate} — {s.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Visitor Count *</label>
            <input
              type="number"
              min={0}
              required
              value={visitorCount}
              onChange={(e) => setVisitorCount(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={!sabhaEventId}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5 text-amber-300" />
            Save Visitor Count
          </button>
        </form>

        {/* Compact Mobile List */}
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white md:hidden lg:col-span-2">
          {visitors.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              No visitor records yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {visitors.map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <InitialsAvatar name={v.sabhaTitle} tone="amber" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{v.sabhaTitle}</p>
                      <p className="truncate text-xs text-slate-500">
                        {v.sabhaDate}{v.notes ? ` · ${v.notes}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    {v.visitorCount}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block lg:col-span-2">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Sabha</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Visitors</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visitors.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No visitor records yet.
                  </td>
                </tr>
              ) : (
                visitors.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{v.sabhaTitle}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{v.sabhaDate}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{v.visitorCount}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{v.notes ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </MandalLayout>
  );
}
