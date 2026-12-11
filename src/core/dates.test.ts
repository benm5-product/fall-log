import { describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, formatDate, formatDateLong, formatDateShort, formatTime, isDateStr, isTimeStr,
  nowIn, relativeDay, startOfMonth, startOfWeek, todayIn, windowStart,
} from './dates';

// These tests are also run with TZ=UTC, America/Los_Angeles and Asia/Kolkata
// (npm run test:tz) to prove the phone's own time zone never shifts a date.

describe('nowIn / todayIn (Australia/Sydney)', () => {
  it('uses Sydney wall-clock time, not UTC', () => {
    // 2026-12-10 14:30 UTC = 2026-12-11 01:30 in Sydney (daylight saving, UTC+11)
    const t = new Date('2026-12-10T14:30:00Z');
    expect(nowIn('Australia/Sydney', t)).toEqual({ date: '2026-12-11', time: '01:30' });
    expect(todayIn('Australia/Sydney', t)).toBe('2026-12-11');
  });

  it('handles winter (no daylight saving, UTC+10)', () => {
    const t = new Date('2026-06-30T14:30:00Z');
    expect(nowIn('Australia/Sydney', t)).toEqual({ date: '2026-07-01', time: '00:30' });
  });

  it('just before and after Sydney midnight', () => {
    expect(todayIn('Australia/Sydney', new Date('2026-12-11T12:59:00Z'))).toBe('2026-12-11');
    expect(todayIn('Australia/Sydney', new Date('2026-12-11T13:00:00Z'))).toBe('2026-12-12');
  });

  it('prints midnight as 00:00', () => {
    expect(nowIn('Australia/Sydney', new Date('2026-12-11T13:00:00Z')).time).toBe('00:00');
  });

  it('daylight saving changeover days', () => {
    // DST starts Sun 4 Oct 2026 at 2am (clocks jump to 3am)
    expect(nowIn('Australia/Sydney', new Date('2026-10-03T16:30:00Z'))).toEqual({ date: '2026-10-04', time: '03:30' });
    // DST ends Sun 5 Apr 2026 at 3am (clocks go back to 2am)
    expect(nowIn('Australia/Sydney', new Date('2026-04-04T16:30:00Z'))).toEqual({ date: '2026-04-05', time: '02:30' });
  });
});

describe('calendar maths', () => {
  it('addDays crosses months, years and leap days', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('yesterday across a daylight saving change is still one day', () => {
    expect(addDays('2026-10-05', -1)).toBe('2026-10-04');
    expect(addDays('2026-04-06', -1)).toBe('2026-04-05');
    expect(daysBetween('2026-10-03', '2026-10-05')).toBe(2);
  });

  it('daysBetween', () => {
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364);
    expect(daysBetween('2026-12-11', '2026-12-10')).toBe(-1);
  });

  it('startOfWeek is Monday', () => {
    expect(startOfWeek('2026-12-11')).toBe('2026-12-07'); // Friday → Monday
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07'); // Sunday → Monday before
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
  });

  it('startOfMonth', () => {
    expect(startOfMonth('2026-12-11')).toBe('2026-12-01');
  });

  it('windowStart counts today as day 1', () => {
    expect(windowStart(30, '2026-12-11')).toBe('2026-11-12');
    expect(windowStart(1, '2026-12-11')).toBe('2026-12-11');
  });
});

describe('validation', () => {
  it('isDateStr rejects impossible dates', () => {
    expect(isDateStr('2026-02-29')).toBe(false);
    expect(isDateStr('2028-02-29')).toBe(true);
    expect(isDateStr('2026-13-01')).toBe(false);
    expect(isDateStr('11/12/2026')).toBe(false);
    expect(isDateStr('')).toBe(false);
  });
  it('isTimeStr', () => {
    expect(isTimeStr('00:00')).toBe(true);
    expect(isTimeStr('23:59')).toBe(true);
    expect(isTimeStr('24:00')).toBe(false);
    expect(isTimeStr('7:15')).toBe(false);
  });
});

describe('Australian formatting', () => {
  it('formats dates day-first, without shifting the day', () => {
    expect(formatDate('2026-12-11')).toBe('Fri 11 Dec 2026');
    expect(formatDateLong('2026-12-11')).toBe('Friday 11 December');
    expect(formatDateShort('2026-01-02')).toBe('02/01/2026');
    expect(formatDate('2026-01-01')).toBe('Thu 1 Jan 2026');
  });
  it('formats times as 12-hour am/pm', () => {
    expect(formatTime('07:15')).toBe('7:15 am');
    expect(formatTime('00:05')).toBe('12:05 am');
    expect(formatTime('12:00')).toBe('12:00 pm');
    expect(formatTime('22:05')).toBe('10:05 pm');
  });
  it('relativeDay', () => {
    expect(relativeDay('2026-12-11', '2026-12-11')).toBe('Today');
    expect(relativeDay('2026-12-10', '2026-12-11')).toBe('Yesterday');
    expect(relativeDay('2026-12-01', '2026-12-11')).toBe('Tue 1 Dec 2026');
  });
});
