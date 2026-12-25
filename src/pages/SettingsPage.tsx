import React, { useState } from 'react';
import {
  Building2,
  ShieldAlert,
  Download,
  Upload,
  RotateCcw,
  Save,
  Plus,
  History,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_META, ROLE_PERMISSIONS } from '../data/permissions';
import type { ModuleKey, UserRole } from '../types/models';
import { formatDateTime, parseCSVText } from '../utils/format';
import { ConfirmDialog } from '../components/ui/Modal';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    branches,
    activity,
    updateSettings,
    switchRole,
    addBranch,
    addSite,
    exportSnapshotJSON,
    importSnapshotJSON,
    resetDemoData,
    pushToast,
  } = useAppStore();

  const [tab, setTab] = useState<'profile' | 'branches' | 'roles' | 'policies' | 'data' | 'activity'>('profile');
  const [profile, setProfile] = useState({
    companyName: settings.companyName,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    gstDemoLabel: settings.gstDemoLabel,
    dateFormat: settings.dateFormat,
    operatingHoursLabel: settings.operatingHoursLabel,
  });

  const [policies, setPolicies] = useState({
    defaultGstPercent: settings.defaultGstPercent,
    overtimeThresholdHours: settings.overtimeThresholdHours,
    overtimeMultiplier: settings.overtimeMultiplier,
    sitePrefix: settings.refPrefixes.site,
    guardPrefix: settings.refPrefixes.guard,
    rosterPrefix: settings.refPrefixes.roster,
    attendancePrefix: settings.refPrefixes.attendance,
  });

  const [newBranch, setNewBranch] = useState({ code: '', name: '', city: '', phone: '+91 44 0000 0000', managerAlias: '' });
  const [resetOpen, setResetOpen] = useState(false);
  const [importError, setImportError] = useState('');
  const [csvPreview, setCsvPreview] = useState<{ headers: string[]; rows: string[][] } | null>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(profile);
    pushToast({ title: 'Business profile saved', description: 'Printouts and headers updated.', variant: 'success' });
  };

  const handleSavePolicies = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      defaultGstPercent: Number(policies.defaultGstPercent),
      overtimeThresholdHours: Number(policies.overtimeThresholdHours),
      overtimeMultiplier: Number(policies.overtimeMultiplier),
      refPrefixes: {
        ...settings.refPrefixes,
        site: policies.sitePrefix.toUpperCase() || 'SITE',
        guard: policies.guardPrefix.toUpperCase() || 'GRD',
        roster: policies.rosterPrefix.toUpperCase() || 'RST',
        attendance: policies.attendancePrefix.toUpperCase() || 'ATT',
      },
    });
    pushToast({ title: 'Policies updated', description: 'Billing & numbering rules saved.', variant: 'success' });
  };

  const handleDownloadBackup = () => {
    const json = exportSnapshotJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leo-secureops-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Backup downloaded', description: 'JSON snapshot saved locally.', variant: 'success' });
  };

  const handleRestoreJSON = async (file: File | undefined) => {
    if (!file) return;
    setImportError('');
    const text = await file.text();
    const res = importSnapshotJSON(text);
    if (!res.ok) {
      setImportError(res.error ?? 'Invalid JSON backup.');
      return;
    }
    pushToast({ title: 'Backup restored', description: 'All local modules reloaded.', variant: 'success' });
  };

  const handleCSVFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCsvPreview(parseCSVText(text));
  };

  const handleImportCSVSites = () => {
    if (!csvPreview) return;
    let imported = 0;
    for (const row of csvPreview.rows) {
      const clientName = row[0] ?? '';
      const siteName = row[1] ?? '';
      const address = row[2] ?? 'Chennai, Tamil Nadu';
      const postCount = Number(row[3]) || 2;
      const rate = Number(row[4]) || 200;
      if (!clientName || !siteName) continue;
      const res = addSite({
        clientName,
        siteName,
        address,
        branchId: branches[0]?.id ?? 'br_chn',
        postCount,
        postLabels: ['Main Gate', 'Post 2'].slice(0, Math.max(1, postCount)),
        shiftRequirements: 'Imported via CSV demo tool.',
        contactName: 'Facility Contact',
        contactPhone: '+91 98400 00000',
        contactEmail: '',
        contractRatePerHour: rate,
        monthlyContractValue: postCount * 8 * 30 * rate,
        renewalDate: '2027-06-30',
        status: 'Onboarding',
      });
      if (res.ok) imported++;
    }
    setCsvPreview(null);
    pushToast({ title: `Imported ${imported} site(s)`, description: 'Added from CSV preview.', variant: 'success' });
  };

  const tabs = [
    { key: 'profile', label: 'Business Profile', icon: Building2 },
    { key: 'branches', label: 'Branches', icon: Building2 },
    { key: 'roles', label: 'Roles & Permissions', icon: ShieldAlert },
    { key: 'policies', label: 'Rates & Numbering', icon: Save },
    { key: 'data', label: 'Backup, Import & Reset', icon: Download },
    { key: 'activity', label: 'Activity History', icon: History },
  ] as const;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
          Settings & Administration
        </h1>
        <p className="text-xs text-steel-500 mt-0.5">
          Local browser configuration for LEO SecureOps demo. Permissions are simulated frontend controls only.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-steel-200 dark:border-midnight-700 pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === t.key
                  ? 'bg-midnight-900 text-white dark:bg-accent-600'
                  : 'text-steel-600 dark:text-steel-300 hover:bg-steel-100 dark:hover:bg-midnight-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="card p-5 max-w-3xl grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label">Company Name (affects printouts)</label>
            <input className="input" value={profile.companyName} onChange={(e) => setProfile({ ...profile, companyName: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Head Office Address</label>
            <input className="input" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="input" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
          </div>
          <div>
            <label className="label">GST Label (Demo Only)</label>
            <input className="input font-mono" value={profile.gstDemoLabel} onChange={(e) => setProfile({ ...profile, gstDemoLabel: e.target.value })} />
          </div>
          <div>
            <label className="label">Date Display Format</label>
            <select className="input" value={profile.dateFormat} onChange={(e) => setProfile({ ...profile, dateFormat: e.target.value as typeof profile.dateFormat })}>
              <option value="DD MMM YYYY">DD MMM YYYY (25 Dec 2026)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY (25/12/2026)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-25)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Operating Hours Label</label>
            <input className="input" value={profile.operatingHoursLabel} onChange={(e) => setProfile({ ...profile, operatingHoursLabel: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="btn-accent btn-sm"><Save className="w-3.5 h-3.5" /> Save Profile</button>
          </div>
        </form>
      )}

      {tab === 'branches' && (
        <div className="space-y-4 max-w-4xl">
          <div className="card overflow-hidden">
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Code</th><th>Branch Name</th><th>City</th><th>Manager</th><th>Phone</th></tr></thead>
                <tbody>
                  {branches.map((b) => (
                    <tr key={b.id}>
                      <td className="mono-ref">{b.code}</td>
                      <td className="text-xs font-semibold">{b.name}</td>
                      <td className="text-xs">{b.city}, {b.state}</td>
                      <td className="text-xs">{b.managerAlias}</td>
                      <td className="text-xs">{b.phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = addBranch({ ...newBranch, state: 'Tamil Nadu', active: true });
              if (!res.ok) {
                pushToast({ title: 'Error', description: res.error, variant: 'error' });
                return;
              }
              setNewBranch({ code: '', name: '', city: '', phone: '+91 44 0000 0000', managerAlias: '' });
              pushToast({ title: 'Branch added', description: res.data?.name, variant: 'success' });
            }}
            className="card p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="label">Code</label>
              <input className="input font-mono" required value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })} placeholder="SLM" />
            </div>
            <div>
              <label className="label">Name</label>
              <input className="input" required value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} placeholder="Salem Hub" />
            </div>
            <div>
              <label className="label">City</label>
              <input className="input" required value={newBranch.city} onChange={(e) => setNewBranch({ ...newBranch, city: e.target.value })} placeholder="Salem" />
            </div>
            <div>
              <label className="label">Manager Alias</label>
              <input className="input" value={newBranch.managerAlias} onChange={(e) => setNewBranch({ ...newBranch, managerAlias: e.target.value })} />
            </div>
            <button type="submit" className="btn-accent btn-sm h-9"><Plus className="w-3.5 h-3.5" /> Add Branch</button>
          </form>
        </div>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
            <strong>Frontend Demo Control Notice:</strong> Role-based access below is a simulated UI visibility and action matrix for product demonstration. It is not production security.
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => switchRole(r)}
                className={settings.activeRole === r ? 'btn-accent btn-sm' : 'btn-secondary btn-sm'}
              >
                Switch to {ROLE_META[r].label}
              </button>
            ))}
          </div>
          <div className="card overflow-hidden">
            <div className="table-wrap">
              <table className="data-table text-xs">
                <thead>
                  <tr>
                    <th>Role</th>
                    {(['clients', 'guards', 'roster', 'attendance', 'incidents', 'billing', 'reports', 'settings'] as ModuleKey[]).map((m) => (
                      <th key={m} className="capitalize">{m}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
                    <tr key={r} className={settings.activeRole === r ? 'bg-accent-50/50 dark:bg-accent-950/20' : ''}>
                      <td className="font-semibold">{ROLE_META[r].label}</td>
                      {(['clients', 'guards', 'roster', 'attendance', 'incidents', 'billing', 'reports', 'settings'] as ModuleKey[]).map((m) => (
                        <td key={m} className="text-[11px] text-steel-600 dark:text-steel-300">
                          {ROLE_PERMISSIONS[r][m].length > 0 ? ROLE_PERMISSIONS[r][m].join(', ') : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'policies' && (
        <form onSubmit={handleSavePolicies} className="card p-5 max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Default Demo GST %</label>
            <input type="number" min={0} max={28} className="input" value={policies.defaultGstPercent} onChange={(e) => setPolicies({ ...policies, defaultGstPercent: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Overtime Threshold (hrs/shift)</label>
            <input type="number" min={4} max={12} className="input" value={policies.overtimeThresholdHours} onChange={(e) => setPolicies({ ...policies, overtimeThresholdHours: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Overtime Multiplier (e.g., 1.5)</label>
            <input type="number" step="0.1" min={1} max={3} className="input" value={policies.overtimeMultiplier} onChange={(e) => setPolicies({ ...policies, overtimeMultiplier: Number(e.target.value) })} />
          </div>
          <div className="sm:col-span-2 border-t border-steel-100 dark:border-midnight-800 pt-3">
            <div className="text-xs font-semibold mb-2">Reference Number Prefixes</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div><label className="label">Sites</label><input className="input font-mono" value={policies.sitePrefix} onChange={(e) => setPolicies({ ...policies, sitePrefix: e.target.value })} /></div>
              <div><label className="label">Guards</label><input className="input font-mono" value={policies.guardPrefix} onChange={(e) => setPolicies({ ...policies, guardPrefix: e.target.value })} /></div>
              <div><label className="label">Roster</label><input className="input font-mono" value={policies.rosterPrefix} onChange={(e) => setPolicies({ ...policies, rosterPrefix: e.target.value })} /></div>
              <div><label className="label">Attendance</label><input className="input font-mono" value={policies.attendancePrefix} onChange={(e) => setPolicies({ ...policies, attendancePrefix: e.target.value })} /></div>
            </div>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="btn-accent btn-sm"><Save className="w-3.5 h-3.5" /> Save Policies</button>
          </div>
        </form>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-5xl">
          <div className="card p-5 space-y-3">
            <h2 className="text-sm font-semibold">JSON Backup & Restore</h2>
            <p className="text-xs text-steel-500">Export the entire local browser store as JSON or restore a validated snapshot.</p>
            {importError && <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700">{importError}</div>}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleDownloadBackup} className="btn-primary btn-sm">
                <Download className="w-3.5 h-3.5" /> Download JSON Backup
              </button>
              <label className="btn-secondary btn-sm cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Restore JSON
                <input type="file" accept=".json" className="hidden" onChange={(e) => handleRestoreJSON(e.target.files?.[0])} />
              </label>
            </div>
          </div>

          <div className="card p-5 space-y-3 border-red-200 dark:border-red-900/50">
            <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">Reset Demo Data</h2>
            <p className="text-xs text-steel-500">Restores the initial interconnected Tamil Nadu seed records and clears your local changes.</p>
            <button type="button" onClick={() => setResetOpen(true)} className="btn-danger btn-sm">
              <RotateCcw className="w-3.5 h-3.5" /> Reset to Seed Data
            </button>
          </div>

          <div className="card p-5 space-y-3 lg:col-span-2">
            <h2 className="text-sm font-semibold">CSV Site Import Preview</h2>
            <p className="text-xs text-steel-500">
              Expected columns: <code>clientName, siteName, address, postCount, ratePerHour</code>
            </p>
            <input type="file" accept=".csv" onChange={(e) => handleCSVFile(e.target.files?.[0])} className="text-xs" />
            {csvPreview && (
              <div className="space-y-3">
                <div className="text-xs font-medium">Previewing {csvPreview.rows.length} row(s):</div>
                <div className="table-wrap max-h-48 border rounded-lg">
                  <table className="data-table text-xs">
                    <thead><tr>{csvPreview.headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                    <tbody>
                      {csvPreview.rows.slice(0, 5).map((r, i) => (
                        <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button type="button" onClick={handleImportCSVSites} className="btn-accent btn-sm">
                  Import Valid Rows
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="card overflow-hidden">
          <div className="card-header"><h2 className="text-sm font-semibold">Append-Only Activity Ledger ({activity.length})</h2></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Timestamp</th><th>Actor</th><th>Module</th><th>Ref</th><th>Action</th><th>Summary</th></tr></thead>
              <tbody>
                {activity.map((a) => (
                  <tr key={a.id}>
                    <td className="text-xs whitespace-nowrap">{formatDateTime(a.timestamp)}</td>
                    <td className="text-xs font-medium">{a.actorName}</td>
                    <td className="text-xs capitalize">{a.module}</td>
                    <td className="mono-ref">{a.entityRef}</td>
                    <td className="font-mono text-[11px]">{a.action}</td>
                    <td className="text-xs text-steel-600 dark:text-steel-300">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset Demo Data?"
        message="This replaces all local sites, guards, roster shifts, attendance logs, incidents, and billing records with the initial fictional Tamil Nadu demo dataset."
        confirmLabel="Yes, Reset Data"
        danger
        onConfirm={() => {
          resetDemoData();
          setResetOpen(false);
        }}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
};
