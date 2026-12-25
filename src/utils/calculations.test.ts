import { describe, expect, it } from 'vitest';
import {
  calculateBillingTotals,
  calculateWorkedHours,
  findRosterConflict,
  splitRegularOvertime,
} from './calculations';
import type { RosterEntry } from '../types/models';

describe('LEO SecureOps business calculations', () => {
  it('calculates worked hours including overnight shifts', () => {
    expect(calculateWorkedHours('06:00', '14:00')).toBe(8);
    expect(calculateWorkedHours('06:00', '14:30')).toBe(8.5);
    expect(calculateWorkedHours('22:00', '06:00')).toBe(8);
    expect(calculateWorkedHours('14:00', '23:15')).toBe(9.25);
  });

  it('splits regular and overtime hours based on shift threshold', () => {
    expect(splitRegularOvertime(8, 8)).toEqual({ regular: 8, overtime: 0 });
    expect(splitRegularOvertime(9.5, 8)).toEqual({ regular: 8, overtime: 1.5 });
    expect(splitRegularOvertime(7.25, 8)).toEqual({ regular: 7.25, overtime: 0 });
  });

  it('detects overlapping roster shifts for the same guard on the same date', () => {
    const existing: RosterEntry[] = [
      {
        id: 'r1',
        refId: 'RST-2026-001',
        siteId: 's1',
        postLabel: 'Main Gate',
        branchId: 'br_chn',
        guardId: 'g1',
        replacementGuardId: null,
        date: '2026-12-25',
        shift: 'Morning', // 06:00 - 14:00
        plannedHours: 8,
        status: 'Confirmed',
        createdAt: '',
        updatedAt: '',
      },
    ];

    // General (09:00 - 17:00) overlaps Morning (06:00 - 14:00)
    expect(
      findRosterConflict(existing, { guardId: 'g1', date: '2026-12-25', shift: 'General' })
    ).not.toBeNull();

    // Afternoon (14:00 - 22:00) is adjacent, no overlap
    expect(
      findRosterConflict(existing, { guardId: 'g1', date: '2026-12-25', shift: 'Afternoon' })
    ).toBeNull();

    // Different guard has no conflict
    expect(
      findRosterConflict(existing, { guardId: 'g2', date: '2026-12-25', shift: 'Morning' })
    ).toBeNull();
  });

  it('calculates currency-safe billing totals with overtime, discount, and demo GST', () => {
    const totals = calculateBillingTotals({
      regularHours: 160,
      overtimeHours: 10,
      rate: 200,
      overtimeMultiplier: 1.5,
      discount: 1000,
      taxPercent: 18,
      paid: 10000,
    });
    // Regular: 160 * 200 = 32,000; OT: 10 * 300 = 3,000 -> Subtotal: 35,000
    // Taxable: 35,000 - 1,000 = 34,000; GST 18%: 6,120 -> Payable: 40,120
    // Outstanding: 40,120 - 10,000 = 30,120
    expect(totals.overtimeRate).toBe(300);
    expect(totals.subtotal).toBe(35000);
    expect(totals.taxAmount).toBe(6120);
    expect(totals.payable).toBe(40120);
    expect(totals.outstanding).toBe(30120);
  });
});
