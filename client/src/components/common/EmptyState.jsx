import React from 'react';
import { CalendarX } from 'lucide-react';

export const EmptyState = ({ icon: Icon = CalendarX, title, description, actionText, onAction }) => (
  <div className="flex flex-col items-center justify-center p-8 text-center bg-white/60 dark:bg-slate-900/60 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
    <div className="p-4 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 mb-4">
      <Icon className="w-8 h-8" />
    </div>
    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h3>
    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm">{description}</p>
    {actionText && onAction && (
      <button
        onClick={onAction}
        className="mt-5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-lg shadow-brand-500/20 transition-all"
      >
        {actionText}
      </button>
    )}
  </div>
);
