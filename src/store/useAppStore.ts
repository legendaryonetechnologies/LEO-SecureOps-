import { create } from 'zustand';
import { createSeedData, SCHEMA_VERSION } from '../data/seedData';
import { ROLE_META } from '../data/permissions';
import type {
  ActivityEntry,
  AppDataSnapshot,
  AppNotification,
  ApprovalStatus,
  AttendanceLog,
  BillingRecord,
  BillingStatus,
  Branch,
  BusinessSettings,
  ClientSite,
  Guard,
  Incident,
  IncidentStatus,
  ModuleKey,
  PaymentRecord,
  RosterEntry,
  UserRole,
} from '../types/models';
import {
  calculateBillingTotals,
  calculateWorkedHours,
  findRosterConflict,
  splitRegularOvertime,
} from '../utils/calculations';
import { makeId, roundCurrency, todayISO } from '../utils/format';

const STORAGE_KEY = 'leo_secureops_data_v1';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'warning' | 'info';
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function loadInitialSnapshot(): AppDataSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataSnapshot;
      if (parsed && parsed.schemaVersion === SCHEMA_VERSION && Array.isArray(parsed.sites)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to clean seed if storage is corrupted
  }
  const seed = createSeedData();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
  return seed;
}

function persistSnapshot(snapshot: AppDataSnapshot): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

