'use client';

import { useEffect, useRef } from 'react';
import { getSupabaseBrowserClient } from './supabaseClient';

/**
 * Subscribes to Mandal-scoped Supabase Realtime changes on attendance and sabha_events
 * so Nirikshak dashboards and attendance sheets reflect Karyakar updates live.
 */
export function useMandalRealtime(
  mandalId: string | null | undefined,
  onChange: () => void,
  enabled = true
) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!enabled || !mandalId) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onChangeRef.current();
      }, 450);
    };

    const channel = supabase
      .channel(`mandal-live:${mandalId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'attendance',
          filter: `mandal_id=eq.${mandalId}`,
        },
        trigger
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sabha_events',
          filter: `mandal_id=eq.${mandalId}`,
        },
        trigger
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [enabled, mandalId]);
}
