import React from 'react';
import { themeTokens } from '../../styles/theme';

const STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  assigned: 'Staff Assigned',
  on_the_way: 'On the Way',
  arrived: 'Arrived',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
  rescheduled: 'Rescheduled',
};

export const StatusBadge = ({ status = 'pending', className = '' }) => {
  const normalized = String(status).toLowerCase();
  const style = themeTokens.colors.status[normalized] || themeTokens.colors.status.pending;
  const label = STATUS_LABELS[normalized] || status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide border whitespace-nowrap ${style} ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
};
