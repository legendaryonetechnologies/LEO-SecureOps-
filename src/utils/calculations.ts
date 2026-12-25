import type {
  AttendanceLog,
  BillingRecord,
  ClientSite,
  RosterEntry,
  ShiftCode,
} from '../types/models';
import { roundCurrency, SHIFT_META } from './format';

/**
 * Calculates shift duration in hours from HH:mm strings.
 * Handles overnight shifts (e.g. 22:00 to 06:00 = 8h).
 */
export function calculateWorkedHours(checkIn: string, checkOut: string): number {
  const [inH, inM] = checkIn.split(':').map(Number);
  const [outH, outM] = checkOut.split(':').map(Number);
  if ([inH, inM, outH, outM].some((n) => Number.isNaN(n))) return 0;
  let start = inH * 60 + inM;
  let end = outH * 60 + outM;
  if (end <= start) end += 24 * 60;
  return roundCurrency((end - start) / 60);
}

/**
 * Returns shift time range as minutes from 00:00 (night wraps past 1440).
 */
export function getShiftInterval(shift: ShiftCode): [number, number] {
  const meta = SHIFT_META[shift];
  const [sh, sm] = meta.start.split(':').map(Number);
  const [eh, em] = meta.end.split(':').map(Number);
  const s = sh * 60 + sm;
  let e = eh * 60 + em;
  if (e <= s) e += 24 * 60;
  return [s, e];
}

/**
 * Checks whether two roster entries for the same guard on the same date overlap.
 */
export function findRosterConflict(
  roster: RosterEntry[],
  candidate: {
    id?: string;
    guardId: string | null;
    date: string;
    shift: ShiftCode;
  }
): RosterEntry | null {
  if (!candidate.guardId) return null;
  const [cs, ce] = getShiftInterval(candidate.shift);

  return (
    roster.find((entry) => {
      if (entry.archived || entry.status === 'Cancelled' || entry.status === 'Unfilled') return false;
      if (candidate.id && entry.id === candidate.id) return false;
      if (entry.date !== candidate.date) return false;
      const effectiveGuard = entry.replacementGuardId ?? entry.guardId;
      if (effectiveGuard !== candidate.guardId) return false;
      const [es, ee] = getShiftInterval(entry.shift);
      return cs < ee && es < ce;
    }) ?? null
  );
}

/**
 * Splits hours worked on a shift into regular vs overtime hours.
 */
export function splitRegularOvertime(
  workedHours: number,
  threshold = 8
): { regular: number; overtime: number } {
  const safe = Math.max(0, workedHours);
  const regular = Math.min(safe, threshold);
  const overtime = Math.max(0, roundCurrency(safe - threshold));
  return { regular: roundCurrency(regular), overtime };
}

/**
 * Computes billing totals safely with currency rounding.
 */
export function calculateBillingTotals(params: {
  regularHours: number;
  overtimeHours: number;
  rate: number;
  overtimeMultiplier: number;
  discount: number;
  taxPercent: number;
  paid: number;
}): {
  overtimeRate: number;
  subtotal: number;
  taxableBase: number;
  taxAmount: number;
  payable: number;
  outstanding: number;
} {
  const overtimeRate = roundCurrency(params.rate * params.overtimeMultiplier);
  const regularAmt = roundCurrency(params.regularHours * params.rate);
  const overtimeAmt = roundCurrency(params.overtimeHours * overtimeRate);
  const subtotal = roundCurrency(regularAmt + overtimeAmt);
  const safeDiscount = Math.min(Math.max(0, params.discount), subtotal);
  const taxableBase = roundCurrency(subtotal - safeDiscount);
  const taxAmount = roundCurrency((taxableBase * Math.max(0, params.taxPercent)) / 100);
  const payable = roundCurrency(taxableBase + taxAmount);
  const outstanding = roundCurrency(Math.max(0, payable - Math.max(0, params.paid)));

  return { overtimeRate, subtotal, taxableBase, taxAmount, payable, outstanding };
}

