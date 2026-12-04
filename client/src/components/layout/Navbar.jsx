import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Sun,
  Moon,
  Bell,
  User,
  LogOut,
  LayoutDashboard,
  Menu,
  X,
  Briefcase,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useSocket } from '../../context/SocketContext';
import { Avatar } from '../common/Avatar';
import { ProfileModal } from '../common/ProfileModal';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const getDashboardPath = () => {
    if (!user) return '/login';
    if (user.role === 'admin') return '/dashboard/admin';
    if (user.role === 'provider') return '/dashboard/provider';
    if (user.role === 'staff') return '/dashboard/staff';
    return '/dashboard/customer';
  };

  const navLinkClass = (path) =>
    `text-sm font-semibold transition-colors ${
      location.pathname === path
        ? 'text-brand-600 dark:text-brand-400'
        : 'text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400'
    }`;

  return (
    <header className="sticky top-0 z-40 w-full glass-card border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <Link to="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-brand-500/20 group-hover:scale-105 transition-transform">
            <Sparkles className="w-4 h-4 fill-current" />
          </div>
          <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white">
            Smart<span className="text-brand-600 dark:text-brand-400">Service</span>
          </span>
        </Link>

        <nav className="hidden lg:flex items-center gap-7" aria-label="Main navigation">
          <Link to="/" className={navLinkClass('/')}>
            Home
          </Link>
          <Link to="/services" className={navLinkClass('/services')}>
            Explore Services
          </Link>
          {(!user || user.role === 'customer') && (
            <Link to="/become-provider" className={navLinkClass('/become-provider')}>
              Become a Provider
            </Link>
          )}
          {user && (
            <Link to={getDashboardPath()} className={`${navLinkClass(getDashboardPath())} flex items-center gap-1.5`}>
              <LayoutDashboard className="w-4 h-4 text-brand-500" />
              Dashboard
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-1 sm:gap-3 shrink-0">
          <Link
            to="/services"
            aria-label="Search services"
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </Link>

          <span
            className="hidden lg:inline-flex items-center px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
            title="Prices shown in Indian Rupees"
          >
            ₹ INR
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifications((prev) => !prev);
                  setShowUserMenu(false);
                }}
                aria-label="Open notifications"
                className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors relative"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-[-44px] sm:right-0 mt-3 w-[calc(100vw-24px)] max-w-sm sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-modal p-4 border border-slate-200 dark:border-slate-800 z-50">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Bell className="w-4 h-4 text-brand-500" /> Notifications
                    </h4>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-xs text-brand-600 dark:text-brand-400 hover:underline font-semibold"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n._id}
                          onClick={() => {
                            if (!n.isRead) markAsRead(n._id);
                            if (n.link) navigate(n.link);
                            setShowNotifications(false);
                          }}
                          className={`p-3 rounded-xl cursor-pointer text-xs transition-colors ${
                            n.isRead
                              ? 'bg-slate-50/70 dark:bg-slate-950/40 opacity-75'
                              : 'bg-brand-50/80 dark:bg-brand-950/40 border-l-4 border-brand-500'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Avatar user={n.sender} size="xs" className="mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-1">
                                <span className="truncate">{n.title}</span>
                                <span className="text-[10px] font-normal text-slate-400 shrink-0">
                                  {new Date(n.createdAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu((prev) => !prev);
                  setShowNotifications(false);
                }}
                className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center gap-2 p-1 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
                id="user-menu-button"
                aria-label="Open user menu"
              >
                <Avatar user={user} size="sm" />
                <span className="hidden lg:block text-xs font-semibold text-slate-700 dark:text-slate-200 text-left">
                  {user.name?.split(' ')[0]}
                  <span className="block text-[10px] font-normal text-slate-400 capitalize">
                    {user.role}
                  </span>
                </span>
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-3 w-56 bg-white dark:bg-slate-900 rounded-2xl shadow-modal p-2 border border-slate-200 dark:border-slate-800 z-50">
                  <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
                    <Avatar user={user} size="md" />
                    <div className="overflow-hidden">
                      <p className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">{user.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
                    </div>
                  </div>
                  <div className="py-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        setShowProfileModal(true);
                      }}
                      id="navbar-my-profile-btn"
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-xl text-left"
                    >
                      <User className="w-4 h-4 text-brand-500" />
                      My Profile
                    </button>
                    <Link
                      to={getDashboardPath()}
                      onClick={() => setShowUserMenu(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-xl"
                    >
                      <LayoutDashboard className="w-4 h-4 text-brand-500" />
                      Dashboard ({user.role})
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        logout();
                        navigate('/');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-600 transition-colors"
              >
                Log In
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition-all"
              >
                Get Started
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden px-4 pt-2 pb-4 space-y-1.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Home
          </Link>
          <Link
            to="/services"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Explore Services
          </Link>
          <Link
            to="/become-provider"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Briefcase className="w-4 h-4 text-brand-500" />
            Become a Provider
          </Link>
          {user ? (
            <Link
              to={getDashboardPath()}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/40"
            >
              Dashboard ({user.role})
            </Link>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center min-h-[44px] text-center px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Log In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center min-h-[44px] text-center px-3 py-2 rounded-xl text-xs font-bold bg-brand-600 text-white"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      )}

      <ProfileModal isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} />
    </header>
  );
};
