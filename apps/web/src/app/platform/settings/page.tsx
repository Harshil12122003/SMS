'use client';

import React, { useEffect, useState } from 'react';
import type { PlatformSettingsData } from '@baps-sabha/shared';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { apiFetch } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

export default function PlatformSettingsPage() {
  const { session } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    platformName: 'BAPS Sabha Management System',
    supportSessionMaxMinutes: 120,
    maintenanceMode: false,
  });

  useEffect(() => {
    if (!session?.access_token) return;
    setLoading(true);
    apiFetch<{ settings: PlatformSettingsData }>('/api/v1/platform/settings', {
      accessToken: session.access_token,
    })
      .then((res) =>
        setForm({
          platformName: res.settings.platformName,
          supportSessionMaxMinutes: res.settings.supportSessionMaxMinutes,
          maintenanceMode: res.settings.maintenanceMode,
        })
      )
      .finally(() => setLoading(false));
  }, [session?.access_token]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.access_token) return;
    setSaving(true);
    setSaved(false);
    try {
      await apiFetch('/api/v1/platform/settings', {
        method: 'PATCH',
        accessToken: session.access_token,
        body: JSON.stringify({
          platformName: form.platformName,
          supportSessionMaxMinutes: Number(form.supportSessionMaxMinutes),
          maintenanceMode: form.maintenanceMode,
        }),
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <PlatformLayout title="Platform Settings" breadcrumb="Platform Settings">
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading platform settings...
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="max-w-xl space-y-5 rounded-xl border border-slate-200 bg-white p-6"
        >
          <p className="text-xs text-slate-600">
            Global platform configuration only. Mandal-specific Sabha weekday
            and start time settings are managed inside each Mandal&apos;s
            Nirikshak panel.
          </p>

          {saved && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Platform settings saved.
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Platform Name</label>
            <input
              type="text"
              required
              value={form.platformName}
              onChange={(e) => setForm({ ...form, platformName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Max Support Session Duration (minutes)
            </label>
            <input
              type="number"
              min={15}
              max={480}
              required
              value={form.supportSessionMaxMinutes}
              onChange={(e) =>
                setForm({ ...form, supportSessionMaxMinutes: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={form.maintenanceMode}
              onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300"
            />
            Enable platform maintenance banner
          </label>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Platform Settings'}
          </button>
        </form>
      )}
    </PlatformLayout>
  );
}
