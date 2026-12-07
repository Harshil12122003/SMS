import type { SupabaseClient } from '@supabase/supabase-js';
import { invalidateMandalReadCache, SupabaseMandalRepository } from './mandalService.js';
import { invalidateKaryakarReadCache } from './karyakarService.js';

const IST_OFFSET_MS = 330 * 60_000;
const SYNC_COOLDOWN_MS = 30_000;
const lastSyncByMandal = new Map<string, number>();

export function addMinutesToHhMm(hhmm: string, deltaMinutes: number): string {
  const [hStr, mStr] = hhmm.slice(0, 5).split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return '19:00';
  const total = ((h * 60 + m + deltaMinutes) % (24 * 60) + 24 * 60) % (24 * 60);
  const nh = String(Math.floor(total / 60)).padStart(2, '0');
  const nm = String(total % 60).padStart(2, '0');
  return `${nh}:${nm}`;
}

export function getIstDateAndWeekday(now: Date): { istDate: string; istWeekday: number } {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return {
    istDate: `${y}-${m}-${d}`,
    istWeekday: ist.getUTCDay(),
  };
}

export function computeSabhaWindowMs(
  sabhaDate: string,
  startTime: string,
  endTime?: string | null
): {
  startHhMm: string;
  endHhMm: string;
  startMs: number;
  openAtMs: number;
  endMs: number;
  closeAtMs: number;
} {
  const startHhMm = startTime.slice(0, 5);
  const endHhMm = endTime ? endTime.slice(0, 5) : addMinutesToHhMm(startHhMm, 120);
  const startMs = Date.parse(`${sabhaDate}T${startHhMm}:00+05:30`);
  let endMs = Date.parse(`${sabhaDate}T${endHhMm}:00+05:30`);
  if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs <= startMs) {
    endMs += 24 * 60 * 60_000;
  }
  return {
    startHhMm,
    endHhMm,
    startMs,
    openAtMs: startMs - 15 * 60_000,
    endMs,
    closeAtMs: endMs + 30 * 60_000,
  };
}

