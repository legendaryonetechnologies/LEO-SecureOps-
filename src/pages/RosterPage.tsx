import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  LayoutGrid,
  List,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../data/permissions';
import type { RosterEntry, RosterStatus, ShiftCode } from '../types/models';
import { addDaysISO, exportToCSV, formatDate, SHIFT_META, todayISO } from '../utils/format';
import { findRosterConflict } from '../utils/calculations';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';

const SHIFTS: ShiftCode[] = ['Morning', 'Afternoon', 'Night', 'General'];
const ROSTER_STATUSES: RosterStatus[] = ['Scheduled', 'Confirmed', 'Unfilled', 'Completed', 'Reassigned', 'Cancelled'];

export const RosterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    roster,
    sites,
    guards,
    branches,
    settings,
    addRoster,
    updateRoster,
    bulkUpdateRosterStatus,
    pushToast,
  } = useAppStore();

  const role = settings.activeRole;
  const canCreate = hasPermission(role, 'roster', 'create');
  const canEdit = hasPermission(role, 'roster', 'edit');
  const canExport = hasPermission(role, 'roster', 'export');

  const [viewMode, setViewMode] = useState<'matrix' | 'list'>(
    searchParams.get('status') ? 'list' : 'matrix'
  );
  const [weekOffset, setWeekOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'all');
  const [siteFilter, setSiteFilter] = useState(searchParams.get('siteId') ?? 'all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [editing, setEditing] = useState<RosterEntry | null>(null);
  const [formError, setFormError] = useState('');

  const today = todayISO();
  const activeSites = useMemo(
    () =>
      sites.filter(
        (s) =>
          !s.archived &&
          s.status !== 'Archived' &&
          (settings.selectedBranchId === 'all' || s.branchId === settings.selectedBranchId)
      ),
    [sites, settings.selectedBranchId]
  );

  const [form, setForm] = useState({
    siteId: activeSites[0]?.id ?? sites[0]?.id ?? '',
    postLabel: activeSites[0]?.postLabels[0] ?? 'Main Gate',
    guardId: '' as string,
    replacementGuardId: '' as string,
    date: today,
    shift: 'Morning' as ShiftCode,
    plannedHours: 8,
    status: 'Scheduled' as RosterStatus,
    notes: '',
  });

  // 7-day grid window centered around today + offset
  const dates = useMemo(() => {
    const start = addDaysISO(today, weekOffset * 7 - 2);
    return Array.from({ length: 7 }, (_, i) => addDaysISO(start, i));
  }, [today, weekOffset]);

  const openCreate = (preset?: { siteId?: string; postLabel?: string; date?: string }) => {
    const sid = preset?.siteId ?? activeSites[0]?.id ?? sites[0]?.id ?? '';
    const siteObj = sites.find((s) => s.id === sid);
    setEditing(null);
    setFormError('');
    setForm({
      siteId: sid,
      postLabel: preset?.postLabel ?? siteObj?.postLabels[0] ?? 'Main Gate',
      guardId: '',
      replacementGuardId: '',
      date: preset?.date ?? today,
      shift: 'Morning',
      plannedHours: 8,
      status: 'Scheduled',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (entry: RosterEntry) => {
    setEditing(entry);
    setFormError('');
    setForm({
      siteId: entry.siteId,
      postLabel: entry.postLabel,
      guardId: entry.guardId ?? '',
      replacementGuardId: entry.replacementGuardId ?? '',
      date: entry.date,
      shift: entry.shift,
      plannedHours: entry.plannedHours,
      status: entry.status,
      notes: entry.notes ?? '',
    });
    setModalOpen(true);
  };

  // Live conflict preview inside modal
  const liveConflict = useMemo(() => {
    const effectiveGuard = form.replacementGuardId || form.guardId || null;
    if (!effectiveGuard || form.status === 'Cancelled' || form.status === 'Unfilled') return null;
    return findRosterConflict(roster, {
      id: editing?.id,
      guardId: effectiveGuard,
      date: form.date,
      shift: form.shift,
    });
  }, [roster, editing, form.guardId, form.replacementGuardId, form.date, form.shift, form.status]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const site = sites.find((s) => s.id === form.siteId);
    if (!site) {
      setFormError('Please select a valid client site.');
      return;
    }
    const payload = {
      siteId: site.id,
      branchId: site.branchId,
      postLabel: form.postLabel.trim() || 'Main Gate',
      guardId: form.guardId || null,
      replacementGuardId: form.replacementGuardId || null,
      date: form.date,
      shift: form.shift,
      plannedHours: Number(form.plannedHours) || 8,
      status: form.status,
      notes: form.notes.trim(),
    };
    const res = editing ? updateRoster(editing.id, payload) : addRoster(payload);
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save roster entry.');
      return;
    }
    pushToast({
      title: editing ? 'Shift updated' : 'Shift scheduled',
      description: `${res.data?.refId} — ${res.data?.status}`,
      variant: 'success',
    });
    setModalOpen(false);
  };

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roster
      .filter((r) => {
        if (r.archived) return false;
        if (settings.selectedBranchId !== 'all' && r.branchId !== settings.selectedBranchId) return false;
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (siteFilter !== 'all' && r.siteId !== siteFilter) return false;
        if (q) {
          const site = sites.find((s) => s.id === r.siteId)?.siteName ?? '';
          const guard = guards.find((g) => g.id === (r.replacementGuardId ?? r.guardId))?.alias ?? '';
          if (!`${r.refId} ${site} ${r.postLabel} ${guard} ${r.date} ${r.shift}`.toLowerCase().includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [roster, query, statusFilter, siteFilter, settings.selectedBranchId, sites, guards]);

  const unfilledCount = useMemo(
    () =>
      roster.filter(
        (r) =>
          !r.archived &&
          (settings.selectedBranchId === 'all' || r.branchId === settings.selectedBranchId) &&
          r.status === 'Unfilled'
      ).length,
    [roster, settings.selectedBranchId]
  );

  const selectedSiteObj = sites.find((s) => s.id === form.siteId);
  const guardAlias = (id: string | null) =>
    id ? guards.find((g) => g.id === id)?.alias ?? 'Assigned' : 'Unassigned';
  const siteName = (id: string) => sites.find((s) => s.id === id)?.siteName ?? 'Site';

  const handleExport = () => {
    exportToCSV(
      'leo-secureops-roster',
      ['Ref ID', 'Date', 'Site', 'Post', 'Shift', 'Planned Hrs', 'Guard', 'Replacement', 'Status'],
      filteredList.map((r) => [
        r.refId,
        r.date,
        siteName(r.siteId),
        r.postLabel,
        r.shift,
        r.plannedHours,
        guardAlias(r.guardId),
        r.replacementGuardId ? guardAlias(r.replacementGuardId) : '',
        r.status,
      ])
    );
    pushToast({ title: 'Exported CSV', description: `${filteredList.length} roster entries.`, variant: 'info' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
            Roster & Deployment
          </h1>
          <p className="text-xs text-steel-500 mt-0.5">
            Duty roster matrix with automated overlap detection and uncovered post alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {unfilledCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('Unfilled');
                setViewMode('list');
              }}
              className="badge bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 px-2.5 py-1.5 cursor-pointer hover:bg-red-200"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> {unfilledCount} Unfilled
            </button>
          )}
          <div className="inline-flex rounded-lg border border-steel-200 dark:border-midnight-700 bg-white dark:bg-midnight-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${
                viewMode === 'matrix' ? 'bg-midnight-900 text-white dark:bg-accent-600' : 'text-steel-600 dark:text-steel-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${
                viewMode === 'list' ? 'bg-midnight-900 text-white dark:bg-accent-600' : 'text-steel-600 dark:text-steel-300'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
          </div>
          {canExport && (
            <button type="button" onClick={handleExport} className="btn-secondary btn-sm">
              <Download className="w-3.5 h-3.5" /> Export
            </button>
          )}
          {canCreate && (
            <button type="button" onClick={() => openCreate()} className="btn-accent btn-sm">
              <Plus className="w-3.5 h-3.5" /> Assign Shift
            </button>
          )}
        </div>
      </div>

      {viewMode === 'matrix' ? (
        <div className="card overflow-hidden">
          <div className="card-header flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                className="btn-secondary btn-sm p-1.5"
                aria-label="Previous week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold">
                {formatDate(dates[0], settings.dateFormat)} — {formatDate(dates[6], settings.dateFormat)}
              </span>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="btn-secondary btn-sm p-1.5"
                aria-label="Next week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {weekOffset !== 0 && (
                <button type="button" onClick={() => setWeekOffset(0)} className="btn-ghost btn-sm text-accent-600">
                  Today
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] flex-wrap">
              {SHIFTS.map((sh) => (
                <span key={sh} className={`badge border ${SHIFT_META[sh].colorClass}`}>
                  {SHIFT_META[sh].code} = {sh}
                </span>
              ))}
              <span className="badge border border-dashed border-red-400 text-red-700 bg-red-50 dark:bg-red-950/30 dark:text-red-300">
                Unfilled
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[920px] text-xs">
              <thead>
                <tr className="bg-steel-50 dark:bg-midnight-800/80 border-b border-steel-200 dark:border-midnight-700">
                  <th className="text-left px-3 py-2.5 font-semibold text-steel-600 dark:text-steel-300 w-52 sticky left-0 bg-steel-50 dark:bg-midnight-800 z-10 border-r border-steel-200 dark:border-midnight-700">
                    Site & Contracted Post
                  </th>
                  {dates.map((dt) => (
                    <th
                      key={dt}
                      className={`px-2 py-2.5 text-center font-semibold border-r border-steel-100 dark:border-midnight-800 ${
                        dt === today
                          ? 'bg-accent-50 text-accent-800 dark:bg-accent-950/30 dark:text-accent-300'
                          : 'text-steel-600 dark:text-steel-300'
                      }`}
                    >
                      <div>{dt === today ? 'TODAY' : formatDate(dt).slice(0, 6)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeSites.map((site) =>
                  site.postLabels.slice(0, 3).map((postLabel, pIdx) => (
                    <tr
                      key={`${site.id}-${postLabel}`}
                      className="border-b border-steel-100 dark:border-midnight-800 hover:bg-steel-50/40 dark:hover:bg-midnight-800/20"
                    >
                      <td className="px-3 py-2 sticky left-0 bg-white dark:bg-midnight-900 border-r border-steel-200 dark:border-midnight-700 z-10">
                        {pIdx === 0 && (
                          <div className="font-semibold text-midnight-950 dark:text-white truncate max-w-[190px]">
                            {site.siteName}
                          </div>
                        )}
                        <div className="text-[11px] text-steel-500 flex items-center gap-1">
                          <span>• {postLabel}</span>
                        </div>
                      </td>
                      {dates.map((dt) => {
                        const cellEntries = roster.filter(
                          (r) =>
                            !r.archived &&
                            r.siteId === site.id &&
                            r.postLabel === postLabel &&
                            r.date === dt &&
                            r.status !== 'Cancelled'
                        );
                        return (
                          <td
                            key={dt}
                            className={`p-1.5 align-top border-r border-steel-100 dark:border-midnight-800 min-w-[115px] ${
                              dt === today ? 'bg-accent-50/20 dark:bg-accent-950/10' : ''
                            }`}
                          >
                            <div className="space-y-1">
                              {cellEntries.map((entry) => {
                                const isUnfilled = entry.status === 'Unfilled' || (!entry.guardId && !entry.replacementGuardId);
                                return (
                                  <button
                                    key={entry.id}
                                    type="button"
                                    onClick={() => canEdit && openEdit(entry)}
                                    className={`w-full text-left px-2 py-1 rounded border text-[11px] transition-all ${
                                      isUnfilled
                                        ? 'border-dashed border-red-400 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                                        : `${SHIFT_META[entry.shift].colorClass} hover:opacity-90`
                                    }`}
                                    title={`${entry.refId} • ${entry.status}`}
                                  >
                                    <div className="flex items-center justify-between gap-1 font-semibold">
                                      <span>{SHIFT_META[entry.shift].code}</span>
                                      <span className="truncate flex-1">
                                        {isUnfilled ? 'UNFILLED' : guardAlias(entry.replacementGuardId ?? entry.guardId)}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                              {canCreate && cellEntries.length === 0 && (
                                <button
                                  type="button"
                                  onClick={() => openCreate({ siteId: site.id, postLabel, date: dt })}
                                  className="w-full py-1.5 rounded border border-dashed border-steel-200 dark:border-midnight-700 text-[10px] text-steel-400 hover:border-accent-400 hover:text-accent-600 transition-colors"
                                >
                                  + Assign
                                </button>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="card p-3.5 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-steel-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ref, site, post, guard..."
                className="input pl-9 py-1.5"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input w-auto py-1.5">
              <option value="all">All Statuses</option>
              {ROSTER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className="input w-auto py-1.5">
              <option value="all">All Sites</option>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.siteName}</option>)}
            </select>
            {canEdit && selectedIds.length > 0 && (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs font-medium text-steel-600">{selectedIds.length} selected</span>
                <button
                  type="button"
                  onClick={() => {
                    bulkUpdateRosterStatus(selectedIds, 'Confirmed');
                    setSelectedIds([]);
                    pushToast({ title: 'Bulk confirmed', variant: 'success' });
                  }}
                  className="btn-secondary btn-sm"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    bulkUpdateRosterStatus(selectedIds, 'Cancelled');
                    setSelectedIds([]);
                    pushToast({ title: 'Bulk cancelled', variant: 'info' });
                  }}
                  className="btn-secondary btn-sm text-red-600"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-8">
                      <input
                        type="checkbox"
                        checked={filteredList.length > 0 && selectedIds.length === filteredList.length}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? filteredList.map((r) => r.id) : [])
                        }
                      />
                    </th>
                    <th>Ref ID</th>
                    <th>Site & Post</th>
                    <th>Date</th>
                    <th>Shift</th>
                    <th>Hours</th>
                    <th>Guard</th>
                    <th>Replacement</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredList.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(r.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                            )
                          }
                        />
                      </td>
                      <td className="mono-ref">{r.refId}</td>
                      <td>
                        <div className="text-xs font-semibold">{siteName(r.siteId)}</div>
                        <div className="text-[11px] text-steel-500">{r.postLabel}</div>
                      </td>
                      <td className="text-xs whitespace-nowrap">{formatDate(r.date, settings.dateFormat)}</td>
                      <td>
                        <span className={`badge border ${SHIFT_META[r.shift].colorClass}`}>
                          {SHIFT_META[r.shift].code} • {r.shift}
                        </span>
                      </td>
                      <td className="text-xs">{r.plannedHours}h</td>
                      <td className="text-xs">{guardAlias(r.guardId)}</td>
                      <td className="text-xs text-indigo-600 dark:text-indigo-400">
                        {r.replacementGuardId ? guardAlias(r.replacementGuardId) : '—'}
                      </td>
                      <td><StatusBadge status={r.status} /></td>
                      <td className="text-right">
                        {canEdit && (
                          <button type="button" onClick={() => openEdit(r)} className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800" title="Edit shift">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Shift — ${editing.refId}` : 'Schedule Roster Shift'}
        subtitle="System automatically blocks overlapping shifts for the same guard on the same date."
        size="md"
        footer={
          <>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="roster-form" className="btn-accent btn-sm">
              {editing ? 'Update Shift' : 'Save Shift'}
            </button>
          </>
        }
      >
        <form id="roster-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {formError && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          {liveConflict && !formError && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Overlap detected: guard already scheduled on {liveConflict.shift} shift at {siteName(liveConflict.siteId)} ({liveConflict.refId}).
              </span>
            </div>
          )}
          <div>
            <label className="label">Client Site *</label>
            <select
              className="input"
              value={form.siteId}
              onChange={(e) => {
                const s = sites.find((x) => x.id === e.target.value);
                setForm({ ...form, siteId: e.target.value, postLabel: s?.postLabels[0] ?? 'Main Gate' });
              }}
            >
              {sites.filter((s) => !s.archived).map((s) => (
                <option key={s.id} value={s.id}>{s.siteName} ({branches.find((b) => b.id === s.branchId)?.code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Post Label *</label>
            <select className="input" value={form.postLabel} onChange={(e) => setForm({ ...form, postLabel: e.target.value })}>
              {(selectedSiteObj?.postLabels ?? ['Main Gate']).map((pl) => (
                <option key={pl} value={pl}>{pl}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Date *</label>
            <input type="date" className="input" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div>
            <label className="label">Shift *</label>
            <select className="input" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as ShiftCode })}>
              {SHIFTS.map((sh) => (
                <option key={sh} value={sh}>{sh} ({SHIFT_META[sh].start}–{SHIFT_META[sh].end})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Assigned Guard</label>
            <select className="input" value={form.guardId} onChange={(e) => setForm({ ...form, guardId: e.target.value })}>
              <option value="">— Unassigned (Unfilled) —</option>
              {guards.filter((g) => !g.archived && g.status !== 'Inactive').map((g) => (
                <option key={g.id} value={g.id}>{g.alias} ({g.employeeCode}) — {g.status}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Replacement Guard (Optional)</label>
            <select className="input" value={form.replacementGuardId} onChange={(e) => setForm({ ...form, replacementGuardId: e.target.value })}>
              <option value="">None</option>
              {guards.filter((g) => !g.archived && g.status === 'Active').map((g) => (
                <option key={g.id} value={g.id}>{g.alias} ({g.employeeCode})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Planned Hours</label>
            <input type="number" min={1} max={16} step={0.5} className="input" value={form.plannedHours} onChange={(e) => setForm({ ...form, plannedHours: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as RosterStatus })}>
              {ROSTER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Notes</label>
            <textarea rows={2} className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Handover or relief notes..." />
          </div>
          {!liveConflict && (form.guardId || form.replacementGuardId) && (
            <div className="sm:col-span-2 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> No shift overlap conflicts detected.
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
};
