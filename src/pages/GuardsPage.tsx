import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Users,
  Eye,
  Pencil,
  Archive,
  RotateCcw,
  ArrowLeft,
  LayoutGrid,
  List,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../data/permissions';
import type { AvailabilityPattern, Guard, GuardStatus } from '../types/models';
import { exportToCSV, formatDate, formatINR, todayISO } from '../utils/format';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

const GUARD_STATUSES: GuardStatus[] = ['Active', 'On Leave', 'Training', 'Inactive', 'Archived'];
const AVAIL_PATTERNS: AvailabilityPattern[] = ['Full-Time', 'Day Shift', 'Night Shift', 'Rotating', 'Relief Pool'];

export const GuardsPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <GuardDetailPage guardId={id} />;
  return <GuardListView />;
};

const GuardListView: React.FC = () => {
  const navigate = useNavigate();
  const { guards, branches, settings, addGuard, updateGuard, archiveGuard, pushToast } = useAppStore();

  const role = settings.activeRole;
  const canCreate = hasPermission(role, 'guards', 'create');
  const canEdit = hasPermission(role, 'guards', 'edit');
  const canArchive = hasPermission(role, 'guards', 'archive');
  const canExport = hasPermission(role, 'guards', 'export');

  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [availFilter, setAvailFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Guard | null>(null);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    alias: '',
    employeeCode: '',
    roleLabel: 'Guard',
    qualificationsNotes: '',
    availability: 'Full-Time' as AvailabilityPattern,
    branchId: branches[0]?.id ?? 'br_chn',
    contactPhone: '+91 90001 00000',
    baseHourlyRate: 125,
    status: 'Active' as GuardStatus,
    joinedDate: todayISO(),
  });

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setForm({
      alias: '',
      employeeCode: `LSO-NEW-${Math.floor(100 + Math.random() * 899)}`,
      roleLabel: 'Guard',
      qualificationsNotes: 'Orientation completed. Demo record only (no sensitive ID stored).',
      availability: 'Full-Time',
      branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? 'br_chn',
      contactPhone: '+91 90001 99900',
      baseHourlyRate: 125,
      status: 'Active',
      joinedDate: todayISO(),
    });
    setModalOpen(true);
  };

  const openEdit = (g: Guard) => {
    setEditing(g);
    setFormError('');
    setForm({
      alias: g.alias,
      employeeCode: g.employeeCode,
      roleLabel: g.roleLabel,
      qualificationsNotes: g.qualificationsNotes,
      availability: g.availability,
      branchId: g.branchId,
      contactPhone: g.contactPhone,
      baseHourlyRate: g.baseHourlyRate,
      status: g.status,
      joinedDate: g.joinedDate,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.alias.trim() || !form.employeeCode.trim()) {
      setFormError('Guard alias and employee code are required.');
      return;
    }
    if (form.baseHourlyRate < 0) {
      setFormError('Hourly rate cannot be negative.');
      return;
    }
    const res = editing
      ? updateGuard(editing.id, { ...form, baseHourlyRate: Number(form.baseHourlyRate) })
      : addGuard({ ...form, baseHourlyRate: Number(form.baseHourlyRate) });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to save guard.');
      return;
    }
    pushToast({
      title: editing ? 'Guard updated' : 'Guard added',
      description: `${form.alias} (${form.employeeCode}) saved.`,
      variant: 'success',
    });
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guards.filter((g) => {
      if (!showArchived && g.archived) return false;
      if (settings.selectedBranchId !== 'all' && g.branchId !== settings.selectedBranchId) return false;
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (availFilter !== 'all' && g.availability !== availFilter) return false;
      if (q) {
        const hay = `${g.refId} ${g.alias} ${g.employeeCode} ${g.roleLabel} ${g.qualificationsNotes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [guards, query, statusFilter, availFilter, showArchived, settings.selectedBranchId]);

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? id;

  const handleExport = () => {
    exportToCSV(
      'leo-secureops-guards',
      ['Ref ID', 'Alias', 'Employee Code', 'Role', 'Availability', 'Branch', 'Hourly Rate (INR)', 'Status', 'Qualifications Notes'],
      filtered.map((g) => [
        g.refId,
        g.alias,
        g.employeeCode,
        g.roleLabel,
        g.availability,
        branchName(g.branchId),
        g.baseHourlyRate,
        g.status,
        g.qualificationsNotes,
      ])
    );
    pushToast({ title: 'Exported CSV', description: `${filtered.length} guard profile(s).`, variant: 'info' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
            Guard Directory
          </h1>
          <p className="text-xs text-steel-500 mt-0.5">
            Fictional staff profiles, role labels, and availability. No sensitive government IDs stored.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-steel-200 dark:border-midnight-700 bg-white dark:bg-midnight-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded ${viewMode === 'table' ? 'bg-midnight-900 text-white dark:bg-accent-600' : 'text-steel-500'}`}
              aria-label="Table view"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-midnight-900 text-white dark:bg-accent-600' : 'text-steel-500'}`}
              aria-label="Grid view"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
          {canExport && (
            <button type="button" onClick={handleExport} className="btn-secondary btn-sm">
              <Download className="w-3.5 h-3.5" /> Export
            </button>
          )}
          {canCreate && (
            <button type="button" onClick={openCreate} className="btn-accent btn-sm">
              <Plus className="w-3.5 h-3.5" /> Add Guard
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
            placeholder="Search alias, employee code, role, notes..."
            className="input pl-9 py-1.5"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input w-auto py-1.5" aria-label="Filter by status">
          <option value="all">All Statuses</option>
          {GUARD_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={availFilter} onChange={(e) => setAvailFilter(e.target.value)} className="input w-auto py-1.5" aria-label="Filter by availability">
          <option value="all">All Availability</option>
          {AVAIL_PATTERNS.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs text-steel-600 dark:text-steel-300 cursor-pointer">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Archived
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState icon={Users} title="No guard profiles match" description="Adjust filters or add a new fictional guard profile." />
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filtered.map((g) => (
            <div key={g.id} className="card p-4 flex flex-col gap-3 hover:border-accent-400 transition-colors">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="mono-ref">{g.refId}</span>
                  <h3 className="text-sm font-bold text-midnight-950 dark:text-white mt-0.5">{g.alias}</h3>
                  <p className="text-[11px] text-steel-500">{g.roleLabel} • {g.employeeCode}</p>
                </div>
                <StatusBadge status={g.status} />
              </div>
              <p className="text-xs text-steel-600 dark:text-steel-300 line-clamp-2 flex-1">
                {g.qualificationsNotes}
              </p>
              <div className="text-[11px] flex items-center justify-between pt-2 border-t border-steel-100 dark:border-midnight-800">
                <span className="text-steel-500">{g.availability}</span>
                <span className="font-semibold">{formatINR(g.baseHourlyRate, settings.currencySymbol)}/hr</span>
              </div>
              <div className="flex items-center justify-end gap-1">
                <button type="button" onClick={() => navigate(`/guards/${g.id}`)} className="btn-secondary btn-sm flex-1">
                  Profile
                </button>
                {canEdit && (
                  <button type="button" onClick={() => openEdit(g)} className="btn-ghost btn-sm" aria-label="Edit guard">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ref ID</th>
                  <th>Guard Alias</th>
                  <th>Employee Code</th>
                  <th>Qualifications</th>
                  <th>Availability</th>
                  <th>Branch</th>
                  <th>Rate/Hr</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((g) => (
                  <tr key={g.id}>
                    <td className="mono-ref">{g.refId}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => navigate(`/guards/${g.id}`)}
                        className="text-left hover:text-accent-600"
                      >
                        <div className="text-xs font-semibold text-midnight-950 dark:text-white">{g.alias}</div>
                        <div className="text-[11px] text-steel-500">{g.roleLabel}</div>
                      </button>
                    </td>
                    <td className="font-mono text-xs">{g.employeeCode}</td>
                    <td className="text-xs text-steel-600 dark:text-steel-300 max-w-[220px] truncate">
                      {g.qualificationsNotes}
                    </td>
                    <td className="text-xs whitespace-nowrap">{g.availability}</td>
                    <td className="text-xs whitespace-nowrap">{branchName(g.branchId)}</td>
                    <td className="text-xs font-semibold">{formatINR(g.baseHourlyRate, settings.currencySymbol)}</td>
                    <td><StatusBadge status={g.status} /></td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => navigate(`/guards/${g.id}`)} className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800" title="View profile">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canEdit && (
                          <button type="button" onClick={() => openEdit(g)} className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800" title="Edit">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canArchive && (
                          <button
                            type="button"
                            onClick={() => archiveGuard(g.id, !g.archived)}
                            className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800"
                            title={g.archived ? 'Restore' : 'Archive'}
                          >
                            {g.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Guard — ${editing.refId}` : 'Add Guard Profile'}
        subtitle="Fictional demo profile only. Do not enter real ID numbers."
        size="md"
        footer={
          <>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="guard-form" className="btn-accent btn-sm">{editing ? 'Save Changes' : 'Create Profile'}</button>
          </>
        }
      >
        <form id="guard-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {formError && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
          )}
          <div>
            <label className="label">Guard Alias *</label>
            <input className="input" required value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} placeholder="e.g., Vijay Kumar" />
          </div>
          <div>
            <label className="label">Employee Code *</label>
            <input className="input font-mono" required value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
          </div>
          <div>
            <label className="label">Role Label</label>
            <input className="input" value={form.roleLabel} onChange={(e) => setForm({ ...form, roleLabel: e.target.value })} />
          </div>
          <div>
            <label className="label">Branch</label>
            <select className="input" value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Availability</label>
            <select className="input" value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value as AvailabilityPattern })}>
              {AVAIL_PATTERNS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as GuardStatus })}>
              {GUARD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Base Hourly Rate (₹)</label>
            <input type="number" min={0} className="input" value={form.baseHourlyRate} onChange={(e) => setForm({ ...form, baseHourlyRate: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Contact (Fictional)</label>
            <input className="input" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Qualifications Notes</label>
            <textarea rows={2} className="input" value={form.qualificationsNotes} onChange={(e) => setForm({ ...form, qualificationsNotes: e.target.value })} />
          </div>
        </form>
      </Modal>
    </div>
  );
};

const GuardDetailPage: React.FC<{ guardId: string }> = ({ guardId }) => {
  const navigate = useNavigate();
  const { guards, branches, roster, attendance, billing, sites, settings } = useAppStore();
  const guard = guards.find((g) => g.id === guardId);

  if (!guard) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-semibold">Guard profile not found.</p>
        <button type="button" onClick={() => navigate('/guards')} className="btn-secondary btn-sm mt-3">
          <ArrowLeft className="w-4 h-4" /> Back to Guards
        </button>
      </div>
    );
  }

  const branch = branches.find((b) => b.id === guard.branchId);
  const myShifts = roster.filter((r) => (r.guardId === guard.id || r.replacementGuardId === guard.id) && !r.archived);
  const myLogs = attendance.filter((a) => a.guardId === guard.id && !a.archived);
  const myPayroll = billing.filter((b) => b.guardId === guard.id && b.type === 'Payroll');
  const siteName = (id: string) => sites.find((s) => s.id === id)?.siteName ?? 'Site';

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate('/guards')} className="btn-secondary btn-sm">
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
        <div>
          <div className="flex items-center gap-2">
            <span className="mono-ref">{guard.refId}</span>
            <StatusBadge status={guard.status} />
          </div>
          <h1 className="text-xl font-bold text-midnight-950 dark:text-white mt-0.5">
            {guard.alias} <span className="text-sm font-normal text-steel-500">({guard.employeeCode})</span>
          </h1>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Profile Details</h2>
          <div className="grid grid-cols-2 gap-3">
            <div><span className="text-steel-500 block">Role</span><span className="font-semibold">{guard.roleLabel}</span></div>
            <div><span className="text-steel-500 block">Branch</span><span className="font-semibold">{branch?.name}</span></div>
            <div><span className="text-steel-500 block">Availability</span><span className="font-semibold">{guard.availability}</span></div>
            <div><span className="text-steel-500 block">Hourly Rate</span><span className="font-semibold">{formatINR(guard.baseHourlyRate, settings.currencySymbol)}</span></div>
            <div><span className="text-steel-500 block">Joined</span><span className="font-semibold">{formatDate(guard.joinedDate, settings.dateFormat)}</span></div>
            <div><span className="text-steel-500 block">Contact</span><span className="font-semibold">{guard.contactPhone}</span></div>
          </div>
          <div className="border-t border-steel-100 dark:border-midnight-800 pt-3">
            <div className="text-[11px] font-semibold uppercase text-steel-500 mb-1">Qualifications Notes</div>
            <p className="text-steel-600 dark:text-steel-300">{guard.qualificationsNotes}</p>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="card">
            <div className="card-header"><h2 className="text-sm font-semibold">Assigned Shifts ({myShifts.length})</h2></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Ref</th><th>Date</th><th>Site</th><th>Post</th><th>Shift</th><th>Status</th></tr></thead>
                <tbody>
                  {myShifts.slice(0, 8).map((r) => (
                    <tr key={r.id}>
                      <td className="mono-ref">{r.refId}</td>
                      <td className="text-xs">{formatDate(r.date, settings.dateFormat)}</td>
                      <td className="text-xs">{siteName(r.siteId)}</td>
                      <td className="text-xs">{r.postLabel}</td>
                      <td className="text-xs">{r.shift}</td>
                      <td><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                  {myShifts.length === 0 && <tr><td colSpan={6} className="text-center py-4 text-xs text-steel-500">No shifts assigned.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card">
              <div className="card-header"><h2 className="text-sm font-semibold">Attendance Logs ({myLogs.length})</h2></div>
              <div className="p-3 space-y-2 text-xs">
                {myLogs.slice(0, 5).map((a) => (
                  <div key={a.id} className="p-2.5 rounded-lg border border-steel-100 dark:border-midnight-800 flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{formatDate(a.date)} • {a.workedHours}h</div>
                      <div className="text-[11px] text-steel-500">{a.checkpointLabel}</div>
                    </div>
                    <StatusBadge status={a.supervisorApproval} />
                  </div>
                ))}
                {myLogs.length === 0 && <p className="text-center py-2 text-steel-500">No logs yet.</p>}
              </div>
            </div>

            <div className="card">
              <div className="card-header"><h2 className="text-sm font-semibold">Payroll History ({myPayroll.length})</h2></div>
              <div className="p-3 space-y-2 text-xs">
                {myPayroll.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigate(`/billing/${p.id}`)}
                    className="w-full text-left p-2.5 rounded-lg border border-steel-100 dark:border-midnight-800 hover:border-accent-400"
                  >
                    <div className="flex justify-between">
                      <span className="mono-ref">{p.refId}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="flex justify-between mt-1">
                      <span className="text-steel-500">{p.invoicePeriodLabel} ({p.approvedHours}h)</span>
                      <span className="font-semibold">{formatINR(p.payable, settings.currencySymbol)}</span>
                    </div>
                  </button>
                ))}
                {myPayroll.length === 0 && <p className="text-center py-2 text-steel-500">No payroll records yet.</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
