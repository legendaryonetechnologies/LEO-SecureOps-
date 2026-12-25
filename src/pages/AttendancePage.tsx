import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  CheckCircle2,
  XCircle,
  Flag,
  ClipboardCheck,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../data/permissions';
import type { ApprovalStatus, CheckpointStatus } from '../types/models';
import { exportToCSV, formatDate, todayISO } from '../utils/format';
import { calculateWorkedHours } from '../utils/calculations';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export const AttendancePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    attendance,
    guards,
    sites,
    roster,
    settings,
    addAttendance,
    approveAttendance,
    bulkApproveAttendance,
    pushToast,
  } = useAppStore();

  const role = settings.activeRole;
  const canCreate = hasPermission(role, 'attendance', 'create');
  const canApprove = hasPermission(role, 'attendance', 'approve');
  const canExport = hasPermission(role, 'attendance', 'export');

  const [query, setQuery] = useState('');
  const [approvalFilter, setApprovalFilter] = useState(searchParams.get('approval') ?? 'all');
  const [checkpointFilter, setCheckpointFilter] = useState(searchParams.get('checkpoint') ?? 'all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    rosterId: '',
    guardId: guards.find((g) => g.status === 'Active')?.id ?? '',
    siteId: sites.find((s) => s.status === 'Active')?.id ?? '',
    postLabel: 'Main Gate',
    date: todayISO(),
    checkInTime: '06:00',
    checkOutTime: '14:00',
    checkpointLabel: 'CP-01 Main Gate Register',
    checkpointStatus: 'Completed' as CheckpointStatus,
    incidentNote: '',
  });

  const derivedHours = calculateWorkedHours(form.checkInTime, form.checkOutTime);

  const handleRosterSelect = (rosterId: string) => {
    const r = roster.find((x) => x.id === rosterId);
    if (r) {
      setForm({
        ...form,
        rosterId: r.id,
        guardId: r.replacementGuardId ?? r.guardId ?? form.guardId,
        siteId: r.siteId,
        postLabel: r.postLabel,
        date: r.date,
      });
    } else {
      setForm({ ...form, rosterId: '' });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const site = sites.find((s) => s.id === form.siteId);
    if (!site || !form.guardId) {
      setFormError('Guard and site are required.');
      return;
    }
    const res = addAttendance({
      rosterId: form.rosterId || null,
      guardId: form.guardId,
      siteId: site.id,
      postLabel: form.postLabel,
      branchId: site.branchId,
      date: form.date,
      checkInTime: form.checkInTime,
      checkOutTime: form.checkOutTime,
      checkpointLabel: form.checkpointLabel.trim() || 'CP-01',
      checkpointStatus: form.checkpointStatus,
      incidentNote: form.incidentNote.trim(),
      supervisorApproval: 'Pending',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to log attendance.');
      return;
    }
    pushToast({
      title: 'Attendance logged (Demo)',
      description: `${res.data?.refId} — ${res.data?.workedHours}h entered for supervisor approval.`,
      variant: 'success',
    });
    setModalOpen(false);
    setFormError('');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return attendance
      .filter((a) => {
        if (a.archived) return false;
        if (settings.selectedBranchId !== 'all' && a.branchId !== settings.selectedBranchId) return false;
        if (approvalFilter !== 'all' && a.supervisorApproval !== approvalFilter) return false;
        if (checkpointFilter !== 'all' && a.checkpointStatus !== checkpointFilter) return false;
        if (q) {
          const g = guards.find((x) => x.id === a.guardId)?.alias ?? '';
          const s = sites.find((x) => x.id === a.siteId)?.siteName ?? '';
          if (!`${a.refId} ${g} ${s} ${a.postLabel} ${a.checkpointLabel} ${a.incidentNote}`.toLowerCase().includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, query, approvalFilter, checkpointFilter, settings.selectedBranchId, guards, sites]);

  const guardAlias = (id: string) => guards.find((g) => g.id === id)?.alias ?? 'Guard';
  const siteName = (id: string) => sites.find((s) => s.id === id)?.siteName ?? 'Site';

  const handleApproval = (id: string, status: ApprovalStatus) => {
    const res = approveAttendance(id, status);
    if (!res.ok) {
      pushToast({ title: 'Blocked', description: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: `Log marked ${status}`, variant: status === 'Approved' ? 'success' : 'warning' });
  };

  const handleExport = () => {
    exportToCSV(
      'leo-secureops-attendance',
      ['Ref ID', 'Date', 'Guard', 'Site', 'Post', 'Check-in', 'Check-out', 'Hours', 'Checkpoint', 'CP Status', 'Approval', 'Note'],
      filtered.map((a) => [
        a.refId,
        a.date,
        guardAlias(a.guardId),
        siteName(a.siteId),
        a.postLabel,
        a.checkInTime,
        a.checkOutTime,
        a.workedHours,
        a.checkpointLabel,
        a.checkpointStatus,
        a.supervisorApproval,
        a.incidentNote,
      ])
    );
    pushToast({ title: 'Exported CSV', description: `${filtered.length} attendance log(s).`, variant: 'info' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
            Attendance & Patrol Logs
          </h1>
          <p className="text-xs text-steel-500 mt-0.5">
            Manual demo check-in/out & checkpoint logs (no live GPS tracking). Approve logs to enable payroll & billing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canExport && (
            <button type="button" onClick={handleExport} className="btn-secondary btn-sm">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          )}
          {canCreate && (
            <button type="button" onClick={() => setModalOpen(true)} className="btn-accent btn-sm">
              <Plus className="w-3.5 h-3.5" /> Log Attendance
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-steel-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ref, guard, site, checkpoint..."
            className="input pl-9 py-1.5"
          />
        </div>
        <select value={approvalFilter} onChange={(e) => setApprovalFilter(e.target.value)} className="input w-auto py-1.5">
          <option value="all">All Approvals</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Flagged">Flagged</option>
          <option value="Rejected">Rejected</option>
        </select>
        <select value={checkpointFilter} onChange={(e) => setCheckpointFilter(e.target.value)} className="input w-auto py-1.5">
          <option value="all">All Checkpoints</option>
          <option value="Completed">Completed</option>
          <option value="Partial">Partial</option>
          <option value="Missed">Missed</option>
        </select>
        {canApprove && selectedIds.length > 0 && (
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs font-medium">{selectedIds.length} selected</span>
            <button
              type="button"
              onClick={() => {
                bulkApproveAttendance(selectedIds, 'Approved');
                setSelectedIds([]);
                pushToast({ title: 'Bulk approved', description: 'Logs ready for billing.', variant: 'success' });
              }}
              className="btn-accent btn-sm"
            >
              Approve Selected
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No attendance logs found" description="Adjust filters or enter a new manual demo check-in log." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-8">
                    <input
                      type="checkbox"
                      checked={filtered.length > 0 && selectedIds.length === filtered.length}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? filtered.map((a) => a.id) : [])
                      }
                    />
                  </th>
                  <th>Ref ID</th>
                  <th>Guard</th>
                  <th>Site & Post</th>
                  <th>Date</th>
                  <th>In / Out</th>
                  <th>Hours</th>
                  <th>Checkpoint</th>
                  <th>Approval</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(a.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id)
                          )
                        }
                      />
                    </td>
                    <td className="mono-ref">{a.refId}</td>
                    <td className="text-xs font-semibold">{guardAlias(a.guardId)}</td>
                    <td>
                      <div className="text-xs font-medium">{siteName(a.siteId)}</div>
                      <div className="text-[11px] text-steel-500">{a.postLabel}</div>
                    </td>
                    <td className="text-xs whitespace-nowrap">{formatDate(a.date, settings.dateFormat)}</td>
                    <td className="font-mono text-xs whitespace-nowrap">
                      {a.checkInTime} – {a.checkOutTime}
                    </td>
                    <td className="text-xs font-semibold">{a.workedHours}h</td>
                    <td>
                      <div className="text-xs">{a.checkpointLabel}</div>
                      <StatusBadge status={a.checkpointStatus} className="mt-0.5" />
                    </td>
                    <td>
                      <StatusBadge status={a.supervisorApproval} />
                      {(a.billedPayrollId || a.billedInvoiceId) && (
                        <div className="text-[10px] text-emerald-600 mt-0.5 font-medium">Billed</div>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        {canApprove && a.supervisorApproval !== 'Approved' && (
                          <button
                            type="button"
                            onClick={() => handleApproval(a.id, 'Approved')}
                            className="p-1.5 rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                            title="Approve"
                            aria-label="Approve attendance"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {canApprove && a.supervisorApproval !== 'Flagged' && (
                          <button
                            type="button"
                            onClick={() => handleApproval(a.id, 'Flagged')}
                            className="p-1.5 rounded text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                            title="Flag exception"
                            aria-label="Flag attendance"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canApprove && a.supervisorApproval !== 'Rejected' && !a.billedPayrollId && (
                          <button
                            type="button"
                            onClick={() => handleApproval(a.id, 'Rejected')}
                            className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="Reject"
                            aria-label="Reject attendance"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Manual Attendance & Patrol Log"
        subtitle="Demo entry only. No live GPS tracking is performed."
        size="md"
        footer={
          <>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="att-form" className="btn-accent btn-sm">Submit Log</button>
          </>
        }
      >
        <form id="att-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {formError && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
          )}
          <div className="sm:col-span-2">
            <label className="label">Link Scheduled Roster Shift (Optional)</label>
            <select className="input" value={form.rosterId} onChange={(e) => handleRosterSelect(e.target.value)}>
              <option value="">Manual standalone entry</option>
              {roster
                .filter((r) => !r.archived && r.status !== 'Cancelled' && r.status !== 'Unfilled')
                .slice(0, 20)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.refId} • {r.date} • {siteName(r.siteId)} ({r.postLabel} — {r.shift})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="label">Guard *</label>
            <select className="input" value={form.guardId} onChange={(e) => setForm({ ...form, guardId: e.target.value })}>
              {guards.filter((g) => !g.archived).map((g) => (
                <option key={g.id} value={g.id}>{g.alias} ({g.employeeCode})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Site *</label>
            <select className="input" value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
              {sites.filter((s) => !s.archived).map((s) => (
                <option key={s.id} value={s.id}>{s.siteName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Post Label</label>
            <input className="input" value={form.postLabel} onChange={(e) => setForm({ ...form, postLabel: e.target.value })} />
          </div>
          <div>
            <label className="label">Date *</label>
            <input type="date" className="input" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div>
            <label className="label">Check-in Entered *</label>
            <input type="time" className="input" required value={form.checkInTime} onChange={(e) => setForm({ ...form, checkInTime: e.target.value })} />
          </div>
          <div>
            <label className="label">Check-out Entered *</label>
            <input type="time" className="input" required value={form.checkOutTime} onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })} />
          </div>
          <div className="sm:col-span-2 text-xs text-steel-600 dark:text-steel-300 bg-steel-50 dark:bg-midnight-800 rounded-lg px-3 py-2">
            Derived hours worked: <span className="font-bold text-midnight-950 dark:text-white">{derivedHours}h</span>
            {derivedHours > settings.overtimeThresholdHours && (
              <span className="ml-2 text-accent-600 font-medium">
                (includes {(derivedHours - settings.overtimeThresholdHours).toFixed(2)}h overtime)
              </span>
            )}
          </div>
          <div>
            <label className="label">Checkpoint Label</label>
            <input className="input" value={form.checkpointLabel} onChange={(e) => setForm({ ...form, checkpointLabel: e.target.value })} />
          </div>
          <div>
            <label className="label">Checkpoint Status</label>
            <select className="input" value={form.checkpointStatus} onChange={(e) => setForm({ ...form, checkpointStatus: e.target.value as CheckpointStatus })}>
              <option value="Completed">Completed</option>
              <option value="Partial">Partial</option>
              <option value="Missed">Missed</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Observation / Incident Note</label>
            <textarea rows={2} className="input" value={form.incidentNote} onChange={(e) => setForm({ ...form, incidentNote: e.target.value })} placeholder="Routine handover or exception note..." />
          </div>
        </form>
      </Modal>
    </div>
  );
};