export interface DashboardMetrics {
  occupiedPosts: number;
  totalActivePosts: number;
  occupancyRate: number;
  unfilledShifts: number;
  totalScheduledShifts: number;
  attendanceCount: number;
  approvedAttendanceCount: number;
  pendingApprovalCount: number;
  missedCheckpoints: number;
  contractBillingTotal: number;
  contractBillingOutstanding: number;
  payrollTotal: number;
  openIncidents: number;
}

export function computeDashboardMetrics(params: {
  sites: ClientSite[];
  roster: RosterEntry[];
  attendance: AttendanceLog[];
  billing: BillingRecord[];
  openIncidentsCount: number;
  branchId: string;
  dateFrom?: string;
  dateTo?: string;
}): DashboardMetrics {
  const matchBranch = (bId: string) => params.branchId === 'all' || bId === params.branchId;
  const inDate = (d: string) => {
    if (params.dateFrom && d < params.dateFrom) return false;
    if (params.dateTo && d > params.dateTo) return false;
    return true;
  };

  const activeSites = params.sites.filter(
    (s) => !s.archived && s.status !== 'Archived' && s.status !== 'Suspended' && matchBranch(s.branchId)
  );
  const totalActivePosts = activeSites.reduce((acc, s) => acc + s.postCount, 0);

  const filteredRoster = params.roster.filter(
    (r) => !r.archived && matchBranch(r.branchId) && inDate(r.date)
  );
  const activeRoster = filteredRoster.filter((r) => r.status !== 'Cancelled');
  const unfilledShifts = activeRoster.filter((r) => r.status === 'Unfilled' || (!r.guardId && !r.replacementGuardId)).length;

  const filledSitePosts = new Set(
    activeRoster
      .filter((r) => r.status !== 'Unfilled' && (r.guardId || r.replacementGuardId))
      .map((r) => `${r.siteId}::${r.postLabel}`)
  );
  const occupiedPosts = Math.min(filledSitePosts.size, totalActivePosts || filledSitePosts.size);
  const occupancyRate =
    totalActivePosts > 0 ? Math.round((occupiedPosts / totalActivePosts) * 100) : 0;

  const filteredAttendance = params.attendance.filter(
    (a) => !a.archived && matchBranch(a.branchId) && inDate(a.date)
  );
  const attendanceCount = filteredAttendance.length;
  const approvedAttendanceCount = filteredAttendance.filter(
    (a) => a.supervisorApproval === 'Approved'
  ).length;
  const pendingApprovalCount = filteredAttendance.filter(
    (a) => a.supervisorApproval === 'Pending'
  ).length;
  const missedCheckpoints = filteredAttendance.filter(
    (a) => a.checkpointStatus === 'Missed'
  ).length;

  const filteredBilling = params.billing.filter(
    (b) => !b.archived && b.status !== 'Void' && matchBranch(b.branchId)
  );
  const clientBills = filteredBilling.filter((b) => b.type === 'Client Invoice');
  const payrollBills = filteredBilling.filter((b) => b.type === 'Payroll');

  const contractBillingTotal = roundCurrency(
    clientBills.reduce((acc, b) => acc + b.payable, 0)
  );
  const contractBillingOutstanding = roundCurrency(
    clientBills.reduce((acc, b) => acc + b.outstanding, 0)
  );
  const payrollTotal = roundCurrency(
    payrollBills.reduce((acc, b) => acc + b.payable, 0)
  );

  return {
    occupiedPosts,
    totalActivePosts,
    occupancyRate,
    unfilledShifts,
    totalScheduledShifts: activeRoster.length,
    attendanceCount,
    approvedAttendanceCount,
    pendingApprovalCount,
    missedCheckpoints,
    contractBillingTotal,
    contractBillingOutstanding,
    payrollTotal,
    openIncidents: params.openIncidentsCount,
  };
}
