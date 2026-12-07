import { describe, expect, it } from 'vitest';
import {
  addMinutesToHhMm,
  computeSabhaWindowMs,
  getIstDateAndWeekday,
} from '../src/services/sabhaScheduler.js';

describe('Sabha Scheduler IST Window Rules', () => {
  it('computes IST date and weekday accurately across UTC midnight', () => {
    // 2026-12-05T19:30:00Z is 2026-12-06T01:00:00+05:30 (Sunday = 0)
    const d = new Date('2026-12-05T19:30:00Z');
    const res = getIstDateAndWeekday(d);
    expect(res.istDate).toBe('2026-12-06');
    expect(res.istWeekday).toBe(0);
  });

  it('opens 15 minutes before startTime and closes 30 minutes after endTime', () => {
    const win = computeSabhaWindowMs('2026-12-06', '17:00', '19:00');
    expect(win.openAtMs).toBe(Date.parse('2026-12-06T16:45:00+05:30'));
    expect(win.startMs).toBe(Date.parse('2026-12-06T17:00:00+05:30'));
    expect(win.endMs).toBe(Date.parse('2026-12-06T19:00:00+05:30'));
    expect(win.closeAtMs).toBe(Date.parse('2026-12-06T19:30:00+05:30'));
  });

  it('handles overnight endTime past midnight IST', () => {
    const win = computeSabhaWindowMs('2026-12-06', '23:30', '00:30');
    expect(win.openAtMs).toBe(Date.parse('2026-12-06T23:15:00+05:30'));
    expect(win.endMs).toBe(Date.parse('2026-12-07T00:30:00+05:30'));
    expect(win.closeAtMs).toBe(Date.parse('2026-12-07T01:00:00+05:30'));
  });

  it('defaults endTime to +2 hours when omitted', () => {
    expect(addMinutesToHhMm('23:30', 120)).toBe('01:30');
    const win = computeSabhaWindowMs('2026-12-06', '17:00', null);
    expect(win.endHhMm).toBe('19:00');
    expect(win.closeAtMs).toBe(Date.parse('2026-12-06T19:30:00+05:30'));
  });
});
