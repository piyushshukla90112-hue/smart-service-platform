import React from 'react';

export const Tabs = ({ tabs = [], activeTab, onChange, className = '' }) => (
  <div
    className={`flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-none ${className}`}
    role="tablist"
  >
    {tabs.map((tab) => {
      const isActive = tab.id === activeTab;
      const Icon = tab.icon;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(tab.id)}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            isActive
              ? 'border-brand-600 text-brand-600 dark:border-brand-400 dark:text-brand-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {Icon && <Icon className="w-4 h-4 shrink-0" />}
          <span>{tab.label}</span>
          {tab.count !== undefined && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                isActive
                  ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/60 dark:text-brand-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {tab.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);
