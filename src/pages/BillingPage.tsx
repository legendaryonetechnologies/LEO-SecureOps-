import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Download,
  Printer,
  ArrowLeft,
  ReceiptIndianRupee,
  IndianRupee,
  Ban,
  Send,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../data/permissions';
import type { BillingRecord, BillingType, PaymentRecord } from '../types/models';
import { addDaysISO, exportToCSV, exportToExcel, formatDate, formatINR, todayISO } from '../utils/format';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { BrandLogo } from '../components/ui/BrandLogo';

export const BillingPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <BillingDetailPage billingId={id} />;
  return <BillingListView />;
};

const BillingListView: React.FC = () => {
  const navigate = useNavigate();
  const {
    billing,
    guards,
    sites,
    attendance,
    settings,
    generatePayrollFromAttendance,
    generateInvoiceFromSite,
    pushToast,
  } = useAppStore();

  const role = settings.activeRole;
  const canCreate = hasPermission(role, 'billing', 'create');
  const canExport = hasPermission(role, 'billing', 'export');

  const [tab, setTab] = useState<'all' | BillingType>('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [genOpen, setGenOpen] = useState(false);
  const [genType, setGenType] = useState<BillingType>('Payroll');
  const [genError, setGenError] = useState('');
  const [genForm, setGenForm] = useState({
    guardId: guards[0]?.id ?? '',
    siteId: sites[0]?.id ?? '',
    periodStart: addDaysISO(todayISO(), -30),
    periodEnd: todayISO(),
    label: 'Dec 2026 Cycle',
    overrideHours: 0,
    discount: 0,
    taxPercent: settings.defaultGstPercent,
  });

  const filtered = useMemo(() => {
    return billing.filter((b) => {
      if (b.archived) return false;
      if (settings.selectedBranchId !== 'all' && b.branchId !== settings.selectedBranchId) return false;
      if (tab !== 'all' && b.type !== tab) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      return true;
    });
  }, [billing, tab, statusFilter, settings.selectedBranchId]);

  const unbilledApprovedCount = useMemo(
    () =>
      attendance.filter(
        (a) => !a.archived && a.supervisorApproval === 'Approved' && (!a.billedPayrollId || !a.billedInvoiceId)
      ).length,
    [attendance]
  );

  const totals = useMemo(() => {
    const active = filtered.filter((b) => b.status !== 'Void');
    return {
      payable: active.reduce((acc, b) => acc + b.payable, 0),
      paid: active.reduce((acc, b) => acc + b.paid, 0),
      outstanding: active.reduce((acc, b) => acc + b.outstanding, 0),
    };
  }, [filtered]);

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setGenError('');
    if (genType === 'Payroll') {
      const res = generatePayrollFromAttendance({
        guardId: genForm.guardId,
        periodStart: genForm.periodStart,
        periodEnd: genForm.periodEnd,
        invoicePeriodLabel: genForm.label,
      });
      if (!res.ok) {
        setGenError(res.error ?? 'Failed to generate payroll.');
        return;
      }
      pushToast({
        title: 'Payroll draft generated',
        description: `${res.data?.refId} — ${res.data?.approvedHours}h = ${formatINR(res.data?.payable ?? 0)}`,
        variant: 'success',
      });
      setGenOpen(false);
      if (res.data) navigate(`/billing/${res.data.id}`);
    } else {
      const res = generateInvoiceFromSite({
        siteId: genForm.siteId,
        periodStart: genForm.periodStart,
        periodEnd: genForm.periodEnd,
        invoicePeriodLabel: genForm.label,
        overrideHours: Number(genForm.overrideHours) || undefined,
        discount: Number(genForm.discount) || 0,
        taxPercent: Number(genForm.taxPercent),
      });
      if (!res.ok) {
        setGenError(res.error ?? 'Failed to generate invoice.');
        return;
      }
      pushToast({
        title: 'Client invoice draft generated',
        description: `${res.data?.refId} — ${formatINR(res.data?.payable ?? 0)}`,
        variant: 'success',
      });
      setGenOpen(false);
      if (res.data) navigate(`/billing/${res.data.id}`);
    }
  };

  const handleExportCSV = () => {
    exportToCSV(
      'leo-secureops-billing',
      ['Ref ID', 'Type', 'Party', 'Period', 'Approved Hrs', 'Rate', 'Subtotal', 'Discount', 'Tax', 'Payable', 'Paid', 'Outstanding', 'Status'],
      filtered.map((b) => [
        b.refId,
        b.type,
        b.partyNameSnapshot,
        b.invoicePeriodLabel,
        b.approvedHours,
        b.rate,
        b.subtotal,
        b.discount,
        b.taxAmount,
        b.payable,
        b.paid,
        b.outstanding,
        b.status,
      ])
    );
    pushToast({ title: 'Exported CSV', description: `${filtered.length} billing record(s).`, variant: 'info' });
  };

  const handleExportXLSX = () => {
    exportToExcel(
      'leo-secureops-billing.xlsx',
      'Billing',
      ['Ref ID', 'Type', 'Party', 'Period', 'Approved Hrs', 'Rate', 'Subtotal', 'Discount', 'Tax', 'Payable', 'Paid', 'Outstanding', 'Status'],
      filtered.map((b) => [
        b.refId,
        b.type,
        b.partyNameSnapshot,
        b.invoicePeriodLabel,
        b.approvedHours,
        b.rate,
        b.subtotal,
        b.discount,
        b.taxAmount,
        b.payable,
        b.paid,
        b.outstanding,
        b.status,
      ])
    );
    pushToast({ title: 'Exported Excel', description: `${filtered.length} record(s) saved to .xlsx`, variant: 'info' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-midnight-950 dark:text-white">
            Payroll & Client Billing
          </h1>
          <p className="text-xs text-steel-500 mt-0.5">
            Demo wage & invoice calculations from approved attendance logs. All payments are simulated locally.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <>
              <button type="button" onClick={handleExportCSV} className="btn-secondary btn-sm">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button type="button" onClick={handleExportXLSX} className="btn-secondary btn-sm">
                <Download className="w-3.5 h-3.5" /> Excel
              </button>
            </>
          )}
          {canCreate && (
            <button type="button" onClick={() => { setGenError(''); setGenOpen(true); }} className="btn-accent btn-sm">
              <Plus className="w-3.5 h-3.5" /> Generate from Attendance
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
        <div className="card p-4">
          <div className="text-[11px] font-semibold uppercase text-steel-500">Total Payable</div>
          <div className="text-xl font-bold mt-1">{formatINR(totals.payable, settings.currencySymbol)}</div>
        </div>
        <div className="card p-4">
          <div className="text-[11px] font-semibold uppercase text-steel-500">Paid / Settled</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{formatINR(totals.paid, settings.currencySymbol)}</div>
        </div>
        <div className="card p-4">
          <div className="text-[11px] font-semibold uppercase text-steel-500">Outstanding</div>
          <div className="text-xl font-bold text-accent-600 mt-1">{formatINR(totals.outstanding, settings.currencySymbol)}</div>
        </div>
        <div className="card p-4">
          <div className="text-[11px] font-semibold uppercase text-steel-500">Unbilled Approved Logs</div>
          <div className="text-xl font-bold text-sky-600 dark:text-sky-400 mt-1">{unbilledApprovedCount}</div>
        </div>
      </div>

      {/* Tabs + Status */}
      <div className="card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-steel-100 dark:bg-midnight-800 p-0.5">
          {(['all', 'Payroll', 'Client Invoice'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === t ? 'bg-white dark:bg-midnight-900 shadow-sm text-midnight-950 dark:text-white' : 'text-steel-600 dark:text-steel-300'
              }`}
            >
              {t === 'all' ? 'All Records' : t === 'Payroll' ? 'Guard Payroll' : 'Client Invoices'}
            </button>
          ))}
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input w-auto py-1.5">
          <option value="all">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Posted">Posted</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Paid">Paid</option>
          <option value="Void">Void</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ref ID</th>
                <th>Type</th>
                <th>Guard / Client</th>
                <th>Period</th>
                <th>Approved Hrs</th>
                <th>Rate</th>
                <th>Payable</th>
                <th>Paid</th>
                <th>Outstanding</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => (
                <tr key={b.id} onClick={() => navigate(`/billing/${b.id}`)} className="cursor-pointer">
                  <td className="mono-ref">{b.refId}</td>
                  <td className="text-xs">{b.type}</td>
                  <td className="text-xs font-semibold max-w-[230px] truncate">{b.partyNameSnapshot}</td>
                  <td className="text-xs whitespace-nowrap">{b.invoicePeriodLabel}</td>
                  <td className="text-xs">{b.approvedHours}h</td>
                  <td className="text-xs">{formatINR(b.rate, settings.currencySymbol)}</td>
                  <td className="text-xs font-semibold">{formatINR(b.payable, settings.currencySymbol)}</td>
                  <td className="text-xs text-emerald-600">{formatINR(b.paid, settings.currencySymbol)}</td>
                  <td className="text-xs font-semibold text-accent-600">{formatINR(b.outstanding, settings.currencySymbol)}</td>
                  <td><StatusBadge status={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Generate Modal */}
      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate Payroll or Client Invoice"
        subtitle="Pulls unbilled approved attendance logs automatically with overtime & GST demo calculation."
        size="md"
        footer={
          <>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setGenOpen(false)}>Cancel</button>
            <button type="submit" form="gen-bill-form" className="btn-accent btn-sm">Generate Draft</button>
          </>
        }
      >
        <form id="gen-bill-form" onSubmit={handleGenerate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {genError && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{genError}</div>
          )}
          <div className="sm:col-span-2 flex gap-2">
            {(['Payroll', 'Client Invoice'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setGenType(t)}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border ${
                  genType === t
                    ? 'bg-midnight-900 text-white border-midnight-900 dark:bg-accent-600 dark:border-accent-600'
                    : 'bg-white dark:bg-midnight-800 border-steel-200 dark:border-midnight-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {genType === 'Payroll' ? (
            <div className="sm:col-span-2">
              <label className="label">Guard *</label>
              <select className="input" value={genForm.guardId} onChange={(e) => setGenForm({ ...genForm, guardId: e.target.value })}>
                {guards.filter((g) => !g.archived).map((g) => (
                  <option key={g.id} value={g.id}>{g.alias} ({g.employeeCode}) — ₹{g.baseHourlyRate}/hr</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="sm:col-span-2">
              <label className="label">Client Site *</label>
              <select className="input" value={genForm.siteId} onChange={(e) => setGenForm({ ...genForm, siteId: e.target.value })}>
                {sites.filter((s) => !s.archived).map((s) => (
                  <option key={s.id} value={s.id}>{s.clientName} — {s.siteName} (₹{s.contractRatePerHour}/hr)</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="label">Period Start</label>
            <input type="date" className="input" value={genForm.periodStart} onChange={(e) => setGenForm({ ...genForm, periodStart: e.target.value })} />
          </div>
          <div>
            <label className="label">Period End</label>
            <input type="date" className="input" value={genForm.periodEnd} onChange={(e) => setGenForm({ ...genForm, periodEnd: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Period Label</label>
            <input className="input" value={genForm.label} onChange={(e) => setGenForm({ ...genForm, label: e.target.value })} />
          </div>

          {genType === 'Client Invoice' && (
            <>
              <div>
                <label className="label">Discount (₹)</label>
                <input type="number" min={0} className="input" value={genForm.discount} onChange={(e) => setGenForm({ ...genForm, discount: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Demo GST %</label>
                <input type="number" min={0} max={28} className="input" value={genForm.taxPercent} onChange={(e) => setGenForm({ ...genForm, taxPercent: Number(e.target.value) })} />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Fallback Hours (if no unbilled approved logs)</label>
                <input type="number" min={0} className="input" value={genForm.overrideHours} onChange={(e) => setGenForm({ ...genForm, overrideHours: Number(e.target.value) })} placeholder="0 = require approved attendance logs" />
              </div>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
};

const BillingDetailPage: React.FC<{ billingId: string }> = ({ billingId }) => {
  const navigate = useNavigate();
  const { billing, settings, updateBillingStatus, recordPayment, pushToast } = useAppStore();
  const record: BillingRecord | undefined = billing.find((b) => b.id === billingId);

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState(record?.outstanding ?? 0);
  const [payMethod, setPayMethod] = useState<PaymentRecord['method']>('Bank Transfer (Demo)');
  const [payRef, setPayRef] = useState(`DEMO-${Math.floor(10000 + Math.random() * 89999)}`);
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');

  if (!record) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-semibold">Billing record not found.</p>
        <button type="button" onClick={() => navigate('/billing')} className="btn-secondary btn-sm mt-3">
          <ArrowLeft className="w-4 h-4" /> Back to Billing
        </button>
      </div>
    );
  }

  const canApprove = hasPermission(settings.activeRole, 'billing', 'approve');

  const handlePayment = (e: React.FormEvent) => {
    e.preventDefault();
    setPayError('');
    const res = recordPayment(record.id, {
      date: todayISO(),
      amount: Number(payAmount),
      method: payMethod,
      reference: payRef,
      note: payNote,
    });
    if (!res.ok) {
      setPayError(res.error ?? 'Payment failed.');
      return;
    }
    pushToast({
      title: 'Demo payment recorded',
      description: `${formatINR(Number(payAmount))} added to local ledger.`,
      variant: 'success',
    });
    setPayOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate('/billing')} className="btn-secondary btn-sm">
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="mono-ref">{record.refId}</span>
              <StatusBadge status={record.status} />
            </div>
            <h1 className="text-lg font-bold text-midnight-950 dark:text-white mt-0.5">
              {record.type} — {record.partyNameSnapshot}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className="btn-secondary btn-sm">
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
          {canApprove && record.status === 'Draft' && (
            <button
              type="button"
              onClick={() => {
                updateBillingStatus(record.id, 'Posted');
                pushToast({ title: 'Record posted', description: record.refId, variant: 'success' });
              }}
              className="btn-primary btn-sm"
            >
              <Send className="w-3.5 h-3.5" /> Post Record
            </button>
          )}
          {canApprove && record.status !== 'Void' && record.status !== 'Paid' && (
            <button
              type="button"
              onClick={() => {
                setPayAmount(record.outstanding);
                setPayError('');
                setPayOpen(true);
              }}
              className="btn-accent btn-sm"
            >
              <IndianRupee className="w-3.5 h-3.5" /> Record Demo Payment
            </button>
          )}
          {canApprove && record.status !== 'Void' && record.paid === 0 && (
            <button
              type="button"
              onClick={() => {
                updateBillingStatus(record.id, 'Void', 'Voided in demo by user');
                pushToast({ title: 'Record voided', description: 'Linked attendance logs released.', variant: 'warning' });
              }}
              className="btn-secondary btn-sm text-red-600"
            >
              <Ban className="w-3.5 h-3.5" /> Void
            </button>
          )}
        </div>
      </div>

      {/* Printable Invoice / Payslip Card */}
      <div className="card p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-steel-200 dark:border-midnight-700 pb-5">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <div>
              <div className="text-base font-bold text-midnight-950 dark:text-white">{settings.productName}</div>
              <div className="text-xs text-steel-500">{settings.companyName} • {settings.address}</div>
              <div className="text-[11px] text-steel-400">GST: {settings.gstDemoLabel}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase font-semibold text-steel-500">{record.type}</div>
            <div className="text-lg font-mono font-bold text-midnight-950 dark:text-white">{record.refId}</div>
            <div className="text-xs text-steel-500">Period: {record.invoicePeriodLabel}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-steel-500 uppercase font-semibold text-[10px]">Party</div>
            <div className="font-semibold text-sm mt-0.5">{record.partyNameSnapshot}</div>
          </div>
          <div>
            <div className="text-steel-500 uppercase font-semibold text-[10px]">Overtime Policy</div>
            <div className="mt-0.5">{record.overtimePolicyLabel}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-steel-500 uppercase font-semibold text-[10px]">Status</div>
            <div className="mt-1"><StatusBadge status={record.status} /></div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Description</th>
                <th className="text-right">Regular Hrs</th>
                <th className="text-right">OT Hrs</th>
                <th className="text-right">Rate</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {record.lineItems.map((li) => (
                <tr key={li.id}>
                  <td className="text-xs font-medium">{li.description}</td>
                  <td className="text-xs text-right">{li.regularHours}h</td>
                  <td className="text-xs text-right">{li.overtimeHours}h</td>
                  <td className="text-xs text-right">{formatINR(li.rate, settings.currencySymbol)}</td>
                  <td className="text-xs text-right font-semibold">{formatINR(li.amount, settings.currencySymbol)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-6">
          <div className="flex-1 text-xs text-steel-500">
            <div className="font-semibold text-midnight-900 dark:text-steel-200 mb-1">Demo Disclaimer</div>
            <p>
              Generated locally in LEO SecureOps for demonstration purposes only. Tax figures and payments are simulated and do not represent official statutory filings or real financial transfers.
            </p>
          </div>
          <div className="w-full sm:w-72 space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(record.subtotal, settings.currencySymbol)}</span></div>
            {record.discount > 0 && (
              <div className="flex justify-between text-emerald-600"><span>Discount</span><span>-{formatINR(record.discount, settings.currencySymbol)}</span></div>
            )}
            {record.taxPercent > 0 && (
              <div className="flex justify-between"><span>Demo GST ({record.taxPercent}%)</span><span>{formatINR(record.taxAmount, settings.currencySymbol)}</span></div>
            )}
            <div className="flex justify-between font-bold text-sm pt-2 border-t border-steel-200 dark:border-midnight-700">
              <span>Payable</span><span>{formatINR(record.payable, settings.currencySymbol)}</span>
            </div>
            <div className="flex justify-between text-emerald-600 font-medium"><span>Paid</span><span>{formatINR(record.paid, settings.currencySymbol)}</span></div>
            <div className="flex justify-between text-accent-600 font-bold"><span>Outstanding</span><span>{formatINR(record.outstanding, settings.currencySymbol)}</span></div>
          </div>
        </div>

        {/* Append-only Payment Ledger */}
        <div className="pt-4 border-t border-steel-200 dark:border-midnight-700">
          <h3 className="text-xs font-bold uppercase tracking-wider text-steel-500 mb-2 flex items-center gap-1.5">
            <ReceiptIndianRupee className="w-3.5 h-3.5" /> Payment Ledger ({record.payments.length})
          </h3>
          {record.payments.length === 0 ? (
            <p className="text-xs text-steel-500">No payments recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Date</th><th>Method</th><th>Reference</th><th>Recorded By</th><th className="text-right">Amount</th></tr>
                </thead>
                <tbody>
                  {record.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="text-xs">{formatDate(p.date, settings.dateFormat)}</td>
                      <td className="text-xs">{p.method}</td>
                      <td className="font-mono text-xs">{p.reference}</td>
                      <td className="text-xs">{p.recordedBy}</td>
                      <td className="text-xs text-right font-semibold text-emerald-600">{formatINR(p.amount, settings.currencySymbol)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Record Demo Payment — ${record.refId}`}
        subtitle="Simulated local ledger entry. No real payment is processed."
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setPayOpen(false)}>Cancel</button>
            <button type="submit" form="pay-form" className="btn-accent btn-sm">Record Payment</button>
          </>
        }
      >
        <form id="pay-form" onSubmit={handlePayment} className="space-y-3">
          {payError && <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700">{payError}</div>}
          <div>
            <label className="label">Amount (₹) — Max {formatINR(record.outstanding)}</label>
            <input type="number" step="0.01" min={1} className="input" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Method (Simulated)</label>
            <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentRecord['method'])}>
              <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Cheque (Demo)">Cheque (Demo)</option>
              <option value="Cash Voucher (Demo)">Cash Voucher (Demo)</option>
            </select>
          </div>
          <div>
            <label className="label">Reference Code</label>
            <input className="input font-mono" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </div>
          <div>
            <label className="label">Note</label>
            <input className="input" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Optional memo" />
          </div>
        </form>
      </Modal>
    </div>
  );
};
