import { describe, expect, it } from 'vitest';
import { etaMinutes, haversineKm, isWithinOpenHours } from './eta.js';

describe('eta and open hours', () => {
  it('computes etaMinutes(15, 5) === 30 at 20 km/h', () => {
    expect(etaMinutes(15, 5)).toBe(30);
  });

  it('rounds travel minutes up and handles zero distance', () => {
    expect(etaMinutes(10, 0)).toBe(10);
    expect(etaMinutes(10, 0.5)).toBe(12); // 0.5 / 20 * 60 = 1.5 -> ceil 2
  });

  it('computes symmetric haversine distance', () => {
    const a = { lat: 12.9716, lng: 77.5946 };
    const b = { lat: 13.04221, lng: 77.61355 };
    const d1 = haversineKm(a, b);
    const d2 = haversineKm(b, a);
    expect(d1).toBeCloseTo(d2, 6);
    expect(d1).toBeGreaterThan(7);
    expect(d1).toBeLessThan(9);
  });

  it('evaluates standard daytime hours in IST', () => {
    // 14:30 IST == 09:00 UTC
    const openIst = new Date('2026-12-22T09:00:00Z');
    // 23:15 IST == 17:45 UTC
    const closedIst = new Date('2026-12-22T17:45:00Z');
    expect(isWithinOpenHours('10:00-23:00'.split('-')[0]!, '23:00', openIst)).toBe(true);
    expect(isWithinOpenHours('10:00', '23:00', closedIst)).toBe(false);
  });

  it('evaluates overnight hours (18:00-02:00) in IST', () => {
    // 01:00 IST == 19:30 UTC previous day
    const afterMidnight = new Date('2026-12-22T19:30:00Z');
    // 03:00 IST == 21:30 UTC previous day
    const earlyMorningClosed = new Date('2026-12-22T21:30:00Z');
    expect(isWithinOpenHours('18:00', '02:00', afterMidnight)).toBe(true);
    expect(isWithinOpenHours('18:00', '02:00', earlyMorningClosed)).toBe(false);
  });
});
