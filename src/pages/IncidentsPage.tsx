import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  LayoutGrid,
  List,
  ArrowLeft,
  AlertTriangle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../data/permissions';
import type { IncidentCategory, IncidentPriority, IncidentStatus } from '../types/models';
import { exportToCSV, formatDateTime, todayISO } from '../utils/format';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';

const CATEGORIES: IncidentCategory[] = [
  'Access Control',
  'Unscheduled Absence',
  'Safety Observation',
  'Property Notice',
  'Visitor Log Issue',
  'Patrol Exception',
  'Client Request',
];
const PRIORITIES: IncidentPriority[] = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES: IncidentStatus[] = ['Open', 'Investigating', 'Escalated', 'Resolved', 'Closed'];

export const IncidentsPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <IncidentDetailPage incidentId={id} />;
  return <IncidentListView />;
};

const IncidentListView: React.FC = () => {
  const navigate = useNavigate();
  const { incidents, sites, guards, settings, addIncident, transitionIncidentStatus, pushToast } =
    useAppStore();

  const role = settings.activeRole;
  const canCreate = hasPermission(role, 'incidents', 'create');
  const canEdit = hasPermission(role, 'incidents', 'edit');
  const canExport = hasPermission(role, 'incidents', 'export');

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('kanban');
  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    siteId: sites[0]?.id ?? '',
    category: 'Safety Observation' as IncidentCategory,
    timeRecorded: `${todayISO()}T09:00`,
    description: '',
    ownerAlias: settings.activeUserAlias,
    reportedByGuardId: '',
    priority: 'Medium' as IncidentPriority,
    resolution: '',
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const site = sites.find((s) => s.id === form.siteId);
    if (!site || !form.description.trim()) {
      setFormError('Site and description are required.');
      return;
    }
    const res = addIncident({
      siteId: site.id,
      branchId: site.branchId,
      category: form.category,
      timeRecorded: form.timeRecorded,
      description: form.description.trim(),
      ownerAlias: form.ownerAlias.trim() || settings.activeUserAlias,
      reportedByGuardId: form.reportedByGuardId || null,
      priority: form.priority,
      resolution: form.resolution.trim(),
      status: 'Open',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not record incident.');
      return;
    }
    pushToast({ title: 'Incident recorded', description: res.data?.refId, variant: 'success' });
    setModalOpen(false);
    setForm({ ...form, description: '', resolution: '' });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents.filter((i) => {
      if (i.archived) return false;
      if (settings.selectedBranchId !== 'all' && i.branchId !== settings.selectedBranchId) return false;
      if (priorityFilter !== 'all' && i.priority !== priorityFilter) return false;
      if (q) {
        const s = sites.find((x) => x.id === i.siteId)?.siteName ?? '';
        if (!`${i.refId} ${s} ${i.category} ${i.description} ${i.ownerAlias}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [incidents, query, priorityFilter, settings.selectedBranchId, sites]);

  const siteName = (id: string) => sites.find((s) => s.id === id)?.siteName ?? 'Site';

  const handleExport = () => {
    exportToCSV(
      'leo-secureops-incidents',
      ['Ref ID', 'Site', 'Category', 'Recorded', 'Priority', 'Owner', 'Status', 'Description', 'Resolution'],
      filtered.map((i) => [
        i.refId,
        siteName(i.siteId),
        i.category,
        i.timeRecorded,
        i.priority,
        i.ownerAlias,
        i.status,
        i.description,
        i.resolution,
      ])
    );
    pushToast({ title: 'Exported CSV', description: `${filtered.length} incident record(s).`, variant: 'info' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
            Incidents & Follow-up
          </h1>
          <p className="text-xs text-steel-500 mt-0.5">
            Internal incident log and escalation tracking (record-only operational notes; no tactical details).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-steel-200 dark:border-midnight-700 bg-white dark:bg-midnight-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${viewMode === 'kanban' ? 'bg-midnight-900 text-white dark:bg-accent-600' : 'text-steel-600 dark:text-steel-300'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${viewMode === 'list' ? 'bg-midnight-900 text-white dark:bg-accent-600' : 'text-steel-600 dark:text-steel-300'}`}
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
            <button type="button" onClick={() => setModalOpen(true)} className="btn-accent btn-sm">
              <Plus className="w-3.5 h-3.5" /> Log Incident
            </button>
          )}
        </div>
      </div>

      <div className="card p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-steel-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ref, site, category, description..." className="input pl-9 py-1.5" />
        </div>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="input w-auto py-1.5">
          <option value="all">All Priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5 overflow-x-auto">
          {STATUSES.map((st) => {
            const colItems = filtered.filter((i) => i.status === st);
            return (
              <div key={st} className="bg-steel-100/70 dark:bg-midnight-900/70 border border-steel-200 dark:border-midnight-700 rounded-xl p-3 flex flex-col gap-2.5 min-h-[280px]">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-midnight-900 dark:text-white">{st}</span>
                  <span className="badge bg-white dark:bg-midnight-800 text-steel-600 dark:text-steel-300 border border-steel-200 dark:border-midnight-700">
                    {colItems.length}
                  </span>
                </div>
                {colItems.map((inc) => (
                  <div key={inc.id} className="card p-3 space-y-2 hover:border-accent-400 transition-colors">
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/incidents/${inc.id}`)}
                        className="mono-ref hover:text-accent-600"
                      >
                        {inc.refId}
                      </button>
                      <StatusBadge status={inc.priority} />
                    </div>
                    <div className="text-xs font-semibold text-midnight-950 dark:text-white">
                      {inc.category}
                    </div>
                    <p className="text-[11px] text-steel-600 dark:text-steel-300 line-clamp-2">
                      {inc.description}
                    </p>
                    <div className="text-[10px] text-steel-500 pt-1 border-t border-steel-100 dark:border-midnight-800">
                      {siteName(inc.siteId)}
                    </div>
                    {canEdit && (
                      <select
                        value={inc.status}
                        onChange={(e) => {
                          transitionIncidentStatus(inc.id, e.target.value as IncidentStatus);
                          pushToast({ title: `Moved to ${e.target.value}`, description: inc.refId, variant: 'info' });
                        }}
                        className="input py-1 text-[11px]"
                        aria-label={`Change status for ${inc.refId}`}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    )}
                  </div>
                ))}
                {colItems.length === 0 && (
                  <div className="text-[11px] text-steel-400 text-center py-6">No records</div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ref ID</th>
                  <th>Site</th>
                  <th>Category</th>
                  <th>Recorded</th>
                  <th>Description</th>
                  <th>Owner</th>
                  <th>Priority</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inc) => (
                  <tr key={inc.id} onClick={() => navigate(`/incidents/${inc.id}`)} className="cursor-pointer">
                    <td className="mono-ref">{inc.refId}</td>
                    <td className="text-xs font-medium">{siteName(inc.siteId)}</td>
                    <td className="text-xs">{inc.category}</td>
                    <td className="text-xs whitespace-nowrap">{formatDateTime(inc.timeRecorded)}</td>
                    <td className="text-xs max-w-[260px] truncate text-steel-600 dark:text-steel-300">{inc.description}</td>
                    <td className="text-xs">{inc.ownerAlias}</td>
                    <td><StatusBadge status={inc.priority} /></td>
                    <td><StatusBadge status={inc.status} /></td>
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
        title="Log Internal Incident"
        subtitle="Record-only operational documentation. No external dispatch occurs."
        size="md"
        footer={
          <>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="inc-form" className="btn-accent btn-sm">Record Incident</button>
          </>
        }
      >
        <form id="inc-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {formError && <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 text-xs text-red-700 border border-red-200">{formError}</div>}
          <div>
            <label className="label">Site *</label>
            <select className="input" value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
              {sites.filter((s) => !s.archived).map((s) => <option key={s.id} value={s.id}>{s.siteName}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Category</label>
            <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as IncidentCategory })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Priority</label>
            <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as IncidentPriority })}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Time Recorded</label>
            <input type="datetime-local" className="input" value={form.timeRecorded} onChange={(e) => setForm({ ...form, timeRecorded: e.target.value })} />
          </div>
          <div>
            <label className="label">Owner</label>
            <input className="input" value={form.ownerAlias} onChange={(e) => setForm({ ...form, ownerAlias: e.target.value })} />
          </div>
          <div>
            <label className="label">Reported By Guard (Optional)</label>
            <select className="input" value={form.reportedByGuardId} onChange={(e) => setForm({ ...form, reportedByGuardId: e.target.value })}>
              <option value="">None / Supervisor</option>
              {guards.map((g) => <option key={g.id} value={g.id}>{g.alias}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Description *</label>
            <textarea rows={3} required className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe operational issue factually..." />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Initial Follow-up / Resolution Note</label>
            <input className="input" value={form.resolution} onChange={(e) => setForm({ ...form, resolution: e.target.value })} />
          </div>
        </form>
      </Modal>
    </div>
  );
};

const IncidentDetailPage: React.FC<{ incidentId: string }> = ({ incidentId }) => {
  const navigate = useNavigate();
  const { incidents, sites, guards, settings, transitionIncidentStatus, pushToast } = useAppStore();
  const inc = incidents.find((i) => i.id === incidentId);
  const [resolutionDraft, setResolutionDraft] = useState(inc?.resolution ?? '');

  if (!inc) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-semibold">Incident not found.</p>
        <button type="button" onClick={() => navigate('/incidents')} className="btn-secondary btn-sm mt-3">
          <ArrowLeft className="w-4 h-4" /> Back to Incidents
        </button>
      </div>
    );
  }

  const site = sites.find((s) => s.id === inc.siteId);
  const reporter = inc.reportedByGuardId ? guards.find((g) => g.id === inc.reportedByGuardId) : null;
  const canEdit = hasPermission(settings.activeRole, 'incidents', 'edit');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate('/incidents')} className="btn-secondary btn-sm">
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
        <div>
          <div className="flex items-center gap-2">
            <span className="mono-ref">{inc.refId}</span>
            <StatusBadge status={inc.priority} />
            <StatusBadge status={inc.status} />
          </div>
          <h1 className="text-xl font-bold text-midnight-950 dark:text-white mt-0.5 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-accent-600" /> {inc.category}
          </h1>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2 space-y-4 text-xs">
          <div>
            <div className="text-[11px] font-semibold uppercase text-steel-500 mb-1">Description</div>
            <p className="text-sm text-midnight-900 dark:text-steel-100 leading-relaxed">{inc.description}</p>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase text-steel-500 mb-1">Resolution / Follow-up Notes</div>
            {canEdit ? (
              <div className="space-y-2">
                <textarea rows={3} className="input" value={resolutionDraft} onChange={(e) => setResolutionDraft(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  {STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        transitionIncidentStatus(inc.id, st, resolutionDraft);
                        pushToast({ title: `Updated to ${st}`, description: inc.refId, variant: 'success' });
                      }}
                      className={st === inc.status ? 'btn-accent btn-sm' : 'btn-secondary btn-sm'}
                    >
                      Mark {st}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-steel-600 dark:text-steel-300">{inc.resolution || '—'}</p>
            )}
          </div>
        </div>
        <div className="card p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Record Details</h2>
          <div><span className="text-steel-500 block">Site</span><span className="font-semibold">{site?.clientName} — {site?.siteName}</span></div>
          <div><span className="text-steel-500 block">Time Recorded</span><span className="font-semibold">{formatDateTime(inc.timeRecorded)}</span></div>
          <div><span className="text-steel-500 block">Owner</span><span className="font-semibold">{inc.ownerAlias}</span></div>
          <div><span className="text-steel-500 block">Reported By</span><span className="font-semibold">{reporter ? `${reporter.alias} (${reporter.employeeCode})` : 'Supervisor'}</span></div>
        </div>
      </div>
    </div>
  );
};
