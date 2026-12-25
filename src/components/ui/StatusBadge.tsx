import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  // General positive
  Active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Completed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Confirmed: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  Paid: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Closed: 'bg-steel-200 text-steel-700 dark:bg-midnight-700 dark:text-steel-300',

  // Attention / Warning
  'Renewal Due': 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  Pending: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  Partial: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'Partially Paid': 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  Scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  Reassigned: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  Onboarding: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  Training: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  'On Leave': 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  Investigating: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  Posted: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  Draft: 'bg-steel-200 text-steel-700 dark:bg-midnight-700 dark:text-steel-300',
  Open: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  Medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  Low: 'bg-steel-200 text-steel-700 dark:bg-midnight-700 dark:text-steel-300',

  // Critical / Negative
  Unfilled: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  Missed: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  Flagged: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  Escalated: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  High: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  Critical: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 font-semibold',
  Suspended: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  Cancelled: 'bg-steel-200 text-steel-600 line-through dark:bg-midnight-700 dark:text-steel-400',
  Void: 'bg-red-100 text-red-700 line-through dark:bg-red-900/30 dark:text-red-400',
  Inactive: 'bg-steel-200 text-steel-600 dark:bg-midnight-700 dark:text-steel-400',
  Archived: 'bg-steel-200 text-steel-500 dark:bg-midnight-800 dark:text-steel-400',
};

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '' }) => {
  const style =
    STATUS_STYLES[status] ??
    'bg-steel-100 text-steel-700 dark:bg-midnight-700 dark:text-steel-200';
  return <span className={`badge ${style} ${className}`}>{status}</span>;
};
