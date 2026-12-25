import React, { useMemo, useState } from 'react';
import { Download, Printer, BarChart3 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { addDaysISO, exportToCSV, exportToExcel, formatINR, todayISO } from '../utils/format';
import { computeDashboardMetrics } from '../utils/calculations';
import { StatusBadge } from '../components/ui/StatusBadge';
import { BrandLogo } from '../components/ui/BrandLogo';

type ReportTab = 'coverage' | 'attendance' | 'checkpoints' | 'billing';

export const ReportsPage: React.FC = () => {
  const { sites, guards, roster, attendance, incidents, billing, branches, settings, pushToast } =
    useAppStore();

  const [tab, setTab] = useState<ReportTab>('coverage');
  const [dateFrom, setDateFrom] = useState(addDaysISO(todayISO(), -30));
  const [dateTo, setDateTo] = useState(addDaysISO(todayISO(), 7));

  const branchId = settings.selectedBranchId;
  const matchBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const inRange = (d: string) => d >= dateFrom && d <= dateTo;

  const openIncidentsCount = incidents.filter(
    (i) => !i.archived && matchBranch(i.branchId) && (i.status === 'Open' || i.status === 'Escalated' || i.status === 'Investigating')
  ).length;

  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        sites,
        roster,
        attendance,
        billing,
        openIncidentsCount,
        branchId,
        dateFrom,
        dateTo,
      }),
    [sites, roster, attendance, billing, openIncidentsCount, branchId, dateFrom, dateTo]
  );

  // Per-site coverage breakdown
  const siteCoverageRows = useMemo(() => {
    return sites
      .filter((s) => !s.archived && matchBranch(s.branchId))
      .map((site) => {
        const shifts = roster.filter(
          (r) => !r.archived && r.siteId === site.id && inRange(r.date) && r.status !== 'Cancelled'
        );
        const unfilled = shifts.filter((r) => r.status === 'Unfilled' || (!r.guardId && !r.replacementGuardId)).length;
        const filled = shifts.length - unfilled;
        const missed = attendance.filter(
          (a) => !a.archived && a.siteId === site.id && inRange(a.date) && a.checkpointStatus === 'Missed'
        ).length;
        return {
          refId: site.refId,
          site: site.siteName,
          client: site.clientName,
          posts: site.postCount,
          filled,
          unfilled,
          missed,
          status: site.status,
        };
      });
  }, [sites, roster, attendance, branchId, dateFrom, dateTo]);

  // Filtered attendance
  const attendanceRows = useMemo(() => {
    return attendance.filter((a) => !a.archived && matchBranch(a.branchId) && inRange(a.date));
  }, [attendance, branchId, dateFrom, dateTo]);

  // Missed checkpoints
  const missedRows = useMemo(
    () => attendanceRows.filter((a) => a.checkpointStatus === 'Missed' || a.checkpointStatus === 'Partial'),
    [attendanceRows]
  );

  // Billing by party
  const billingRows = useMemo(() => {
    return billing.filter((b) => !b.archived && b.status !== 'Void' && matchBranch(b.branchId));
  }, [billing, branchId]);

  const branchBillingChart = useMemo(() => {
    return branches.map((br) => {
      const brBills = billingRows.filter((b) => b.branchId === br.id && b.type === 'Client Invoice');
      return {
        branch: br.code,
        Payable: Math.round(brBills.reduce((a, b) => a + b.payable, 0)),
        Collected: Math.round(brBills.reduce((a, b) => a + b.paid, 0)),
      };
    });
  }, [branches, billingRows]);

  const guardAlias = (id: string) => guards.find((g) => g.id === id)?.alias ?? 'Guard';
  const siteName = (id: string) => sites.find((s) => s.id === id)?.siteName ?? 'Site';

  const getCurrentExportData = () => {
    if (tab === 'coverage') {
      return {
        name: 'leo-report-site-coverage',
        sheet: 'Site Coverage',
        headers: ['Ref ID', 'Client', 'Site', 'Posts', 'Filled Shifts', 'Unfilled Shifts', 'Missed CP', 'Status'],
        rows: siteCoverageRows.map((r) => [r.refId, r.client, r.site, r.posts, r.filled, r.unfilled, r.missed, r.status]),
      };
    }
    if (tab === 'attendance') {
      return {
        name: 'leo-report-attendance',
        sheet: 'Attendance',
        headers: ['Ref ID', 'Date', 'Guard', 'Site', 'Hours', 'Checkpoint', 'CP Status', 'Approval'],
        rows: attendanceRows.map((a) => [a.refId, a.date, guardAlias(a.guardId), siteName(a.siteId), a.workedHours, a.checkpointLabel, a.checkpointStatus, a.supervisorApproval]),
      };
    }
    if (tab === 'checkpoints') {
      return {
        name: 'leo-report-missed-checkpoints',
        sheet: 'Checkpoint Exceptions',
        headers: ['Ref ID', 'Date', 'Guard', 'Site', 'Post', 'Checkpoint', 'Status', 'Note'],
        rows: missedRows.map((a) => [a.refId, a.date, guardAlias(a.guardId), siteName(a.siteId), a.postLabel, a.checkpointLabel, a.checkpointStatus, a.incidentNote]),
      };
    }
    return {
      name: 'leo-report-contract-billing',
      sheet: 'Contract Billing',
      headers: ['Ref ID', 'Type', 'Party', 'Period', 'Hours', 'Payable', 'Paid', 'Outstanding', 'Status'],
      rows: billingRows.map((b) => [b.refId, b.type, b.partyNameSnapshot, b.invoicePeriodLabel, b.approvedHours, b.payable, b.paid, b.outstanding, b.status]),
    };
  };

  return (
    <div className="space-y-4">
      <div className="hidden print:flex items-center gap-3 pb-3 border-b border-steel-300 mb-3">
        <BrandLogo />
        <div>
          <div className="font-bold text-base">{settings.productName} — Operational Report</div>
          <div className="text-xs text-steel-500">Period: {dateFrom} to {dateTo} • {settings.companyName}</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-accent-600" /> Reports & Analytics
          </h1>
          <p className="text-xs text-steel-500 mt-0.5">
            Filtered reports matching exact dashboard totals. CSV, Excel (.xlsx), and Print/PDF exports use current scope.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const exp = getCurrentExportData();
              exportToCSV(exp.name, exp.headers, exp.rows);
              pushToast({ title: 'Report CSV downloaded', description: `${exp.rows.length} rows exported.`, variant: 'info' });
            }}
            className="btn-secondary btn-sm"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => {
              const exp = getCurrentExportData();
              exportToExcel(`${exp.name}.xlsx`, exp.sheet, exp.headers, exp.rows);
              pushToast({ title: 'Report Excel downloaded', description: `${exp.rows.length} rows exported.`, variant: 'info' });
            }}
            className="btn-secondary btn-sm"
          >
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button type="button" onClick={() => window.print()} className="btn-accent btn-sm">
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-3.5 flex flex-wrap items-center gap-3 no-print">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-steel-500 font-medium">From:</span>
          <input type="date" className="input w-auto py-1.5" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-steel-500 font-medium">To:</span>
          <input type="date" className="input w-auto py-1.5" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <div className="inline-flex rounded-lg bg-steel-100 dark:bg-midnight-800 p-0.5 ml-auto flex-wrap">
          {([
            ['coverage', 'Occupied & Unfilled'],
            ['attendance', 'Attendance'],
            ['checkpoints', 'Missed Checkpoints'],
            ['billing', 'Contract Billing'],
          ] as [ReportTab, string][]).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === k ? 'bg-white dark:bg-midnight-900 shadow-sm text-midnight-950 dark:text-white' : 'text-steel-600 dark:text-steel-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="card p-3.5">
          <div className="text-[10px] uppercase font-semibold text-steel-500">Occupied Posts</div>
          <div className="text-lg font-bold mt-0.5">{metrics.occupiedPosts} / {metrics.totalActivePosts}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[10px] uppercase font-semibold text-steel-500">Unfilled Shifts</div>
          <div className="text-lg font-bold text-red-600 mt-0.5">{metrics.unfilledShifts}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[10px] uppercase font-semibold text-steel-500">Approved Attendance</div>
          <div className="text-lg font-bold text-emerald-600 mt-0.5">{metrics.approvedAttendanceCount} / {metrics.attendanceCount}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[10px] uppercase font-semibold text-steel-500">Missed Checkpoints</div>
          <div className="text-lg font-bold text-accent-600 mt-0.5">{metrics.missedCheckpoints}</div>
        </div>
        <div className="card p-3.5 col-span-2 lg:col-span-1">
          <div className="text-[10px] uppercase font-semibold text-steel-500">Contract Billing</div>
          <div className="text-lg font-bold mt-0.5">{formatINR(metrics.contractBillingTotal, settings.currencySymbol)}</div>
        </div>
      </div>

      {/* Active Report Content */}
      {tab === 'coverage' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="card lg:col-span-2 overflow-hidden">
            <div className="card-header"><h2 className="text-sm font-semibold">Site Post Coverage Breakdown</h2></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Ref</th><th>Client & Site</th><th>Posts</th><th>Filled</th><th>Unfilled</th><th>Missed CP</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {siteCoverageRows.map((r) => (
                    <tr key={r.refId}>
                      <td className="mono-ref">{r.refId}</td>
                      <td>
                        <div className="text-xs font-semibold">{r.client}</div>
                        <div className="text-[11px] text-steel-500">{r.site}</div>
                      </td>
                      <td className="text-xs font-medium">{r.posts}</td>
                      <td className="text-xs font-semibold text-emerald-600">{r.filled}</td>
                      <td className="text-xs font-semibold text-red-600">{r.unfilled}</td>
                      <td className="text-xs">{r.missed}</td>
                      <td><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-semibold mb-3">Filled vs Unfilled by Site</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={siteCoverageRows.slice(0, 6)}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="site" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).split(' ')[0]} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="filled" fill="#1a304d" name="Filled" />
                  <Bar dataKey="unfilled" fill="#f97316" name="Unfilled" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="card overflow-hidden">
          <div className="card-header"><h2 className="text-sm font-semibold">Attendance Summary ({attendanceRows.length} logs)</h2></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Ref</th><th>Date</th><th>Guard</th><th>Site</th><th>Hours</th><th>Checkpoint</th><th>Approval</th></tr></thead>
              <tbody>
                {attendanceRows.map((a) => (
                  <tr key={a.id}>
                    <td className="mono-ref">{a.refId}</td>
                    <td className="text-xs">{a.date}</td>
                    <td className="text-xs font-medium">{guardAlias(a.guardId)}</td>
                    <td className="text-xs">{siteName(a.siteId)}</td>
                    <td className="text-xs font-semibold">{a.workedHours}h</td>
                    <td><StatusBadge status={a.checkpointStatus} /></td>
                    <td><StatusBadge status={a.supervisorApproval} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'checkpoints' && (
        <div className="card overflow-hidden">
          <div className="card-header"><h2 className="text-sm font-semibold">Missed & Partial Checkpoints ({missedRows.length})</h2></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Ref</th><th>Date</th><th>Guard</th><th>Site & Post</th><th>Checkpoint</th><th>Status</th><th>Note</th></tr></thead>
              <tbody>
                {missedRows.map((a) => (
                  <tr key={a.id}>
                    <td className="mono-ref">{a.refId}</td>
                    <td className="text-xs">{a.date}</td>
                    <td className="text-xs font-medium">{guardAlias(a.guardId)}</td>
                    <td className="text-xs">{siteName(a.siteId)} — {a.postLabel}</td>
                    <td className="text-xs font-mono">{a.checkpointLabel}</td>
                    <td><StatusBadge status={a.checkpointStatus} /></td>
                    <td className="text-xs text-steel-600 dark:text-steel-300 max-w-xs">{a.incidentNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="card lg:col-span-2 overflow-hidden">
            <div className="card-header"><h2 className="text-sm font-semibold">Billing & Payroll Ledger ({billingRows.length})</h2></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Ref</th><th>Type</th><th>Party</th><th>Hours</th><th>Payable</th><th>Paid</th><th>Outstanding</th><th>Status</th></tr></thead>
                <tbody>
                  {billingRows.map((b) => (
                    <tr key={b.id}>
                      <td className="mono-ref">{b.refId}</td>
                      <td className="text-xs">{b.type}</td>
                      <td className="text-xs font-medium max-w-[180px] truncate">{b.partyNameSnapshot}</td>
                      <td className="text-xs">{b.approvedHours}h</td>
                      <td className="text-xs font-semibold">{formatINR(b.payable, settings.currencySymbol)}</td>
                      <td className="text-xs text-emerald-600">{formatINR(b.paid, settings.currencySymbol)}</td>
                      <td className="text-xs text-accent-600 font-semibold">{formatINR(b.outstanding, settings.currencySymbol)}</td>
                      <td><StatusBadge status={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-semibold mb-3">Client Billing by Branch (₹)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={branchBillingChart}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="branch" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`} />
                  <Tooltip formatter={(v) => formatINR(Number(v))} />
                  <Bar dataKey="Payable" fill="#1a304d" />
                  <Bar dataKey="Collected" fill="#10b981" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
