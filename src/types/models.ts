export type UserRole =
  | 'agency_owner'
  | 'scheduler'
  | 'site_supervisor'
  | 'guard'
  | 'payroll_clerk';

export type ModuleKey =
  | 'dashboard'
  | 'clients'
  | 'guards'
  | 'roster'
  | 'attendance'
  | 'incidents'
  | 'billing'
  | 'reports'
  | 'settings';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'archive'
  | 'export';

export type RolePermissions = Record<UserRole, Record<ModuleKey, PermissionAction[]>>;

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  phone: string;
  managerAlias: string;
  active: boolean;
}

export type SiteStatus = 'Active' | 'Onboarding' | 'Renewal Due' | 'Suspended' | 'Archived';

export interface ClientSite {
  id: string;
  refId: string;
  clientName: string;
  siteName: string;
  address: string;
  branchId: string;
  postCount: number;
  postLabels: string[];
  shiftRequirements: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contractRatePerHour: number;
  monthlyContractValue: number;
  renewalDate: string; // YYYY-MM-DD
  status: SiteStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export type GuardStatus = 'Active' | 'On Leave' | 'Training' | 'Inactive' | 'Archived';
export type AvailabilityPattern = 'Full-Time' | 'Day Shift' | 'Night Shift' | 'Rotating' | 'Relief Pool';

export interface Guard {
  id: string;
  refId: string;
  alias: string;
  employeeCode: string;
  roleLabel: string;
  qualificationsNotes: string;
  availability: AvailabilityPattern;
  branchId: string;
  contactPhone: string; // fictional demo format
  baseHourlyRate: number;
  status: GuardStatus;
  joinedDate: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export type ShiftCode = 'Morning' | 'Afternoon' | 'Night' | 'General';

export type RosterStatus =
  | 'Scheduled'
  | 'Confirmed'
  | 'Unfilled'
  | 'Completed'
  | 'Reassigned'
  | 'Cancelled';

export interface RosterEntry {
  id: string;
  refId: string;
  siteId: string;
  postLabel: string;
  branchId: string;
  guardId: string | null;
  replacementGuardId: string | null;
  date: string; // YYYY-MM-DD
  shift: ShiftCode;
  plannedHours: number;
  status: RosterStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export type CheckpointStatus = 'Completed' | 'Partial' | 'Missed';
export type ApprovalStatus = 'Pending' | 'Approved' | 'Flagged' | 'Rejected';

export interface AttendanceLog {
  id: string;
  refId: string;
  rosterId: string | null;
  guardId: string;
  siteId: string;
  postLabel: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  checkInTime: string; // HH:mm
  checkOutTime: string; // HH:mm
  workedHours: number;
  checkpointLabel: string;
  checkpointStatus: CheckpointStatus;
  incidentNote: string;
  supervisorApproval: ApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  billedPayrollId?: string | null;
  billedInvoiceId?: string | null;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export type IncidentCategory =
  | 'Access Control'
  | 'Unscheduled Absence'
  | 'Safety Observation'
  | 'Property Notice'
  | 'Visitor Log Issue'
  | 'Patrol Exception'
  | 'Client Request';

export type IncidentPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type IncidentStatus = 'Open' | 'Investigating' | 'Escalated' | 'Resolved' | 'Closed';

export interface Incident {
  id: string;
  refId: string;
  siteId: string;
  branchId: string;
  category: IncidentCategory;
  timeRecorded: string; // ISO or YYYY-MM-DDTHH:mm
  description: string;
  ownerAlias: string;
  reportedByGuardId?: string | null;
  linkedAttendanceId?: string | null;
  priority: IncidentPriority;
  resolution: string;
  status: IncidentStatus;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export type BillingType = 'Payroll' | 'Client Invoice';
export type BillingStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Void';

export interface BillingLineItem {
  id: string;
  description: string;
  sourceAttendanceIds: string[];
  regularHours: number;
  overtimeHours: number;
  rate: number;
  overtimeRate: number;
  amount: number;
}

export interface PaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  method: 'Bank Transfer (Demo)' | 'UPI (Demo)' | 'Cheque (Demo)' | 'Cash Voucher (Demo)';
  reference: string;
  note: string;
  recordedBy: string;
}

export interface BillingRecord {
  id: string;
  refId: string;
  type: BillingType;
  branchId: string;
  guardId: string | null;
  siteId: string | null;
  partyNameSnapshot: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  invoicePeriodLabel: string;
  approvedHours: number;
  regularHours: number;
  overtimeHours: number;
  rate: number;
  overtimePolicyLabel: string;
  lineItems: BillingLineItem[];
  subtotal: number;
  discount: number;
  taxPercent: number;
  taxAmount: number;
  payable: number;
  paid: number;
  outstanding: number;
  payments: PaymentRecord[];
  status: BillingStatus;
  notes?: string;
  postedAt?: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  actorName: string;
  module: ModuleKey;
  entityType: string;
  entityId: string;
  entityRef: string;
  action: string;
  summary: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  link: string;
  createdAt: string;
  read: boolean;
}

export interface BusinessSettings {
  companyName: string;
  productName: string;
  tagline: string;
  website: string;
  logoUrl: string;
  address: string;
  phone: string;
  email: string;
  gstDemoLabel: string;
  currencySymbol: string;
  dateFormat: 'DD MMM YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD';
  defaultGstPercent: number;
  overtimeThresholdHours: number; // per shift
  overtimeMultiplier: number; // e.g., 1.5
  operatingHoursLabel: string;
  holidays: string[];
  refPrefixes: {
    site: string;
    guard: string;
    roster: string;
    attendance: string;
    incident: string;
    payroll: string;
    invoice: string;
  };
  notificationsEnabled: boolean;
  lowCoverageThresholdPercent: number;
  theme: 'light' | 'dark';
  activeRole: UserRole;
  activeUserAlias: string;
  selectedBranchId: string; // 'all' or branch id
}

export interface AppDataSnapshot {
  schemaVersion: number;
  branches: Branch[];
  sites: ClientSite[];
  guards: Guard[];
  roster: RosterEntry[];
  attendance: AttendanceLog[];
  incidents: Incident[];
  billing: BillingRecord[];
  activity: ActivityEntry[];
  notifications: AppNotification[];
  settings: BusinessSettings;
  counters: Record<string, number>;
}
