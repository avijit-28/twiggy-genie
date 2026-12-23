import { describe, expect, it } from 'vitest';
import { buildOrderSchedule, deriveOrderStatus, etaRemainingMinutes } from './orders.js';

describe('order lifecycle schedule with fake clock', () => {
  it('walks through all 5 states as simulated time advances', () => {
    const placedAt = new Date('2026-12-23T03:00:00.000Z');
    // etaMin=30, simSpeed=30 -> 30*60/30 = 60 real seconds (60,000 ms)
    const schedule = buildOrderSchedule(placedAt, 30, 30);

    expect(deriveOrderStatus(schedule, 'PLACED', placedAt)).toBe('PLACED');
    expect(deriveOrderStatus(schedule, 'PLACED', new Date(placedAt.getTime() + 6_500))).toBe(
      'ACCEPTED',
    );
    expect(deriveOrderStatus(schedule, 'PLACED', new Date(placedAt.getTime() + 16_000))).toBe(
      'PREPARING',
    );
    expect(deriveOrderStatus(schedule, 'PLACED', new Date(placedAt.getTime() + 40_000))).toBe(
      'OUT_FOR_DELIVERY',
    );
    expect(deriveOrderStatus(schedule, 'PLACED', new Date(placedAt.getTime() + 60_000))).toBe(
      'DELIVERED',
    );
    expect(
      etaRemainingMinutes(schedule, 'DELIVERED', 30, new Date(placedAt.getTime() + 60_000)),
    ).toBe(0);
    expect(deriveOrderStatus(schedule, 'CANCELLED', new Date(placedAt.getTime() + 60_000))).toBe(
      'CANCELLED',
    );
  });
});
