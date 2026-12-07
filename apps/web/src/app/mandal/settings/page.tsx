'use client';

import React, { useEffect, useState } from 'react';
import type { MandalSettingsData } from '@baps-sabha/shared';
import { MandalLayout } from '@/components/mandal/MandalLayout';
import { apiFetch } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function MandalSettingsPage() {
  const { session, selectedMandal } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    sabhaWeekday: 0,
    sabhaStartTime: '17:00',
    sabhaEndTime: '19:00',
  });

  useEffect(() => {
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setLoading(true);
    apiFetch<{ settings: MandalSettingsData }>('/api/v1/mandal/settings', {
      accessToken: session.access_token,
      mandalId: selectedMandal.mandalId,
    })
      .then((res) =>
        setForm({
          sabhaWeekday: res.settings.sabhaWeekday,
          sabhaStartTime: res.settings.sabhaStartTime,
          sabhaEndTime: res.settings.sabhaEndTime ?? '19:00',
        })
      )
      .finally(() => setLoading(false));
  }, [selectedMandal?.mandalId, session?.access_token]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token || !selectedMandal?.mandalId) return;
    setSaving(true);
    setSaved(false);
    try {
      await apiFetch('/api/v1/mandal/settings', {
        method: 'PATCH',
        accessToken: session.access_token,
        mandalId: selectedMandal.mandalId,
        body: JSON.stringify({
          sabhaWeekday: Number(form.sabhaWeekday),
          sabhaStartTime: form.sabhaStartTime,
          sabhaEndTime: form.sabhaEndTime,
          timezone: 'Asia/Kolkata',
        }),
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <MandalLayout title="Mandal Sabha Settings" breadcrumb="Settings">
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading settings...
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="max-w-xl space-y-4 rounded-xl border border-slate-200 bg-white p-6"
        >
          <p className="text-xs text-slate-600">
            Configure weekly Sabha schedule for {selectedMandal?.mandalName}.
            Changes apply to future Sabha scheduling and are recorded in the
            Mandal audit log without rewriting historical events.
          </p>

          {saved && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Mandal Sabha settings updated.
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Weekly Sabha Day</label>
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Sabha Start Time (24-hour)
              </label>
              <input
                type="time"
                required
                value={form.sabhaStartTime}
                onChange={(e) => setForm({ ...form, sabhaStartTime: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Sabha End Time (24-hour)
              </label>
              <input
                type="time"
                required
                value={form.sabhaEndTime}
                onChange={(e) => setForm({ ...form, sabhaEndTime: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <p>
              <strong>Timezone:</strong> Asia/Kolkata (enforced)
            </p>
            <p>
              <strong>Auto-Open:</strong> Weekly Sabha is created &amp; opened automatically{' '}
              <strong>15 minutes before Start Time</strong>.
            </p>
            <p>
              <strong>Auto-Close:</strong> <strong>30 minutes after End Time</strong>, all remaining
              PENDING members are marked <strong>ABSENT</strong> and the Sabha is{' '}
              <strong>COMPLETED</strong>. Only the <strong>Mandal Nirikshak</strong> can edit
              attendance afterwards.
            </p>
            <p>
              <strong>Auto-Deactivation Threshold:</strong> 4 consecutive eligible absences
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      )}
    </MandalLayout>
  );
}
