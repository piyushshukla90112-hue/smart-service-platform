import React, { useState } from 'react';
import { Menu, Search, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { Button } from '../ui/Button';

export const DashboardShell = ({
  title,
  subtitle,
  roleLabel,
  navItems = [],
  activeNav,
  onNavChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  onRefresh,
  refreshing = false,
  headerActions,
  children,
}) => {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const renderSidebarLinks = (closeOnPick = false) => (
    <nav className="space-y-1" aria-label="Dashboard navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeNav === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onNavChange?.(item.id);
              if (closeOnPick) setSidebarOpen(false);
            }}
            className={`w-full min-h-[44px] lg:min-h-0 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left ${
              isActive
                ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              {Icon && <Icon className="w-4 h-4 shrink-0" />}
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge !== undefined && item.badge !== null && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-20 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-card space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <Avatar user={user} size="md" />
            <div className="min-w-0">
              <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{user?.name}</p>
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                {roleLabel || user?.role}
              </span>
            </div>
          </div>
          {renderSidebarLinks(false)}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50 backdrop-blur-sm">
            <div className="w-72 bg-white dark:bg-slate-900 h-full p-5 space-y-5 shadow-2xl border-r border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar user={user} size="sm" />
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-slate-900 dark:text-white truncate">{user?.name}</p>
                    <p className="text-[10px] uppercase text-brand-600 font-bold">{roleLabel || user?.role}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close sidebar"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarLinks(true)}
            </div>
            <div className="flex-1" onClick={() => setSidebarOpen(false)} />
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Top Dashboard Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open dashboard menu"
                className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              {onSearchChange && (
                <div className="relative flex-1 sm:flex-none min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchValue || ''}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                  />
                </div>
              )}

              {headerActions}

              {onRefresh && (
                <Button variant="outline" size="sm" onClick={onRefresh} loading={refreshing}>
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </Button>
              )}
            </div>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
};