function formatRef(prefix: string, counter: number, isGuard = false): string {
  if (isGuard) return `${prefix}-${String(counter).padStart(3, '0')}`;
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(counter).padStart(3, '0')}`;
}

function buildActivity(
  settings: BusinessSettings,
  module: ModuleKey,
  entityType: string,
  entityId: string,
  entityRef: string,
  action: string,
  summary: string
): ActivityEntry {
  return {
    id: makeId('act'),
    timestamp: new Date().toISOString(),
    actorRole: settings.activeRole,
    actorName: settings.activeUserAlias,
    module,
    entityType,
    entityId,
    entityRef,
    action,
    summary,
  };
}

function toSnapshot(state: AppStore): AppDataSnapshot {
  return {
    schemaVersion: SCHEMA_VERSION,
    branches: state.branches,
    sites: state.sites,
    guards: state.guards,
    roster: state.roster,
    attendance: state.attendance,
    incidents: state.incidents,
    billing: state.billing,
    activity: state.activity,
    notifications: state.notifications,
    settings: state.settings,
    counters: state.counters,
  };
}

export interface AppStore extends AppDataSnapshot {
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Settings & Role
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  switchRole: (role: UserRole) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setSelectedBranch: (branchId: string) => void;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult<Branch>;

  // Sites CRUD
  addSite: (input: Omit<ClientSite, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult<ClientSite>;
  updateSite: (id: string, patch: Partial<ClientSite>) => ActionResult<ClientSite>;
  archiveSite: (id: string, archive: boolean) => ActionResult;
  duplicateSite: (id: string) => ActionResult<ClientSite>;

  // Guards CRUD
  addGuard: (input: Omit<Guard, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult<Guard>;
  updateGuard: (id: string, patch: Partial<Guard>) => ActionResult<Guard>;
  archiveGuard: (id: string, archive: boolean) => ActionResult;

  // Roster CRUD + conflict checks
  addRoster: (input: Omit<RosterEntry, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult<RosterEntry>;
  updateRoster: (id: string, patch: Partial<RosterEntry>) => ActionResult<RosterEntry>;
  archiveRoster: (id: string, archive: boolean) => ActionResult;
  bulkUpdateRosterStatus: (ids: string[], status: RosterEntry['status']) => ActionResult;

  // Attendance & Patrol Logs + Supervisor Approval
  addAttendance: (input: Omit<AttendanceLog, 'id' | 'refId' | 'workedHours' | 'createdAt' | 'updatedAt'>) => ActionResult<AttendanceLog>;
  updateAttendance: (id: string, patch: Partial<AttendanceLog>) => ActionResult<AttendanceLog>;
  approveAttendance: (id: string, status: ApprovalStatus, note?: string) => ActionResult;
  bulkApproveAttendance: (ids: string[], status: ApprovalStatus) => ActionResult;
  archiveAttendance: (id: string, archive: boolean) => ActionResult;

  // Incidents CRUD & workflow
  addIncident: (input: Omit<Incident, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult<Incident>;
  updateIncident: (id: string, patch: Partial<Incident>) => ActionResult<Incident>;
  transitionIncidentStatus: (id: string, status: IncidentStatus, resolution?: string) => ActionResult;
  archiveIncident: (id: string, archive: boolean) => ActionResult;

  // Billing & Payroll
  generatePayrollFromAttendance: (params: {
    guardId: string;
    periodStart: string;
    periodEnd: string;
    invoicePeriodLabel: string;
    attendanceIds?: string[];
  }) => ActionResult<BillingRecord>;
  generateInvoiceFromSite: (params: {
    siteId: string;
    periodStart: string;
    periodEnd: string;
    invoicePeriodLabel: string;
    attendanceIds?: string[];
    overrideHours?: number;
    discount?: number;
    taxPercent?: number;
  }) => ActionResult<BillingRecord>;
  addBillingRecord: (input: Omit<BillingRecord, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult<BillingRecord>;
  updateBillingStatus: (id: string, status: BillingStatus, reason?: string) => ActionResult;
  recordPayment: (billingId: string, payment: Omit<PaymentRecord, 'id' | 'recordedBy'>) => ActionResult;

  // Data Management
  exportSnapshotJSON: () => string;
  importSnapshotJSON: (jsonText: string) => ActionResult;
  resetDemoData: () => void;
}

const initial = loadInitialSnapshot();

export const useAppStore = create<AppStore>((set, get) => ({
  ...initial,
  toasts: [],

  pushToast: (toast) => {
    const id = makeId('tst');
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  updateSettings: (patch) => {
    set((s) => {
      const settings = { ...s.settings, ...patch };
      const next = {
        ...s,
        settings,
        activity: [
          buildActivity(settings, 'settings', 'Settings', 'settings', 'SETTINGS', 'updated', 'Updated business/system settings.'),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
  },

  switchRole: (role) => {
    set((s) => {
      const meta = ROLE_META[role];
      const settings: BusinessSettings = {
        ...s.settings,
        activeRole: role,
        activeUserAlias: meta.defaultAlias,
      };
      const next = {
        ...s,
        settings,
        activity: [
          buildActivity(settings, 'settings', 'Role', role, meta.shortLabel.toUpperCase(), 'role_switched', `Switched simulated demo role to ${meta.label}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    get().pushToast({
      title: `Demo role: ${ROLE_META[role].label}`,
      description: 'Simulated frontend permissions updated.',
      variant: 'info',
    });
  },

  setTheme: (theme) => {
    set((s) => {
      const next = { ...s, settings: { ...s.settings, theme } };
      persistSnapshot(toSnapshot(next));
      return next;
    });
  },

  setSelectedBranch: (branchId) => {
    set((s) => {
      const next = { ...s, settings: { ...s.settings, selectedBranchId: branchId } };
      persistSnapshot(toSnapshot(next));
      return next;
    });
  },

  markAllNotificationsRead: () => {
    set((s) => {
      const next = { ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) };
      persistSnapshot(toSnapshot(next));
      return next;
    });
  },

  markNotificationRead: (id) => {
    set((s) => {
      const next = {
        ...s,
        notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
  },

  addBranch: (input) => {
    const state = get();
    if (!input.code.trim() || !input.name.trim()) {
      return { ok: false, error: 'Branch code and name are required.' };
    }
    if (state.branches.some((b) => b.code.toLowerCase() === input.code.trim().toLowerCase())) {
      return { ok: false, error: 'Branch code must be unique.' };
    }
    const created: Branch = { ...input, id: makeId('br'), code: input.code.trim().toUpperCase() };
    set((s) => {
      const next = {
        ...s,
        branches: [...s.branches, created],
        activity: [
          buildActivity(s.settings, 'settings', 'Branch', created.id, created.code, 'created', `Added branch ${created.name}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: created };
  },

  // --- SITES ---
  addSite: (input) => {
    if (!input.clientName.trim() || !input.siteName.trim()) {
      return { ok: false, error: 'Client name and site name are required.' };
    }
    if (input.postCount < 1) {
      return { ok: false, error: 'Post count must be at least 1.' };
    }
    if (input.contractRatePerHour < 0) {
      return { ok: false, error: 'Contract rate cannot be negative.' };
    }
    const now = new Date().toISOString();
    const state = get();
    const counter = (state.counters.site ?? 0) + 1;
    const refId = formatRef(state.settings.refPrefixes.site, counter);
    const created: ClientSite = {
      ...input,
      id: makeId('site'),
      refId,
      postLabels: input.postLabels.length > 0 ? input.postLabels : Array.from({ length: input.postCount }, (_, i) => `Post ${i + 1}`),
      createdAt: now,
      updatedAt: now,
    };
    set((s) => {
      const next = {
        ...s,
        sites: [created, ...s.sites],
        counters: { ...s.counters, site: counter },
        activity: [
          buildActivity(s.settings, 'clients', 'ClientSite', created.id, created.refId, 'created', `Created site contract ${created.clientName} — ${created.siteName} (${created.postCount} posts).`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: created };
  },

  updateSite: (id, patch) => {
    const existing = get().sites.find((s) => s.id === id);
    if (!existing) return { ok: false, error: 'Site not found.' };
    if (patch.postCount !== undefined && patch.postCount < 1) {
      return { ok: false, error: 'Post count must be at least 1.' };
    }
    const updated: ClientSite = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    set((s) => {
      const next = {
        ...s,
        sites: s.sites.map((x) => (x.id === id ? updated : x)),
        activity: [
          buildActivity(s.settings, 'clients', 'ClientSite', updated.id, updated.refId, 'updated', `Updated site ${updated.siteName}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: updated };
  },

  archiveSite: (id, archive) => {
    const existing = get().sites.find((s) => s.id === id);
    if (!existing) return { ok: false, error: 'Site not found.' };
    set((s) => {
      const next = {
        ...s,
        sites: s.sites.map((x) =>
          x.id === id
            ? { ...x, archived: archive, status: archive ? ('Archived' as const) : ('Active' as const), updatedAt: new Date().toISOString() }
            : x
        ),
        activity: [
          buildActivity(s.settings, 'clients', 'ClientSite', existing.id, existing.refId, archive ? 'archived' : 'restored', `${archive ? 'Archived' : 'Restored'} site ${existing.siteName}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  duplicateSite: (id) => {
    const existing = get().sites.find((s) => s.id === id);
    if (!existing) return { ok: false, error: 'Site not found.' };
    const { id: _id, refId: _ref, createdAt: _c, updatedAt: _u, archived: _a, ...rest } = existing;
    return get().addSite({ ...rest, siteName: `${existing.siteName} (Copy)`, status: 'Onboarding' });
  },

  // --- GUARDS ---
  addGuard: (input) => {
    if (!input.alias.trim() || !input.employeeCode.trim()) {
      return { ok: false, error: 'Guard alias and employee code are required.' };
    }
    if (get().guards.some((g) => g.employeeCode.toLowerCase() === input.employeeCode.trim().toLowerCase())) {
      return { ok: false, error: `Employee code "${input.employeeCode}" already exists.` };
    }
    const now = new Date().toISOString();
    const state = get();
    const counter = (state.counters.guard ?? 100) + 1;
    const refId = formatRef(state.settings.refPrefixes.guard, counter, true);
    const created: Guard = {
      ...input,
      id: makeId('grd'),
      refId,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => {
      const next = {
        ...s,
        guards: [created, ...s.guards],
        counters: { ...s.counters, guard: counter },
        activity: [
          buildActivity(s.settings, 'guards', 'Guard', created.id, created.refId, 'created', `Added guard profile ${created.alias} (${created.employeeCode}).`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: created };
  },

  updateGuard: (id, patch) => {
    const existing = get().guards.find((g) => g.id === id);
    if (!existing) return { ok: false, error: 'Guard not found.' };
    if (
      patch.employeeCode &&
      patch.employeeCode.toLowerCase() !== existing.employeeCode.toLowerCase() &&
      get().guards.some((g) => g.id !== id && g.employeeCode.toLowerCase() === patch.employeeCode!.toLowerCase())
    ) {
      return { ok: false, error: `Employee code "${patch.employeeCode}" is already used.` };
    }
    const updated: Guard = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    set((s) => {
      const next = {
        ...s,
        guards: s.guards.map((x) => (x.id === id ? updated : x)),
        activity: [
          buildActivity(s.settings, 'guards', 'Guard', updated.id, updated.refId, 'updated', `Updated guard ${updated.alias}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: updated };
  },

  archiveGuard: (id, archive) => {
    const existing = get().guards.find((g) => g.id === id);
    if (!existing) return { ok: false, error: 'Guard not found.' };
    set((s) => {
      const next = {
        ...s,
        guards: s.guards.map((x) =>
          x.id === id
            ? { ...x, archived: archive, status: archive ? ('Archived' as const) : ('Active' as const), updatedAt: new Date().toISOString() }
            : x
        ),
        activity: [
          buildActivity(s.settings, 'guards', 'Guard', existing.id, existing.refId, archive ? 'archived' : 'restored', `${archive ? 'Archived' : 'Restored'} guard ${existing.alias}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  // --- ROSTER ---
  addRoster: (input) => {
    const state = get();
    const effectiveGuard = input.replacementGuardId ?? input.guardId;
    if (effectiveGuard && input.status !== 'Cancelled' && input.status !== 'Unfilled') {
      const conflict = findRosterConflict(state.roster, {
        guardId: effectiveGuard,
        date: input.date,
        shift: input.shift,
      });
      if (conflict) {
        const g = state.guards.find((x) => x.id === effectiveGuard);
        const s = state.sites.find((x) => x.id === conflict.siteId);
        return {
          ok: false,
          error: `Overlap conflict: ${g?.alias ?? 'Guard'} is already assigned to ${conflict.shift} shift at ${s?.siteName ?? 'another site'} (${conflict.refId}) on ${input.date}.`,
        };
      }
    }
    const now = new Date().toISOString();
    const counter = (state.counters.roster ?? 0) + 1;
    const refId = formatRef(state.settings.refPrefixes.roster, counter);
    const finalStatus: RosterEntry['status'] = !effectiveGuard && input.status !== 'Cancelled' ? 'Unfilled' : input.status;
    const created: RosterEntry = {
      ...input,
      id: makeId('rst'),
      refId,
      status: finalStatus,
      createdAt: now,
      updatedAt: now,
    };
    const site = state.sites.find((s) => s.id === created.siteId);
    set((s) => {
      const next = {
        ...s,
        roster: [created, ...s.roster],
        counters: { ...s.counters, roster: counter },
        activity: [
          buildActivity(s.settings, 'roster', 'RosterEntry', created.id, created.refId, 'created', `Scheduled ${created.shift} shift at ${site?.siteName ?? 'Site'} (${created.postLabel}) on ${created.date} [${created.status}].`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: created };
  },

  updateRoster: (id, patch) => {
    const state = get();
    const existing = state.roster.find((r) => r.id === id);
    if (!existing) return { ok: false, error: 'Roster entry not found.' };
    const merged: RosterEntry = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    const effectiveGuard = merged.replacementGuardId ?? merged.guardId;
    if (effectiveGuard && merged.status !== 'Cancelled' && merged.status !== 'Unfilled') {
      const conflict = findRosterConflict(state.roster, {
        id,
        guardId: effectiveGuard,
        date: merged.date,
        shift: merged.shift,
      });
      if (conflict) {
        const g = state.guards.find((x) => x.id === effectiveGuard);
        const s = state.sites.find((x) => x.id === conflict.siteId);
        return {
          ok: false,
          error: `Overlap conflict: ${g?.alias ?? 'Guard'} already has ${conflict.shift} shift at ${s?.siteName ?? 'another site'} (${conflict.refId}).`,
        };
      }
    }
    if (!effectiveGuard && merged.status !== 'Cancelled') {
      merged.status = 'Unfilled';
    } else if (merged.replacementGuardId && merged.status === 'Scheduled') {
      merged.status = 'Reassigned';
    }
    set((s) => {
      const next = {
        ...s,
        roster: s.roster.map((x) => (x.id === id ? merged : x)),
        activity: [
          buildActivity(s.settings, 'roster', 'RosterEntry', merged.id, merged.refId, 'updated', `Updated roster entry ${merged.refId} (${merged.status}).`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: merged };
  },

  archiveRoster: (id, archive) => {
    const existing = get().roster.find((r) => r.id === id);
    if (!existing) return { ok: false, error: 'Roster entry not found.' };
    set((s) => {
      const next = {
        ...s,
        roster: s.roster.map((x) => (x.id === id ? { ...x, archived: archive, updatedAt: new Date().toISOString() } : x)),
        activity: [
          buildActivity(s.settings, 'roster', 'RosterEntry', existing.id, existing.refId, archive ? 'archived' : 'restored', `${archive ? 'Archived' : 'Restored'} shift ${existing.refId}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  bulkUpdateRosterStatus: (ids, status) => {
    set((s) => {
      const next = {
        ...s,
        roster: s.roster.map((r) =>
          ids.includes(r.id) ? { ...r, status, updatedAt: new Date().toISOString() } : r
        ),
        activity: [
          buildActivity(s.settings, 'roster', 'RosterEntry', ids[0] ?? 'bulk', `BULK-${ids.length}`, 'bulk_status', `Updated ${ids.length} roster shift(s) to ${status}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  // --- ATTENDANCE ---
  addAttendance: (input) => {
    if (!input.guardId || !input.siteId || !input.checkInTime || !input.checkOutTime) {
      return { ok: false, error: 'Guard, site, check-in, and check-out times are required.' };
    }
    const workedHours = calculateWorkedHours(input.checkInTime, input.checkOutTime);
    const now = new Date().toISOString();
    const state = get();
    const counter = (state.counters.attendance ?? 0) + 1;
    const refId = formatRef(state.settings.refPrefixes.attendance, counter);
    const created: AttendanceLog = {
      ...input,
      id: makeId('att'),
      refId,
      workedHours,
      createdAt: now,
      updatedAt: now,
    };
    const guard = state.guards.find((g) => g.id === created.guardId);
    set((s) => {
      const updatedRoster = created.rosterId
        ? s.roster.map((r) =>
            r.id === created.rosterId ? { ...r, status: 'Completed' as const, updatedAt: now } : r
          )
        : s.roster;
      const next = {
        ...s,
        attendance: [created, ...s.attendance],
        roster: updatedRoster,
        counters: { ...s.counters, attendance: counter },
        activity: [
          buildActivity(s.settings, 'attendance', 'AttendanceLog', created.id, created.refId, 'created', `Logged ${workedHours}h attendance for ${guard?.alias ?? 'Guard'} (${created.checkpointStatus}).`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: created };
  },

  updateAttendance: (id, patch) => {
    const existing = get().attendance.find((a) => a.id === id);
    if (!existing) return { ok: false, error: 'Attendance log not found.' };
    const checkIn = patch.checkInTime ?? existing.checkInTime;
    const checkOut = patch.checkOutTime ?? existing.checkOutTime;
    const workedHours = calculateWorkedHours(checkIn, checkOut);
    const updated: AttendanceLog = {
      ...existing,
      ...patch,
      workedHours,
      updatedAt: new Date().toISOString(),
    };
    set((s) => {
      const next = {
        ...s,
        attendance: s.attendance.map((x) => (x.id === id ? updated : x)),
        activity: [
          buildActivity(s.settings, 'attendance', 'AttendanceLog', updated.id, updated.refId, 'updated', `Updated attendance log ${updated.refId}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: updated };
  },

  approveAttendance: (id, status, note) => {
    const existing = get().attendance.find((a) => a.id === id);
    if (!existing) return { ok: false, error: 'Attendance log not found.' };
    if (existing.billedPayrollId && status === 'Rejected') {
      return { ok: false, error: 'Cannot reject a log already linked to posted payroll.' };
    }
    const now = new Date().toISOString();
    set((s) => {
      const next = {
        ...s,
        attendance: s.attendance.map((x) =>
          x.id === id
            ? {
                ...x,
                supervisorApproval: status,
                approvedBy: s.settings.activeUserAlias,
                approvedAt: now,
                incidentNote: note !== undefined ? note : x.incidentNote,
                updatedAt: now,
              }
            : x
        ),
        activity: [
          buildActivity(s.settings, 'attendance', 'AttendanceLog', existing.id, existing.refId, `approval_${status.toLowerCase()}`, `Marked attendance ${existing.refId} as ${status}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  bulkApproveAttendance: (ids, status) => {
    const now = new Date().toISOString();
    set((s) => {
      const next = {
        ...s,
        attendance: s.attendance.map((a) =>
          ids.includes(a.id)
            ? { ...a, supervisorApproval: status, approvedBy: s.settings.activeUserAlias, approvedAt: now, updatedAt: now }
            : a
        ),
        activity: [
          buildActivity(s.settings, 'attendance', 'AttendanceLog', ids[0] ?? 'bulk', `BULK-${ids.length}`, 'bulk_approval', `Marked ${ids.length} attendance log(s) as ${status}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  archiveAttendance: (id, archive) => {
    const existing = get().attendance.find((a) => a.id === id);
    if (!existing) return { ok: false, error: 'Attendance log not found.' };
    set((s) => {
      const next = {
        ...s,
        attendance: s.attendance.map((x) => (x.id === id ? { ...x, archived: archive, updatedAt: new Date().toISOString() } : x)),
        activity: [
          buildActivity(s.settings, 'attendance', 'AttendanceLog', existing.id, existing.refId, archive ? 'archived' : 'restored', `${archive ? 'Archived' : 'Restored'} attendance ${existing.refId}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  // --- INCIDENTS ---
  addIncident: (input) => {
    if (!input.siteId || !input.description.trim()) {
      return { ok: false, error: 'Site and incident description are required.' };
    }
    const now = new Date().toISOString();
    const state = get();
    const counter = (state.counters.incident ?? 0) + 1;
    const refId = formatRef(state.settings.refPrefixes.incident, counter);
    const created: Incident = {
      ...input,
      id: makeId('inc'),
      refId,
      createdAt: now,
      updatedAt: now,
    };
    const site = state.sites.find((s) => s.id === created.siteId);
    set((s) => {
      const next = {
        ...s,
        incidents: [created, ...s.incidents],
        counters: { ...s.counters, incident: counter },
        activity: [
          buildActivity(s.settings, 'incidents', 'Incident', created.id, created.refId, 'created', `Recorded ${created.priority} incident (${created.category}) at ${site?.siteName ?? 'Site'}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: created };
  },

  updateIncident: (id, patch) => {
    const existing = get().incidents.find((i) => i.id === id);
    if (!existing) return { ok: false, error: 'Incident not found.' };
    const updated: Incident = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    set((s) => {
      const next = {
        ...s,
        incidents: s.incidents.map((x) => (x.id === id ? updated : x)),
        activity: [
          buildActivity(s.settings, 'incidents', 'Incident', updated.id, updated.refId, 'updated', `Updated incident ${updated.refId}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: updated };
  },

  transitionIncidentStatus: (id, status, resolution) => {
    const existing = get().incidents.find((i) => i.id === id);
    if (!existing) return { ok: false, error: 'Incident not found.' };
    const updated: Incident = {
      ...existing,
      status,
      resolution: resolution !== undefined ? resolution : existing.resolution,
      updatedAt: new Date().toISOString(),
    };
    set((s) => {
      const next = {
        ...s,
        incidents: s.incidents.map((x) => (x.id === id ? updated : x)),
        activity: [
          buildActivity(s.settings, 'incidents', 'Incident', updated.id, updated.refId, `status_${status.toLowerCase()}`, `Moved incident ${updated.refId} to ${status}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  archiveIncident: (id, archive) => {
    const existing = get().incidents.find((i) => i.id === id);
    if (!existing) return { ok: false, error: 'Incident not found.' };
    set((s) => {
      const next = {
        ...s,
        incidents: s.incidents.map((x) => (x.id === id ? { ...x, archived: archive, updatedAt: new Date().toISOString() } : x)),
        activity: [
          buildActivity(s.settings, 'incidents', 'Incident', existing.id, existing.refId, archive ? 'archived' : 'restored', `${archive ? 'Archived' : 'Restored'} incident ${existing.refId}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  // --- BILLING & PAYROLL ---
  generatePayrollFromAttendance: ({ guardId, periodStart, periodEnd, invoicePeriodLabel, attendanceIds }) => {
    const state = get();
    const guard = state.guards.find((g) => g.id === guardId);
    if (!guard) return { ok: false, error: 'Selected guard not found.' };

    const eligible = state.attendance.filter((a) => {
      if (a.archived || a.guardId !== guardId || a.supervisorApproval !== 'Approved') return false;
      if (a.billedPayrollId) return false;
      if (attendanceIds && attendanceIds.length > 0) return attendanceIds.includes(a.id);
      return a.date >= periodStart && a.date <= periodEnd;
    });

    if (eligible.length === 0) {
      return { ok: false, error: 'No unbilled approved attendance logs found for this guard in the selected period.' };
    }

    const threshold = state.settings.overtimeThresholdHours;
    const mult = state.settings.overtimeMultiplier;
    let regularHours = 0;
    let overtimeHours = 0;
    for (const log of eligible) {
      const split = splitRegularOvertime(log.workedHours, threshold);
      regularHours = roundCurrency(regularHours + split.regular);
      overtimeHours = roundCurrency(overtimeHours + split.overtime);
    }

    const totals = calculateBillingTotals({
      regularHours,
      overtimeHours,
      rate: guard.baseHourlyRate,
      overtimeMultiplier: mult,
      discount: 0,
      taxPercent: 0,
      paid: 0,
    });

    const counter = (state.counters.payroll ?? 0) + 1;
    const refId = formatRef(state.settings.refPrefixes.payroll, counter);
    const now = new Date().toISOString();
    const created: BillingRecord = {
      id: makeId('bil_p'),
      refId,
      type: 'Payroll',
      branchId: guard.branchId,
      guardId: guard.id,
      siteId: eligible[0].siteId,
      partyNameSnapshot: `${guard.alias} (${guard.employeeCode})`,
      periodStart,
      periodEnd,
      invoicePeriodLabel: invoicePeriodLabel || `${periodStart} to ${periodEnd}`,
      approvedHours: roundCurrency(regularHours + overtimeHours),
      regularHours,
      overtimeHours,
      rate: guard.baseHourlyRate,
      overtimePolicyLabel: `${mult}× after ${threshold}h/shift (Demo)`,
      lineItems: [
        {
          id: makeId('li'),
          description: `Approved duty logs (${eligible.length} shift${eligible.length > 1 ? 's' : ''})`,
          sourceAttendanceIds: eligible.map((e) => e.id),
          regularHours,
          overtimeHours,
          rate: guard.baseHourlyRate,
          overtimeRate: totals.overtimeRate,
          amount: totals.subtotal,
        },
      ],
      subtotal: totals.subtotal,
      discount: 0,
      taxPercent: 0,
      taxAmount: 0,
      payable: totals.payable,
      paid: 0,
      outstanding: totals.outstanding,
      payments: [],
      status: 'Draft',
      createdAt: now,
      updatedAt: now,
    };

    const usedIds = new Set(eligible.map((e) => e.id));
    set((s) => {
      const next = {
        ...s,
        billing: [created, ...s.billing],
        attendance: s.attendance.map((a) => (usedIds.has(a.id) ? { ...a, billedPayrollId: created.id } : a)),
        counters: { ...s.counters, payroll: counter },
        activity: [
          buildActivity(s.settings, 'billing', 'BillingRecord', created.id, created.refId, 'generated_payroll', `Generated payroll draft ${created.refId} for ${guard.alias} (${created.approvedHours}h = ₹${created.payable}).`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });

    return { ok: true, data: created };
  },

  generateInvoiceFromSite: ({
    siteId,
    periodStart,
    periodEnd,
    invoicePeriodLabel,
    attendanceIds,
    overrideHours,
    discount = 0,
    taxPercent,
  }) => {
    const state = get();
    const site = state.sites.find((s) => s.id === siteId);
    if (!site) return { ok: false, error: 'Selected client site not found.' };

    const eligible = state.attendance.filter((a) => {
      if (a.archived || a.siteId !== siteId || a.supervisorApproval !== 'Approved') return false;
      if (a.billedInvoiceId) return false;
      if (attendanceIds && attendanceIds.length > 0) return attendanceIds.includes(a.id);
      return a.date >= periodStart && a.date <= periodEnd;
    });

    const threshold = state.settings.overtimeThresholdHours;
    const mult = state.settings.overtimeMultiplier;
    let regularHours = 0;
    let overtimeHours = 0;

    if (eligible.length > 0) {
      for (const log of eligible) {
        const split = splitRegularOvertime(log.workedHours, threshold);
        regularHours = roundCurrency(regularHours + split.regular);
        overtimeHours = roundCurrency(overtimeHours + split.overtime);
      }
    } else if (overrideHours && overrideHours > 0) {
      regularHours = overrideHours;
    } else {
      return {
        ok: false,
        error: 'No unbilled approved attendance logs found for this site/period. Approve logs first or enter manual contracted hours.',
      };
    }

    const appliedTax = taxPercent ?? state.settings.defaultGstPercent;
    const totals = calculateBillingTotals({
      regularHours,
      overtimeHours,
      rate: site.contractRatePerHour,
      overtimeMultiplier: mult,
      discount,
      taxPercent: appliedTax,
      paid: 0,
    });

    const counter = (state.counters.invoice ?? 0) + 1;
    const refId = formatRef(state.settings.refPrefixes.invoice, counter);
    const now = new Date().toISOString();
    const created: BillingRecord = {
      id: makeId('bil_i'),
      refId,
      type: 'Client Invoice',
      branchId: site.branchId,
      guardId: null,
      siteId: site.id,
      partyNameSnapshot: `${site.clientName} — ${site.siteName}`,
      periodStart,
      periodEnd,
      invoicePeriodLabel: invoicePeriodLabel || `${periodStart} to ${periodEnd}`,
      approvedHours: roundCurrency(regularHours + overtimeHours),
      regularHours,
      overtimeHours,
      rate: site.contractRatePerHour,
      overtimePolicyLabel: `${mult}× after ${threshold}h/shift (Demo GST ${appliedTax}%)`,
      lineItems: [
        {
          id: makeId('li'),
          description:
            eligible.length > 0
              ? `Approved site guard hours (${eligible.length} shift${eligible.length > 1 ? 's' : ''})`
              : `Contracted staffing hours (manual demo entry)`,
          sourceAttendanceIds: eligible.map((e) => e.id),
          regularHours,
          overtimeHours,
          rate: site.contractRatePerHour,
          overtimeRate: totals.overtimeRate,
          amount: totals.subtotal,
        },
      ],
      subtotal: totals.subtotal,
      discount,
      taxPercent: appliedTax,
      taxAmount: totals.taxAmount,
      payable: totals.payable,
      paid: 0,
      outstanding: totals.outstanding,
      payments: [],
      status: 'Draft',
      createdAt: now,
      updatedAt: now,
    };

    const usedIds = new Set(eligible.map((e) => e.id));
    set((s) => {
      const next = {
        ...s,
        billing: [created, ...s.billing],
        attendance:
          usedIds.size > 0
            ? s.attendance.map((a) => (usedIds.has(a.id) ? { ...a, billedInvoiceId: created.id } : a))
            : s.attendance,
        counters: { ...s.counters, invoice: counter },
        activity: [
          buildActivity(s.settings, 'billing', 'BillingRecord', created.id, created.refId, 'generated_invoice', `Generated client invoice draft ${created.refId} for ${site.clientName} (₹${created.payable}).`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });

    return { ok: true, data: created };
  },

  addBillingRecord: (input) => {
    const state = get();
    const isPayroll = input.type === 'Payroll';
    const counterKey = isPayroll ? 'payroll' : 'invoice';
    const counter = (state.counters[counterKey] ?? 0) + 1;
    const prefix = isPayroll ? state.settings.refPrefixes.payroll : state.settings.refPrefixes.invoice;
    const now = new Date().toISOString();
    const created: BillingRecord = {
      ...input,
      id: makeId(isPayroll ? 'bil_p' : 'bil_i'),
      refId: formatRef(prefix, counter),
      createdAt: now,
      updatedAt: now,
    };
    set((s) => {
      const next = {
        ...s,
        billing: [created, ...s.billing],
        counters: { ...s.counters, [counterKey]: counter },
        activity: [
          buildActivity(s.settings, 'billing', 'BillingRecord', created.id, created.refId, 'created', `Created ${created.type} ${created.refId}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true, data: created };
  },

  updateBillingStatus: (id, status, reason) => {
    const existing = get().billing.find((b) => b.id === id);
    if (!existing) return { ok: false, error: 'Billing record not found.' };
    if (existing.status === 'Void') {
      return { ok: false, error: 'Voided records are locked and cannot be modified.' };
    }
    const now = new Date().toISOString();
    set((s) => {
      // If voiding, release linked attendance logs so they can be re-billed cleanly
      const updatedAttendance =
        status === 'Void'
          ? s.attendance.map((a) => ({
              ...a,
              billedPayrollId: a.billedPayrollId === id ? null : a.billedPayrollId,
              billedInvoiceId: a.billedInvoiceId === id ? null : a.billedInvoiceId,
            }))
          : s.attendance;

      const next = {
        ...s,
        billing: s.billing.map((b) =>
          b.id === id
            ? {
                ...b,
                status,
                postedAt: status === 'Posted' && !b.postedAt ? now : b.postedAt,
                voidReason: reason ?? b.voidReason,
                updatedAt: now,
              }
            : b
        ),
        attendance: updatedAttendance,
        activity: [
          buildActivity(s.settings, 'billing', 'BillingRecord', existing.id, existing.refId, `status_${status.toLowerCase()}`, `Changed ${existing.refId} status to ${status}${reason ? `: ${reason}` : ''}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  recordPayment: (billingId, payment) => {
    const existing = get().billing.find((b) => b.id === billingId);
    if (!existing) return { ok: false, error: 'Billing record not found.' };
    if (existing.status === 'Void') return { ok: false, error: 'Cannot record payment on a voided record.' };
    if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
    if (payment.amount > existing.outstanding + 0.01) {
      return { ok: false, error: `Amount exceeds outstanding balance of ₹${existing.outstanding.toFixed(2)}.` };
    }

    const newPayment: PaymentRecord = {
      ...payment,
      id: makeId('pmt'),
      recordedBy: get().settings.activeUserAlias,
    };
    const newPaid = roundCurrency(existing.paid + payment.amount);
    const newOutstanding = roundCurrency(Math.max(0, existing.payable - newPaid));
    const newStatus: BillingStatus = newOutstanding <= 0.01 ? 'Paid' : 'Partially Paid';
    const now = new Date().toISOString();

    set((s) => {
      const next = {
        ...s,
        billing: s.billing.map((b) =>
          b.id === billingId
            ? {
                ...b,
                paid: newPaid,
                outstanding: newOutstanding,
                status: newStatus,
                postedAt: b.postedAt ?? now,
                payments: [...b.payments, newPayment],
                updatedAt: now,
              }
            : b
        ),
        activity: [
          buildActivity(s.settings, 'billing', 'BillingRecord', existing.id, existing.refId, 'payment_recorded', `Recorded demo payment ₹${payment.amount} (${payment.method}) on ${existing.refId}.`),
          ...s.activity.slice(0, 199),
        ],
      };
      persistSnapshot(toSnapshot(next));
      return next;
    });
    return { ok: true };
  },

  // --- DATA MANAGEMENT ---
  exportSnapshotJSON: () => {
    const snap = toSnapshot(get());
    return JSON.stringify(snap, null, 2);
  },

  importSnapshotJSON: (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<AppDataSnapshot>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !Array.isArray(parsed.sites) ||
        !Array.isArray(parsed.guards) ||
        !Array.isArray(parsed.roster) ||
        !Array.isArray(parsed.attendance) ||
        !Array.isArray(parsed.incidents) ||
        !Array.isArray(parsed.billing) ||
        !parsed.settings
      ) {
        return { ok: false, error: 'Invalid backup file schema. Expected LEO SecureOps JSON snapshot.' };
      }
      const nextSnapshot: AppDataSnapshot = {
        schemaVersion: SCHEMA_VERSION,
        branches: Array.isArray(parsed.branches) ? parsed.branches : createSeedData().branches,
        sites: parsed.sites,
        guards: parsed.guards,
        roster: parsed.roster,
        attendance: parsed.attendance,
        incidents: parsed.incidents,
        billing: parsed.billing,
        activity: Array.isArray(parsed.activity) ? parsed.activity : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        settings: { ...createSeedData().settings, ...parsed.settings },
        counters: parsed.counters ?? createSeedData().counters,
      };
      persistSnapshot(nextSnapshot);
      set(() => ({ ...nextSnapshot }));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Failed to parse JSON backup.' };
    }
  },

  resetDemoData: () => {
    const fresh = createSeedData();
    persistSnapshot(fresh);
    set(() => ({ ...fresh }));
    get().pushToast({
      title: 'Demo data restored',
      description: `Reset on ${todayISO()} with interconnected Tamil Nadu sample records.`,
      variant: 'success',
    });
  },
}));