export async function syncMandalSabhaSchedule(
  admin: SupabaseClient,
  mandalId: string,
  options?: { now?: Date; force?: boolean }
): Promise<{ openedCount: number; completedCount: number }> {
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  if (!options?.force) {
    const last = lastSyncByMandal.get(mandalId) ?? 0;
    if (nowMs - last < SYNC_COOLDOWN_MS) {
      return { openedCount: 0, completedCount: 0 };
    }
  }
  lastSyncByMandal.set(mandalId, nowMs);

  let openedCount = 0;
  let completedCount = 0;
  let changed = false;

  const [{ data: settings }, { data: events }] = await Promise.all([
    admin
      .from('mandal_settings')
      .select('sabha_weekday, sabha_start_time, sabha_end_time')
      .eq('mandal_id', mandalId)
      .maybeSingle(),
    admin
      .from('sabha_events')
      .select('id, sabha_date, start_time, end_time, status')
      .eq('mandal_id', mandalId),
  ]);

  const eventRows = (events ?? []) as {
    id: string;
    sabha_date: string;
    start_time: string;
    end_time: string | null;
    status: string;
  }[];

  // 1. Auto-create / auto-open today's weekly Sabha 15 minutes before startTime
  if (settings) {
    const { istDate, istWeekday } = getIstDateAndWeekday(now);
    if (istWeekday === settings.sabha_weekday) {
      const win = computeSabhaWindowMs(
        istDate,
        String(settings.sabha_start_time),
        settings.sabha_end_time ? String(settings.sabha_end_time) : null
      );

      if (!Number.isNaN(win.openAtMs) && nowMs >= win.openAtMs && nowMs < win.closeAtMs) {
        const todaysActive = eventRows.find(
          (e) => e.sabha_date === istDate && e.status !== 'CANCELLED'
        );

        if (!todaysActive) {
          const { data: created, error: createErr } = await admin
            .from('sabha_events')
            .insert({
              mandal_id: mandalId,
              title: 'Weekly Satsang Sabha',
              sabha_date: istDate,
              start_time: `${win.startHhMm}:00`,
              end_time: `${win.endHhMm}:00`,
              timezone: 'Asia/Kolkata',
              status: 'OPEN',
              created_by: null,
            })
            .select('id')
            .single();

          if (!createErr && created) {
            const { data: activeMembers } = await admin
              .from('members')
              .select('id')
              .eq('mandal_id', mandalId)
              .eq('status', 'ACTIVE')
              .lte('joining_date', istDate);

            if ((activeMembers ?? []).length > 0) {
              await admin.from('attendance').insert(
                (activeMembers ?? []).map((m) => ({
                  mandal_id: mandalId,
                  sabha_event_id: created.id,
                  member_id: m.id,
                  status: 'PENDING',
                }))
              );
            }

            await admin.from('audit_logs').insert({
              mandal_id: mandalId,
              actor_user_id: null,
              action: 'SABHA_AUTO_OPENED',
              entity_type: 'SABHA_EVENT',
              entity_id: created.id,
              metadata: {
                sabhaDate: istDate,
                startTime: win.startHhMm,
                endTime: win.endHhMm,
              },
            });

            openedCount += 1;
            changed = true;
          }
        } else if (todaysActive.status === 'SCHEDULED') {
          await admin
            .from('sabha_events')
            .update({ status: 'OPEN' })
            .eq('mandal_id', mandalId)
            .eq('id', todaysActive.id);

          const [{ data: activeMembers }, { data: existingAtt }] = await Promise.all([
            admin
              .from('members')
              .select('id')
              .eq('mandal_id', mandalId)
              .eq('status', 'ACTIVE')
              .lte('joining_date', istDate),
            admin
              .from('attendance')
              .select('member_id')
              .eq('mandal_id', mandalId)
              .eq('sabha_event_id', todaysActive.id),
          ]);

          const existingSet = new Set((existingAtt ?? []).map((a) => a.member_id));
          const missing = (activeMembers ?? []).filter((m) => !existingSet.has(m.id));
          if (missing.length > 0) {
            await admin.from('attendance').insert(
              missing.map((m) => ({
                mandal_id: mandalId,
                sabha_event_id: todaysActive.id,
                member_id: m.id,
                status: 'PENDING',
              }))
            );
          }

          await admin.from('audit_logs').insert({
            mandal_id: mandalId,
            actor_user_id: null,
            action: 'SABHA_AUTO_OPENED',
            entity_type: 'SABHA_EVENT',
            entity_id: todaysActive.id,
            metadata: { sabhaDate: istDate },
          });

          openedCount += 1;
          changed = true;
        }
      }
    }
  }

  // 2. Auto-mark PENDING -> ABSENT and close OPEN Sabhas 30 minutes after endTime
  const repo = new SupabaseMandalRepository(admin);
  for (const ev of eventRows) {
    if (ev.status !== 'OPEN') continue;
    const evEndTime =
      ev.end_time ?? (settings?.sabha_end_time ? String(settings.sabha_end_time) : null);
    const win = computeSabhaWindowMs(ev.sabha_date, String(ev.start_time), evEndTime);

    if (!Number.isNaN(win.closeAtMs) && nowMs >= win.closeAtMs) {
      const { data: pendingUpdated } = await admin
        .from('attendance')
        .update({
          status: 'ABSENT',
          marked_at: nowIso,
          updated_at: nowIso,
        })
        .eq('mandal_id', mandalId)
        .eq('sabha_event_id', ev.id)
        .eq('status', 'PENDING')
        .select('id');

      const { error: closeErr } = await admin
        .from('sabha_events')
        .update({
          status: 'COMPLETED',
          finalized_at: nowIso,
          finalized_by: null,
        })
        .eq('mandal_id', mandalId)
        .eq('id', ev.id);

      if (!closeErr) {
        await admin.from('audit_logs').insert({
          mandal_id: mandalId,
          actor_user_id: null,
          action: 'SABHA_AUTO_COMPLETED',
          entity_type: 'SABHA_EVENT',
          entity_id: ev.id,
          metadata: {
            autoMarkedAbsentCount: (pendingUpdated ?? []).length,
            sabhaDate: ev.sabha_date,
          },
        });

        await repo.recalculateAndApplyAutoDeactivation(mandalId, null, ev.id);
        completedCount += 1;
        changed = true;
      }
    }
  }

  if (changed) {
    invalidateMandalReadCache(mandalId);
    invalidateKaryakarReadCache(mandalId);
  }

  return { openedCount, completedCount };
}

export async function syncAllActiveMandalsSabhas(
  admin: SupabaseClient,
  now = new Date()
): Promise<{ mandalsChecked: number; openedCount: number; completedCount: number }> {
  const { data: mandals } = await admin
    .from('mandals')
    .select('id')
    .eq('status', 'ACTIVE');

  let openedCount = 0;
  let completedCount = 0;
  for (const m of mandals ?? []) {
    const res = await syncMandalSabhaSchedule(admin, m.id, { now, force: true });
    openedCount += res.openedCount;
    completedCount += res.completedCount;
  }

  return {
    mandalsChecked: (mandals ?? []).length,
    openedCount,
    completedCount,
  };
}
