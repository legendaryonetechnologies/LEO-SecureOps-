import type { ModuleKey, PermissionAction, RolePermissions, UserRole } from '../types/models';

export const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; description: string; defaultAlias: string }
> = {
  agency_owner: {
    label: 'Agency Owner',
    shortLabel: 'Owner',
    description: 'Full demo access across operations, billing, approvals, settings, and exports.',
    defaultAlias: 'Karthik Sundaram (Owner)',
  },
  scheduler: {
    label: 'Scheduler',
    shortLabel: 'Scheduler',
    description: 'Manages client site requirements, guard directory, duty roster, and shift assignments.',
    defaultAlias: 'Meena Rajagopal (Scheduler)',
  },
  site_supervisor: {
    label: 'Site Supervisor',
    shortLabel: 'Supervisor',
    description: 'Logs and approves attendance, patrol checkpoints, and incident follow-ups.',
    defaultAlias: 'Senthil Murugan (Supervisor)',
  },
  guard: {
    label: 'Guard',
    shortLabel: 'Guard',
    description: 'View-only roster access plus manual demo check-in/patrol log and incident reporting.',
    defaultAlias: 'Arun Prakash (Guard)',
  },
  payroll_clerk: {
    label: 'Payroll Clerk',
    shortLabel: 'Payroll',
    description: 'Reads approved attendance, generates payroll/client billing, records demo payments, and exports reports.',
    defaultAlias: 'Deepa Lakshmi (Payroll)',
  },
};

const ALL: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'archive', 'export'];

export const ROLE_PERMISSIONS: RolePermissions = {
  agency_owner: {
    dashboard: ['view', 'export'],
    clients: ALL,
    guards: ALL,
    roster: ALL,
    attendance: ALL,
    incidents: ALL,
    billing: ALL,
    reports: ['view', 'export'],
    settings: ['view', 'edit', 'export'],
  },
  scheduler: {
    dashboard: ['view'],
    clients: ['view', 'create', 'edit', 'export'],
    guards: ['view', 'create', 'edit', 'export'],
    roster: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    attendance: ['view'],
    incidents: ['view', 'create', 'edit'],
    billing: ['view'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  site_supervisor: {
    dashboard: ['view'],
    clients: ['view'],
    guards: ['view'],
    roster: ['view', 'edit'],
    attendance: ['view', 'create', 'edit', 'approve', 'export'],
    incidents: ['view', 'create', 'edit', 'approve', 'export'],
    billing: [],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  guard: {
    dashboard: ['view'],
    clients: ['view'],
    guards: [],
    roster: ['view'],
    attendance: ['view', 'create'],
    incidents: ['view', 'create'],
    billing: [],
    reports: [],
    settings: [],
  },
  payroll_clerk: {
    dashboard: ['view'],
    clients: ['view'],
    guards: ['view'],
    roster: ['view'],
    attendance: ['view', 'export'],
    incidents: ['view'],
    billing: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
};

export function hasPermission(
  role: UserRole,
  module: ModuleKey,
  action: PermissionAction
): boolean {
  return ROLE_PERMISSIONS[role]?.[module]?.includes(action) ?? false;
}
