import React, { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Building2,
  Eye,
  Pencil,
  Copy,
  Archive,
  RotateCcw,
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../data/permissions';
import type { ClientSite, SiteStatus } from '../types/models';
import { exportToCSV, formatDate, formatINR, todayISO } from '../utils/format';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

const SITE_STATUSES: SiteStatus[] = ['Active', 'Onboarding', 'Renewal Due', 'Suspended', 'Archived'];

export const ClientsSitesPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <ClientSiteDetailPage siteId={id} />;
  return <ClientSiteListView />;
};

const ClientSiteListView: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { sites, branches, settings, addSite, updateSite, archiveSite, duplicateSite, pushToast } =
    useAppStore();

  const role = settings.activeRole;
  const canCreate = hasPermission(role, 'clients', 'create');
  const canEdit = hasPermission(role, 'clients', 'edit');
  const canArchive = hasPermission(role, 'clients', 'archive');
  const canExport = hasPermission(role, 'clients', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') ?? 'all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'updatedAt' | 'clientName' | 'postCount' | 'contractRatePerHour' | 'renewalDate'>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientSite | null>(null);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    clientName: '',
    siteName: '',
    address: '',
    branchId: branches[0]?.id ?? 'br_chn',
    postCount: 2,
    postLabelsText: 'Main Gate, Perimeter Check',
    shiftRequirements: '24x7 rotational coverage across Morning, Afternoon, and Night shifts.',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    contractRatePerHour: 220,
    renewalDate: todayISO(),
    status: 'Active' as SiteStatus,
    notes: '',
  });

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setForm({
      clientName: '',
      siteName: '',
      address: '',
      branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? 'br_chn',
      postCount: 2,
      postLabelsText: 'Main Gate, Lobby Desk',
      shiftRequirements: '24x7 rotational coverage across Morning, Afternoon, and Night shifts.',
      contactName: '',
      contactPhone: '+91 98400 00000',
      contactEmail: '',
      contractRatePerHour: 220,
      renewalDate: '2027-06-30',
      status: 'Active',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (site: ClientSite) => {
    setEditing(site);
    setFormError('');
    setForm({
      clientName: site.clientName,
      siteName: site.siteName,
      address: site.address,
      branchId: site.branchId,
      postCount: site.postCount,
      postLabelsText: site.postLabels.join(', '),
      shiftRequirements: site.shiftRequirements,
      contactName: site.contactName,
      contactPhone: site.contactPhone,
      contactEmail: site.contactEmail,
      contractRatePerHour: site.contractRatePerHour,
      renewalDate: site.renewalDate,
      status: site.status,
      notes: site.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.clientName.trim() || !form.siteName.trim() || !form.address.trim()) {
      setFormError('Client name, site name, and address are required.');
      return;
    }
    if (form.postCount < 1) {
      setFormError('Post count must be at least 1.');
      return;
    }
    if (form.contractRatePerHour < 0) {
      setFormError('Contract rate cannot be negative.');
      return;
    }
    const postLabels = form.postLabelsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const monthlyContractValue = Math.round(form.postCount * 8 * 30 * form.contractRatePerHour);

    if (editing) {
      const res = updateSite(editing.id, {
        clientName: form.clientName.trim(),
        siteName: form.siteName.trim(),
        address: form.address.trim(),
        branchId: form.branchId,
        postCount: Number(form.postCount),
        postLabels: postLabels.length > 0 ? postLabels : editing.postLabels,
        shiftRequirements: form.shiftRequirements.trim(),
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone.trim(),
        contactEmail: form.contactEmail.trim(),
        contractRatePerHour: Number(form.contractRatePerHour),
        monthlyContractValue,
        renewalDate: form.renewalDate,
        status: form.status,
        notes: form.notes.trim(),
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Failed to update site.');
        return;
      }
      pushToast({ title: 'Site updated', description: `${form.siteName} saved locally.`, variant: 'success' });
    } else {
      const res = addSite({
        clientName: form.clientName.trim(),
        siteName: form.siteName.trim(),
        address: form.address.trim(),
        branchId: form.branchId,
        postCount: Number(form.postCount),
        postLabels,
        shiftRequirements: form.shiftRequirements.trim(),
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone.trim(),
        contactEmail: form.contactEmail.trim(),
        contractRatePerHour: Number(form.contractRatePerHour),
        monthlyContractValue,
        renewalDate: form.renewalDate,
        status: form.status,
        notes: form.notes.trim(),
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Failed to create site.');
        return;
      }
      pushToast({ title: 'Site contract created', description: `${res.data?.refId} added.`, variant: 'success' });
    }
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sites
      .filter((s) => {
        if (!showArchived && s.archived) return false;
        if (settings.selectedBranchId !== 'all' && s.branchId !== settings.selectedBranchId) return false;
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (q) {
          const hay = `${s.refId} ${s.clientName} ${s.siteName} ${s.address} ${s.contactName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortBy];
        const bv = b[sortBy];
        const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [sites, query, statusFilter, showArchived, settings.selectedBranchId, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const handleExport = () => {
    exportToCSV(
      'leo-secureops-clients-sites',
      ['Ref ID', 'Client', 'Site Name', 'Address', 'Posts', 'Shift Requirements', 'Contact', 'Rate/Hr (INR)', 'Monthly Est (INR)', 'Renewal', 'Status'],
      filtered.map((s) => [
        s.refId,
        s.clientName,
        s.siteName,
        s.address,
        s.postCount,
        s.shiftRequirements,
        `${s.contactName} (${s.contactPhone})`,
        s.contractRatePerHour,
        s.monthlyContractValue,
        s.renewalDate,
        s.status,
      ])
    );
    pushToast({ title: 'Exported CSV', description: `${filtered.length} site record(s) exported.`, variant: 'info' });
  };

  const branchName = (id: string) => branches.find((b) => b.id === id)?.code ?? id;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
            Clients & Sites
          </h1>
          <p className="text-xs text-steel-500 mt-0.5">
            Site contracts, post counts, shift requirements, and renewal schedules.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canExport && (
            <button type="button" onClick={handleExport} className="btn-secondary btn-sm">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          )}
          {canCreate && (
            <button type="button" onClick={openCreate} className="btn-accent btn-sm">
              <Plus className="w-3.5 h-3.5" /> Add Client Site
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
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search reference ID, client, site, address..."
            className="input pl-9 py-1.5"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="input w-auto py-1.5"
          aria-label="Filter by site status"
        >
          <option value="all">All Statuses</option>
          {SITE_STATUSES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs text-steel-600 dark:text-steel-300 cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-steel-300"
          />
          Show archived
        </label>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {paged.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No client sites match"
            description="Try clearing filters or add a new site contract."
            action={
              canCreate ? (
                <button type="button" onClick={openCreate} className="btn-accent btn-sm">
                  <Plus className="w-3.5 h-3.5" /> Add Client Site
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ref ID</th>
                  <th className="cursor-pointer select-none" onClick={() => toggleSort('clientName')}>
                    Client & Site
                  </th>
                  <th>Address</th>
                  <th className="cursor-pointer select-none" onClick={() => toggleSort('postCount')}>
                    Posts
                  </th>
                  <th>Contact</th>
                  <th className="cursor-pointer select-none" onClick={() => toggleSort('contractRatePerHour')}>
                    Rate / Hr
                  </th>
                  <th className="cursor-pointer select-none" onClick={() => toggleSort('renewalDate')}>
                    Renewal
                  </th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((s) => (
                  <tr key={s.id}>
                    <td className="mono-ref">{s.refId}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => navigate(`/clients-sites/${s.id}`)}
                        className="text-left group"
                      >
                        <div className="font-semibold text-midnight-950 dark:text-white group-hover:text-accent-600 text-xs">
                          {s.clientName}
                        </div>
                        <div className="text-[11px] text-steel-500">
                          {s.siteName} • <span className="font-mono">{branchName(s.branchId)}</span>
                        </div>
                      </button>
                    </td>
                    <td className="text-xs text-steel-600 dark:text-steel-300 max-w-[210px] truncate">
                      {s.address}
                    </td>
                    <td className="text-xs font-semibold">{s.postCount}</td>
                    <td className="text-xs">
                      <div>{s.contactName}</div>
                      <div className="text-[11px] text-steel-500">{s.contactPhone}</div>
                    </td>
                    <td className="text-xs font-semibold">
                      {formatINR(s.contractRatePerHour, settings.currencySymbol)}
                    </td>
                    <td className="text-xs whitespace-nowrap">{formatDate(s.renewalDate, settings.dateFormat)}</td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/clients-sites/${s.id}`)}
                          className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800 text-steel-600 dark:text-steel-300"
                          title="View details"
                          aria-label="View site details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800 text-steel-600 dark:text-steel-300"
                            title="Edit site"
                            aria-label="Edit site"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              const r = duplicateSite(s.id);
                              if (r.ok) pushToast({ title: 'Site duplicated', description: r.data?.refId, variant: 'info' });
                            }}
                            className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800 text-steel-600 dark:text-steel-300"
                            title="Duplicate"
                            aria-label="Duplicate site"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canArchive && (
                          <button
                            type="button"
                            onClick={() => {
                              archiveSite(s.id, !s.archived);
                              pushToast({
                                title: s.archived ? 'Site restored' : 'Site archived',
                                description: s.siteName,
                                variant: 'info',
                              });
                            }}
                            className="p-1.5 rounded hover:bg-steel-100 dark:hover:bg-midnight-800 text-steel-600 dark:text-steel-300"
                            title={s.archived ? 'Restore' : 'Archive'}
                            aria-label={s.archived ? 'Restore site' : 'Archive site'}
                          >
                            {s.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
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
        {/* Pagination */}
        <div className="px-4 py-3 border-t border-steel-100 dark:border-midnight-800 flex items-center justify-between text-xs text-steel-500">
          <span>
            Showing {paged.length} of {filtered.length} site(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="btn-secondary btn-sm"
            >
              Prev
            </button>
            <span>
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="btn-secondary btn-sm"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Site — ${editing.refId}` : 'New Client Site Contract'}
        subtitle="Define contracted posts, shift coverage requirements, and hourly billing rate."
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="site-form" className="btn-accent btn-sm">
              {editing ? 'Save Changes' : 'Create Site'}
            </button>
          </>
        }
      >
        <form id="site-form" onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {formError && (
            <div className="md:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300">
              {formError}
            </div>
          )}
          <div>
            <label className="label">Client Name *</label>
            <input
              className="input"
              required
              value={form.clientName}
              onChange={(e) => setForm({ ...form, clientName: e.target.value })}
              placeholder="e.g., Apollo Tech Park"
            />
          </div>
          <div>
            <label className="label">Site / Building Name *</label>
            <input
              className="input"
              required
              value={form.siteName}
              onChange={(e) => setForm({ ...form, siteName: e.target.value })}
              placeholder="e.g., Block B Entrance"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Address *</label>
            <input
              className="input"
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, Area, City, PIN (Tamil Nadu)"
            />
          </div>
          <div>
            <label className="label">Branch</label>
            <select
              className="input"
              value={form.branchId}
              onChange={(e) => setForm({ ...form, branchId: e.target.value })}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select
              className="input"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as SiteStatus })}
            >
              {SITE_STATUSES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Post Count *</label>
            <input
              type="number"
              min={1}
              className="input"
              value={form.postCount}
              onChange={(e) => setForm({ ...form, postCount: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Contract Rate / Hour (₹) *</label>
            <input
              type="number"
              min={0}
              className="input"
              value={form.contractRatePerHour}
              onChange={(e) => setForm({ ...form, contractRatePerHour: Number(e.target.value) })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Post Labels (comma separated)</label>
            <input
              className="input"
              value={form.postLabelsText}
              onChange={(e) => setForm({ ...form, postLabelsText: e.target.value })}
              placeholder="Main Gate, Lobby Desk, Parking B1"
            />
          </div>
          <div>
            <label className="label">Contact Person</label>
            <input
              className="input"
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              placeholder="Facility manager name"
            />
          </div>
          <div>
            <label className="label">Contact Phone</label>
            <input
              className="input"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              placeholder="+91 98400 00000"
            />
          </div>
          <div>
            <label className="label">Contact Email</label>
            <input
              type="email"
              className="input"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              placeholder="ops@client-demo.in"
            />
          </div>
          <div>
            <label className="label">Renewal Date</label>
            <input
              type="date"
              className="input"
              value={form.renewalDate}
              onChange={(e) => setForm({ ...form, renewalDate: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Shift Requirements</label>
            <textarea
              rows={2}
              className="input"
              value={form.shiftRequirements}
              onChange={(e) => setForm({ ...form, shiftRequirements: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">Notes (record-only demo)</label>
            <textarea
              rows={2}
              className="input"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};

const ClientSiteDetailPage: React.FC<{ siteId: string }> = ({ siteId }) => {
  const navigate = useNavigate();
  const { sites, branches, roster, incidents, billing, guards, settings } = useAppStore();
  const site = sites.find((s) => s.id === siteId);

  if (!site) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-semibold">Client site not found.</p>
        <button type="button" onClick={() => navigate('/clients-sites')} className="btn-secondary btn-sm mt-3">
          <ArrowLeft className="w-4 h-4" /> Back to Clients & Sites
        </button>
      </div>
    );
  }

  const branch = branches.find((b) => b.id === site.branchId);
  const linkedRoster = roster.filter((r) => r.siteId === site.id && !r.archived).slice(0, 10);
  const linkedIncidents = incidents.filter((i) => i.siteId === site.id && !i.archived);
  const linkedBills = billing.filter((b) => b.siteId === site.id && b.type === 'Client Invoice');
  const guardAlias = (gid: string | null) => (gid ? guards.find((g) => g.id === gid)?.alias ?? 'Assigned' : 'Unassigned');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/clients-sites')}
            className="btn-secondary btn-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="mono-ref">{site.refId}</span>
              <StatusBadge status={site.status} />
            </div>
            <h1 className="text-xl font-bold text-midnight-950 dark:text-white mt-0.5">
              {site.clientName} — {site.siteName}
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/roster?siteId=${site.id}`)}
          className="btn-accent btn-sm"
        >
          View Site Roster
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 space-y-3 lg:col-span-1">
          <h2 className="text-sm font-semibold">Contract Summary</h2>
          <div className="text-xs space-y-2">
            <div className="flex items-start gap-2 text-steel-600 dark:text-steel-300">
              <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-accent-600" />
              <span>{site.address}</span>
            </div>
            <div className="flex items-center gap-2 text-steel-600 dark:text-steel-300">
              <Phone className="w-3.5 h-3.5 text-accent-600" />
              <span>{site.contactName} — {site.contactPhone}</span>
            </div>
            <div className="flex items-center gap-2 text-steel-600 dark:text-steel-300">
              <Mail className="w-3.5 h-3.5 text-accent-600" />
              <span>{site.contactEmail || '—'}</span>
            </div>
          </div>
          <div className="border-t border-steel-100 dark:border-midnight-800 pt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-steel-500">Branch</div>
              <div className="font-semibold">{branch?.name}</div>
            </div>
            <div>
              <div className="text-steel-500">Contracted Posts</div>
              <div className="font-semibold">{site.postCount}</div>
            </div>
            <div>
              <div className="text-steel-500">Rate / Hour</div>
              <div className="font-semibold">{formatINR(site.contractRatePerHour, settings.currencySymbol)}</div>
            </div>
            <div>
              <div className="text-steel-500">Est. Monthly</div>
              <div className="font-semibold">{formatINR(site.monthlyContractValue, settings.currencySymbol)}</div>
            </div>
            <div>
              <div className="text-steel-500">Renewal Date</div>
              <div className="font-semibold">{formatDate(site.renewalDate, settings.dateFormat)}</div>
            </div>
          </div>
          <div className="border-t border-steel-100 dark:border-midnight-800 pt-3">
            <div className="text-[11px] font-semibold uppercase text-steel-500 mb-1.5">Posts</div>
            <div className="flex flex-wrap gap-1.5">
              {site.postLabels.map((pl) => (
                <span key={pl} className="badge bg-steel-100 dark:bg-midnight-800 text-midnight-800 dark:text-steel-200">
                  {pl}
                </span>
              ))}
            </div>
          </div>
          <div className="border-t border-steel-100 dark:border-midnight-800 pt-3 text-xs">
            <div className="text-[11px] font-semibold uppercase text-steel-500 mb-1">Shift Requirements</div>
            <p className="text-steel-600 dark:text-steel-300 leading-relaxed">{site.shiftRequirements}</p>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="card">
            <div className="card-header">
              <h2 className="text-sm font-semibold">Recent & Upcoming Roster ({linkedRoster.length})</h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Date</th>
                    <th>Post</th>
                    <th>Shift</th>
                    <th>Guard</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {linkedRoster.map((r) => (
                    <tr key={r.id}>
                      <td className="mono-ref">{r.refId}</td>
                      <td className="text-xs">{formatDate(r.date, settings.dateFormat)}</td>
                      <td className="text-xs">{r.postLabel}</td>
                      <td className="text-xs">{r.shift}</td>
                      <td className="text-xs">{guardAlias(r.replacementGuardId ?? r.guardId)}</td>
                      <td><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                  {linkedRoster.length === 0 && (
                    <tr><td colSpan={6} className="text-center py-4 text-xs text-steel-500">No shifts scheduled yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card">
              <div className="card-header">
                <h2 className="text-sm font-semibold">Linked Incidents ({linkedIncidents.length})</h2>
              </div>
              <div className="p-3 space-y-2">
                {linkedIncidents.length === 0 ? (
                  <p className="text-xs text-steel-500 py-2 text-center">No incidents recorded.</p>
                ) : (
                  linkedIncidents.map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => navigate(`/incidents/${inc.id}`)}
                      className="w-full text-left p-2.5 rounded-lg border border-steel-100 dark:border-midnight-800 hover:border-accent-400 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="mono-ref">{inc.refId}</span>
                        <StatusBadge status={inc.status} />
                      </div>
                      <div className="font-medium mt-1">{inc.category}</div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="text-sm font-semibold">Client Invoices ({linkedBills.length})</h2>
              </div>
              <div className="p-3 space-y-2">
                {linkedBills.length === 0 ? (
                  <p className="text-xs text-steel-500 py-2 text-center">No invoices generated yet.</p>
                ) : (
                  linkedBills.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => navigate(`/billing/${b.id}`)}
                      className="w-full text-left p-2.5 rounded-lg border border-steel-100 dark:border-midnight-800 hover:border-accent-400 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="mono-ref">{b.refId}</span>
                        <StatusBadge status={b.status} />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-steel-500">{b.invoicePeriodLabel}</span>
                        <span className="font-semibold">{formatINR(b.payable, settings.currencySymbol)}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
