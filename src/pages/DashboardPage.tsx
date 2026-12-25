import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  AlertCircle,
  ClipboardCheck,
  MapPinOff,
  ReceiptIndianRupee,
  Plus,
  ArrowRight,
  CalendarRange,
  Building2,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { computeDashboardMetrics } from '../utils/calculations';
import { addDaysISO, formatDate, formatDateTime, formatINR, formatINRCompact, SHIFT_META, todayISO } from '../utils/format';
import { StatusBadge } from '../components/ui/StatusBadge';
import { hasPermission } from '../data/permissions';

const PIE_COLORS = ['#10b981', '#f59e0b', '#f97316', '#ef4444'];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { sites, guards, roster, attendance, incidents, billing, activity, settings, branches } =
    useAppStore();

  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);
  const today = todayISO();
  const dateFrom = addDaysISO(today, -Math.floor(rangeDays / 2));
  const dateTo = addDaysISO(today, Math.ceil(rangeDays / 2));

  const branchId = settings.selectedBranchId;
  const activeRole = settings.activeRole;

  const matchBranch = (bId: string) => branchId === 'all' || bId === branchId;

  const openIncidents = useMemo(
    () =>
      incidents.filter(
        (i) =>
          !i.archived &&
          matchBranch(i.branchId) &&
          (i.status === 'Open' || i.status === 'Escalated' || i.status === 'Investigating')
      ),
    [incidents, branchId]
  );

  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        sites,
        roster,
        attendance,
        billing,
        openIncidentsCount: openIncidents.length,
        branchId,
        dateFrom,
        dateTo,
      }),
    [sites, roster, attendance, billing, openIncidents.length, branchId, dateFrom, dateTo]
  );

  const unfilledShiftsList = useMemo(
    () =>
      roster
        .filter((r) => !r.archived && matchBranch(r.branchId) && r.status === 'Unfilled')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [roster, branchId]
  );

  const todayShifts = useMemo(
    () =>
      roster
        .filter((r) => !r.archived && matchBranch(r.branchId) && r.date === today)
        .sort((a, b) => a.shift.localeCompare(b.shift)),
    [roster, branchId, today]
  );

  const pendingLogs = useMemo(
    () =>
      attendance
        .filter((a) => !a.archived && matchBranch(a.branchId) && a.supervisorApproval === 'Pending')
        .slice(0, 5),
    [attendance, branchId]
  );

  // Shift coverage by date chart
  const coverageChartData = useMemo(() => {
    const days: { date: string; label: string; Filled: number; Unfilled: number }[] = [];
    for (let i = -3; i <= 3; i++) {
      const dt = addDaysISO(today, i);
      const dayEntries = roster.filter(
        (r) => !r.archived && matchBranch(r.branchId) && r.date === dt && r.status !== 'Cancelled'
      );
      const unfilled = dayEntries.filter((r) => r.status === 'Unfilled' || (!r.guardId && !r.replacementGuardId)).length;
      const filled = dayEntries.length - unfilled;
      days.push({
        date: dt,
        label: i === 0 ? 'Today' : formatDate(dt).slice(0, 6),
        Filled: filled,
        Unfilled: unfilled,
      });
    }
    return days;
  }, [roster, branchId, today]);

  // Attendance approval pie chart
  const approvalPieData = useMemo(() => {
    const filtered = attendance.filter((a) => !a.archived && matchBranch(a.branchId));
    return [
      { name: 'Approved', value: filtered.filter((a) => a.supervisorApproval === 'Approved').length },
      { name: 'Pending', value: filtered.filter((a) => a.supervisorApproval === 'Pending').length },
      { name: 'Flagged', value: filtered.filter((a) => a.supervisorApproval === 'Flagged').length },
      { name: 'Rejected', value: filtered.filter((a) => a.supervisorApproval === 'Rejected').length },
    ].filter((d) => d.value > 0);
  }, [attendance, branchId]);

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? 'Branch';
  const siteName = (id: string) => sites.find((s) => s.id === id)?.siteName ?? 'Unknown Site';
  const guardAlias = (id: string | null) =>
    id ? guards.find((g) => g.id === id)?.alias ?? 'Assigned' : 'Unassigned';

  const kpis = [
    {
      label: 'Occupied Posts',
      value: `${metrics.occupiedPosts} / ${metrics.totalActivePosts}`,
      sub: `${metrics.occupancyRate}% post coverage`,
      icon: ShieldCheck,
      accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30',
      to: '/roster',
    },
    {
      label: 'Unfilled Shifts',
      value: String(metrics.unfilledShifts),
      sub: `of ${metrics.totalScheduledShifts} active shifts`,
      icon: AlertCircle,
      accent:
        metrics.unfilledShifts > 0
          ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/30'
          : 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30',
      to: '/roster?status=Unfilled',
    },
    {
      label: 'Attendance Logs',
      value: `${metrics.approvedAttendanceCount} / ${metrics.attendanceCount}`,
      sub: `${metrics.pendingApprovalCount} pending approval`,
      icon: ClipboardCheck,
      accent: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-900/30',
      to: '/attendance',
    },
    {
      label: 'Missed Checkpoints',
      value: String(metrics.missedCheckpoints),
      sub: `${openIncidents.length} open incident(s)`,
      icon: MapPinOff,
      accent:
        metrics.missedCheckpoints > 0
          ? 'text-accent-600 dark:text-accent-400 bg-accent-50 dark:bg-accent-900/30'
          : 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30',
      to: '/attendance?checkpoint=Missed',
    },
    {
      label: 'Contract Billing',
      value: formatINRCompact(metrics.contractBillingTotal, settings.currencySymbol),
      sub: `${formatINRCompact(metrics.contractBillingOutstanding, settings.currencySymbol)} outstanding`,
      icon: ReceiptIndianRupee,
      accent: 'text-midnight-700 dark:text-steel-200 bg-steel-100 dark:bg-midnight-800',
      to: '/billing',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
            Operations Dashboard
          </h1>
          <p className="text-xs text-steel-500 dark:text-steel-400 mt-0.5">
            {branchId === 'all' ? 'All Tamil Nadu Branches' : branchName(branchId)} • Live metrics computed from local store
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-steel-200 dark:border-midnight-700 bg-white dark:bg-midnight-900 p-0.5">
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  rangeDays === days
                    ? 'bg-midnight-900 text-white dark:bg-accent-600'
                    : 'text-steel-600 dark:text-steel-300 hover:bg-steel-100 dark:hover:bg-midnight-800'
                }`}
              >
                {days}D
              </button>
            ))}
          </div>

          {hasPermission(activeRole, 'roster', 'create') && (
            <button
              type="button"
              onClick={() => navigate('/roster?new=1')}
              className="btn-accent btn-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Assign Shift
            </button>
          )}
          {hasPermission(activeRole, 'attendance', 'create') && (
            <button
              type="button"
              onClick={() => navigate('/attendance?new=1')}
              className="btn-secondary btn-sm"
            >
              <ClipboardCheck className="w-3.5 h-3.5" /> Log Attendance
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="card p-4 text-left hover:border-accent-400 dark:hover:border-accent-500 transition-all group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`p-2 rounded-lg ${kpi.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-steel-300 group-hover:text-accent-500 transition-colors" />
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight text-midnight-950 dark:text-white">
                {kpi.value}
              </div>
              <div className="text-xs font-medium text-steel-600 dark:text-steel-300 mt-0.5">
                {kpi.label}
              </div>
              <div className="text-[11px] text-steel-500 dark:text-steel-400 mt-1">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-semibold text-midnight-950 dark:text-white">
                7-Day Duty Roster Coverage
              </h2>
              <p className="text-[11px] text-steel-500">Filled vs unfilled shifts across active sites</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/roster')}
              className="text-xs font-medium text-accent-600 hover:underline"
            >
              Open Grid
            </button>
          </div>
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={coverageChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="Filled" stackId="a" fill="#1a304d" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Unfilled" stackId="a" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-semibold text-midnight-950 dark:text-white">
                Attendance Approval Status
              </h2>
              <p className="text-[11px] text-steel-500">Distribution of recorded demo logs</p>
            </div>
          </div>
          <div className="p-4 h-64 flex flex-col">
            {approvalPieData.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-steel-500">
                No attendance logs in selected branch.
              </div>
            ) : (
              <>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={approvalPieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {approvalPieData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-2">
                  {approvalPieData.map((entry, idx) => (
                    <div key={entry.name} className="flex items-center gap-1.5 text-xs">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="text-steel-600 dark:text-steel-300 truncate">{entry.name}</span>
                      <span className="font-semibold ml-auto">{entry.value}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Actionable Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Today's Shifts */}
        <div className="card lg:col-span-2">
          <div className="card-header">
            <div className="flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-accent-600" />
              <h2 className="text-sm font-semibold text-midnight-950 dark:text-white">
                Today&rsquo;s Deployment ({formatDate(today, settings.dateFormat)})
              </h2>
            </div>
            <span className="text-xs text-steel-500">{todayShifts.length} shifts</span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Site & Post</th>
                  <th>Shift</th>
                  <th>Assigned Guard</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {todayShifts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-6 text-xs text-steel-500">
                      No shifts scheduled for today in this branch.
                    </td>
                  </tr>
                ) : (
                  todayShifts.slice(0, 7).map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => navigate('/roster')}
                      className="cursor-pointer"
                    >
                      <td className="mono-ref">{r.refId}</td>
                      <td>
                        <div className="text-xs font-semibold text-midnight-900 dark:text-white">
                          {siteName(r.siteId)}
                        </div>
                        <div className="text-[11px] text-steel-500">{r.postLabel}</div>
                      </td>
                      <td>
                        <span className={`badge border ${SHIFT_META[r.shift].colorClass}`}>
                          {SHIFT_META[r.shift].code} • {r.shift}
                        </span>
                      </td>
                      <td className="text-xs">
                        {r.replacementGuardId ? (
                          <span>
                            {guardAlias(r.replacementGuardId)}{' '}
                            <span className="text-[10px] text-indigo-600 dark:text-indigo-400">(Relief)</span>
                          </span>
                        ) : (
                          guardAlias(r.guardId)
                        )}
                      </td>
                      <td>
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Reminders & Pending */}
        <div className="card flex flex-col">
          <div className="card-header">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-accent-600" />
              <h2 className="text-sm font-semibold text-midnight-950 dark:text-white">
                Action Required
              </h2>
            </div>
          </div>
          <div className="p-4 space-y-3 flex-1">
            {unfilledShiftsList.length > 0 && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/30">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-red-800 dark:text-red-300">
                    {unfilledShiftsList.length} Unfilled Shift(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/roster?status=Unfilled')}
                    className="text-[11px] font-semibold text-red-700 dark:text-red-300 hover:underline"
                  >
                    Assign
                  </button>
                </div>
                <p className="text-[11px] text-red-700/80 dark:text-red-300/80 mt-1">
                  Next: {siteName(unfilledShiftsList[0].siteId)} — {unfilledShiftsList[0].postLabel} ({formatDate(unfilledShiftsList[0].date)})
                </p>
              </div>
            )}

            {pendingLogs.length > 0 && (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    {metrics.pendingApprovalCount} Attendance Pending
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/attendance?approval=Pending')}
                    className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline"
                  >
                    Review
                  </button>
                </div>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-1">
                  Approve logs to unlock payroll and client invoice generation.
                </p>
              </div>
            )}

            <div className="pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-steel-500 mb-2">
                Quick Actions
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/clients-sites')}
                  className="btn-secondary btn-sm justify-start"
                >
                  <Building2 className="w-3.5 h-3.5 text-accent-600" /> Sites
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/incidents')}
                  className="btn-secondary btn-sm justify-start"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-accent-600" /> Incidents
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/billing')}
                  className="btn-secondary btn-sm justify-start"
                >
                  <ReceiptIndianRupee className="w-3.5 h-3.5 text-accent-600" /> Billing
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/reports')}
                  className="btn-secondary btn-sm justify-start"
                >
                  <Clock className="w-3.5 h-3.5 text-accent-600" /> Reports
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-steel-100 dark:border-midnight-800">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-steel-500 mb-2">
                Recent Activity
              </div>
              <div className="space-y-2">
                {activity.slice(0, 4).map((a) => (
                  <div key={a.id} className="text-[11px] leading-snug">
                    <span className="font-semibold text-midnight-900 dark:text-white">{a.entityRef}</span>{' '}
                    <span className="text-steel-600 dark:text-steel-300">{a.summary}</span>
                    <div className="text-[10px] text-steel-400">{formatDateTime(a.timestamp)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Finance Footer Strip */}
      <div className="card px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-6 flex-wrap">
          <div>
            <span className="text-steel-500">Client Invoices Total: </span>
            <span className="font-bold text-midnight-950 dark:text-white">
              {formatINR(metrics.contractBillingTotal, settings.currencySymbol)}
            </span>
          </div>
          <div>
            <span className="text-steel-500">Outstanding Receivables: </span>
            <span className="font-bold text-accent-600">
              {formatINR(metrics.contractBillingOutstanding, settings.currencySymbol)}
            </span>
          </div>
          <div>
            <span className="text-steel-500">Guard Payroll Total: </span>
            <span className="font-bold text-midnight-950 dark:text-white">
              {formatINR(metrics.payrollTotal, settings.currencySymbol)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/reports')}
          className="font-semibold text-accent-600 hover:underline inline-flex items-center gap-1"
        >
          View full analytics <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
