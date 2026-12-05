'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { PlatformMandal, SupportAccessSessionItem } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { StatusBadge } from '@/components/platform/StatusBadge';
import { apiFetch, ApiRequestError } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

export default function SupportAccessPage() {
  const { session } = useAuth();
  const [sessions, setSessions] = useState<SupportAccessSessionItem[]>([]);
  const [mandals, setMandals] = useState<PlatformMandal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    mandalId: '',
    durationMinutes: 60,
    reason: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    try {
      const [sessRes, mandalRes] = await Promise.all([
        apiFetch<{ items: SupportAccessSessionItem[] }>('/api/v1/platform/support-access', {
          accessToken: session.access_token,
        }),
        apiFetch<{ items: PlatformMandal[] }>('/api/v1/platform/mandals?page=1&pageSize=50', {
          accessToken: session.access_token,
        }),
      ]);
      setSessions(sessRes.items);
      setMandals(mandalRes.items);
      if (!form.mandalId && mandalRes.items[0]) {
        setForm((f) => ({ ...f, mandalId: mandalRes.items[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [form.mandalId, session?.access_token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/v1/platform/support-access', {
        method: 'POST',
        accessToken: session.access_token,
        body: JSON.stringify({
          mandalId: form.mandalId,
          durationMinutes: Number(form.durationMinutes),
          reason: form.reason,
        }),
      });
      setForm((f) => ({ ...f, reason: '' }));
      await load();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to grant support session');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(id: string) {
    if (!session?.access_token) return;
    await apiFetch(`/api/v1/platform/support-access/${id}/revoke`, {
      method: 'POST',
      accessToken: session.access_token,
    });
    await load();
  }

  return (
    <PlatformLayout title="Support Access" breadcrumb="Support Access">
      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Request Audited Support Access
          </h2>
          <p className="text-xs text-slate-600">
            Grants temporary, time-bound, Mandal-specific support access. Every
            session is logged to the immutable audit trail.
          </p>

          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Target Mandal *</label>
            <select
              required
              value={form.mandalId}
              onChange={(e) => setForm({ ...form, mandalId: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {mandals.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.slug})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Duration (minutes) *
            </label>
            <input
              type="number"
              min={15}
              max={240}
              required
              value={form.durationMinutes}
              onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Justification Reason (min 10 chars) *
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g., Investigating attendance sync issue reported by Nirikshak..."
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !form.mandalId}
            className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? 'Authorizing...' : 'Activate Support Session'}
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-2">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Mandal</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Loading support sessions...
                  </td>
                </tr>
              ) : sessions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No support access sessions recorded.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{s.mandalName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{s.reason}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(s.expiresAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.computedStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {s.computedStatus === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(s.id)}
                          className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PlatformLayout>
  );
}
