import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Mail, Lock, AlertCircle, ArrowRight, UserCheck, Briefcase, Shield, Wrench, ChevronDown, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';

export const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Demo accounts & dynamic provider selection
  const [demoAccounts, setDemoAccounts] = useState({
    admins: [],
    customers: [],
    providers: [],
    staff: [],
    categories: [],
    categoryCount: 0,
    totalProvidersCount: 0,
  });
  const [demoLoading, setDemoLoading] = useState(true);
  const [demoError, setDemoError] = useState('');
  const [selectedRole, setSelectedRole] = useState(null); // 'customer' | 'provider' | 'staff' | 'admin' | null
  const [selectedProviderId, setSelectedProviderId] = useState('');
  const [isRealProviderSelected, setIsRealProviderSelected] = useState(false);

  // Dynamic Staff cascade selection
  const [staffCategorySlug, setStaffCategorySlug] = useState('');
  const [staffProviderId, setStaffProviderId] = useState('');
  const [selectedStaffEmail, setSelectedStaffEmail] = useState('');
  const [isRealStaffSelected, setIsRealStaffSelected] = useState(false);

  const fetchDemoAccounts = async () => {
    setDemoLoading(true);
    setDemoError('');
    try {
      const res = await API.get('/auth/demo-accounts');
      if (res.data?.success && res.data?.data) {
        setDemoAccounts(res.data.data);
      } else {
        setDemoError('Failed to load demo accounts');
      }
    } catch (err) {
      console.warn('Could not fetch demo accounts:', err.message);
      setDemoError(err.response?.data?.message || 'Could not load demo accounts');
    } finally {
      setDemoLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    API.get('/auth/demo-accounts')
      .then((res) => {
        if (!active) return;
        if (res.data?.success && res.data?.data) {
          setDemoAccounts(res.data.data);
        } else {
          setDemoError('Failed to load demo accounts');
        }
      })
      .catch((err) => {
        if (!active) return;
        console.warn('Could not fetch demo accounts:', err.message);
        setDemoError(err.response?.data?.message || 'Could not load demo accounts');
      })
      .finally(() => {
        if (active) setDemoLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await login(email, password);
      if (res?.success) {
        const userRole = res.data.user.role;
        if (userRole === 'admin') navigate('/dashboard/admin');
        else if (userRole === 'provider') navigate('/dashboard/provider');
        else if (userRole === 'staff') navigate('/dashboard/staff');
        else navigate('/dashboard/customer');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCustomer = () => {
    setSelectedRole('customer');
    setSelectedProviderId('');
    setIsRealProviderSelected(false);
    setIsRealStaffSelected(false);
    const customerAccount = demoAccounts.customers?.[0];
    setEmail(customerAccount?.email || 'customer@smartservice.com');
    setPassword(customerAccount?.password || 'password123');
  };

  const handleSelectAdmin = () => {
    setSelectedRole('admin');
    setSelectedProviderId('');
    setIsRealProviderSelected(false);
    setIsRealStaffSelected(false);
    const adminAccount = demoAccounts.admins?.[0];
    setEmail(adminAccount?.email || 'admin@smartservice.com');
    setPassword(adminAccount?.password || 'password123');
  };

  const staffCategoriesList = React.useMemo(() => {
    if (Array.isArray(demoAccounts.categories) && demoAccounts.categories.length > 0) {
      return demoAccounts.categories;
    }
    const map = new Map();
    for (const p of demoAccounts.providers || []) {
      if (p.categorySlug && !map.has(p.categorySlug)) {
        map.set(p.categorySlug, { _id: p.categoryId || p.categorySlug, slug: p.categorySlug, name: p.categoryName });
      }
    }
    return Array.from(map.values());
  }, [demoAccounts.categories, demoAccounts.providers]);

  const staffProvidersInCategory = React.useMemo(() => {
    if (!staffCategorySlug) return [];
    const seen = new Map();
    for (const p of demoAccounts.providers || []) {
      if (p.categorySlug === staffCategorySlug && p.userId && !seen.has(String(p.userId))) {
        seen.set(String(p.userId), p);
      }
    }
    return Array.from(seen.values());
  }, [demoAccounts.providers, staffCategorySlug]);

  const staffMembersForProvider = React.useMemo(() => {
    if (!staffProviderId) return [];
    return (demoAccounts.staff || []).filter(
      (s) => String(s.employerProvider) === String(staffProviderId)
    );
  }, [demoAccounts.staff, staffProviderId]);

  const applyStaffSelection = (staffMember) => {
    if (!staffMember) {
      setEmail('');
      setPassword('');
      setIsRealStaffSelected(false);
      return;
    }
    setEmail(staffMember.email || '');
    if (staffMember.isDemo && demoAccounts.enabled !== false) {
      setPassword(staffMember.password || 'password123');
      setIsRealStaffSelected(false);
    } else {
      setPassword('');
      setIsRealStaffSelected(true);
    }
  };

  const handleSelectStaff = () => {
    setSelectedRole('staff');
    setSelectedProviderId('');
    setIsRealProviderSelected(false);
    if (selectedStaffEmail) {
      const existing = (demoAccounts.staff || []).find((s) => s.email === selectedStaffEmail);
      applyStaffSelection(existing);
    } else {
      setEmail('');
      setPassword('');
      setIsRealStaffSelected(false);
    }
  };

  const handleStaffCategoryChange = (slug) => {
    setStaffCategorySlug(slug);
    setSelectedStaffEmail('');
    const matchingProviders = [];
    const seen = new Set();
    for (const p of demoAccounts.providers || []) {
      if (p.categorySlug === slug && p.userId && !seen.has(String(p.userId))) {
        seen.add(String(p.userId));
        matchingProviders.push(p);
      }
    }
    if (matchingProviders.length === 1) {
      setStaffProviderId(String(matchingProviders[0].userId));
    } else {
      setStaffProviderId('');
    }
    applyStaffSelection(null);
  };

  const handleStaffProviderChange = (provUserId) => {
    setStaffProviderId(provUserId);
    setSelectedStaffEmail('');
    applyStaffSelection(null);
  };

  const handleStaffMemberChange = (staffEmail) => {
    setSelectedStaffEmail(staffEmail);
    const chosen = (demoAccounts.staff || []).find((s) => s.email === staffEmail);
    applyStaffSelection(chosen || null);
  };

  const handleSelectProviderRole = () => {
    setSelectedRole('provider');
    // If a provider was already selected, retain it; otherwise prompt to select
    if (selectedProviderId) {
      const prov = demoAccounts.providers?.find((p) => p.id === selectedProviderId);
      if (prov) {
        setEmail(prov.email || '');
        if (prov.isDemo) {
          setPassword(prov.password || 'password123');
          setIsRealProviderSelected(false);
        } else {
          setPassword('');
          setIsRealProviderSelected(true);
        }
      }
    } else {
      // Clear credentials until provider category is selected from dropdown
      setEmail('');
      setPassword('');
      setIsRealProviderSelected(false);
    }
  };

  const handleProviderDropdownChange = (provId) => {
    setSelectedProviderId(provId);
    if (!provId) {
      setEmail('');
      setPassword('');
      setIsRealProviderSelected(false);
      return;
    }

    const prov = demoAccounts.providers?.find((p) => p.id === provId);
    if (prov) {
      setEmail(prov.email || '');
      if (prov.isDemo) {
        setPassword(prov.password || 'password123');
        setIsRealProviderSelected(false);
      } else {
        // Real registered provider: only auto-fill email, do NOT fill password!
        setPassword('');
        setIsRealProviderSelected(true);
      }
    }
  };

  // Derive active categories & providers dynamically from API
  const totalCategoriesCount =
    demoAccounts.categoryCount ||
    demoAccounts.categories?.length ||
    new Set(demoAccounts.providers?.map((p) => p.categorySlug || p.categoryName)).size ||
    0;

  const groupedProviderOptions = React.useMemo(() => {
    const groupsMap = new Map();
    const orderedCategories = Array.isArray(demoAccounts.categories) ? demoAccounts.categories : [];
    for (const cat of orderedCategories) {
      if (cat?.name) {
        groupsMap.set(cat.name, []);
      }
    }
    for (const prov of demoAccounts.providers || []) {
      const catLabel = prov.categoryName || 'Other Services';
      if (!groupsMap.has(catLabel)) {
        groupsMap.set(catLabel, []);
      }
      groupsMap.get(catLabel).push(prov);
    }
    return Array.from(groupsMap.entries())
      .filter(([, list]) => list.length > 0)
      .map(([categoryName, list]) => ({ categoryName, providers: list }));
  }, [demoAccounts.categories, demoAccounts.providers]);

  const totalProvidersCount =
    demoAccounts.totalProvidersCount ||
    new Set((demoAccounts.providers || []).map((p) => String(p.userId || p.email))).size ||
    0;

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-3 sm:px-4 py-8 sm:py-12">
      <div className="w-full max-w-lg glass-card p-5 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-600 flex items-center justify-center text-white mx-auto shadow-lg shadow-brand-500/30">
            <Sparkles className="w-6 h-6 fill-current" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Welcome Back</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Log in to manage your bookings and services</p>
        </div>

        {/* Dynamic Demo Quick Logins */}
        <div className="p-4 rounded-2xl bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-800/50 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-brand-700 dark:text-brand-300 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Quick Demo Auto-Fill (Dev Mode)
            </span>
            <span className="text-[10px] font-medium text-slate-500 bg-white/80 dark:bg-slate-900/80 px-2 py-0.5 rounded-full border border-brand-200/50">
              {demoLoading
                ? 'Loading count...'
                : `${totalCategoriesCount} Categories Available`}
            </span>
          </div>

          {/* Four Role Buttons: Customer, Provider, Staff, Admin */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              id="demo-customer-btn"
              type="button"
              onClick={handleSelectCustomer}
              className={`min-h-[44px] lg:min-h-0 px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 ${
                selectedRole === 'customer'
                  ? 'bg-brand-600 text-white border-brand-600 shadow-sm ring-2 ring-brand-500/30'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-brand-400'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" /> Customer
            </button>

            <button
              id="demo-provider-btn"
              type="button"
              onClick={handleSelectProviderRole}
              className={`min-h-[44px] lg:min-h-0 px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 ${
                selectedRole === 'provider'
                  ? 'bg-brand-600 text-white border-brand-600 shadow-sm ring-2 ring-brand-500/30'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-brand-400'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" /> Provider
            </button>

            <button
              id="demo-staff-btn"
              type="button"
              onClick={handleSelectStaff}
              className={`min-h-[44px] lg:min-h-0 px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 ${
                selectedRole === 'staff'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-500/30'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" /> Staff
            </button>

            <button
              id="demo-admin-btn"
              type="button"
              onClick={handleSelectAdmin}
              className={`min-h-[44px] lg:min-h-0 px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 ${
                selectedRole === 'admin'
                  ? 'bg-purple-600 text-white border-purple-600 shadow-sm ring-2 ring-purple-500/30'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-purple-400'
              }`}
            >
              <Shield className="w-3.5 h-3.5" /> Admin
            </button>
          </div>

          {/* Category Dropdown - REVEALED only when Provider is clicked */}
          {selectedRole === 'provider' && (
            <div className="space-y-1.5 pt-2 animate-fadeIn">
              <label htmlFor="provider-category-select" className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Select Service Provider ({totalProvidersCount} Providers across {totalCategoriesCount} Categories):
              </label>

              {demoLoading ? (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-600" />
                  <span>Loading providers &amp; categories...</span>
                </div>
              ) : demoError ? (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between">
                  <span>{demoError}</span>
                  <button
                    type="button"
                    onClick={fetchDemoAccounts}
                    className="flex items-center gap-1 text-[11px] font-bold underline hover:text-rose-700"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <select
                    id="provider-category-select"
                    value={selectedProviderId}
                    onChange={(e) => handleProviderDropdownChange(e.target.value)}
                    className="w-full appearance-none pl-3.5 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-xs"
                  >
                    <option value="">-- Choose a Provider ({totalProvidersCount}) --</option>
                    {groupedProviderOptions.map((group) => (
                      <optgroup key={group.categoryName} label={group.categoryName}>
                        {group.providers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.categoryName} &gt; {p.businessName} ({p.email})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              )}

              {isRealProviderSelected && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  Registered provider selected: email auto-filled. Please enter your password to sign in.
                </p>
              )}
            </div>
          )}

          {/* Cascading Staff Dropdowns (Category -> Provider -> Staff) */}
          {selectedRole === 'staff' && (
            <div className="space-y-2.5 pt-2 animate-fadeIn">
              <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Select Staff Member ({demoAccounts.staff?.length || 0} Active Technicians):
              </p>

              {demoLoading ? (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                  <span>Loading categories, providers, and staff...</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div>
                    <label htmlFor="staff-category-select" className="block text-[10px] font-bold text-slate-500 mb-1">
                      1. Category
                    </label>
                    <select
                      id="staff-category-select"
                      value={staffCategorySlug}
                      onChange={(e) => handleStaffCategoryChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <option value="">-- Choose Category --</option>
                      {staffCategoriesList.map((cat) => (
                        <option key={cat._id || cat.slug} value={cat.slug}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="staff-provider-select" className="block text-[10px] font-bold text-slate-500 mb-1">
                      2. Provider
                    </label>
                    <select
                      id="staff-provider-select"
                      value={staffProviderId}
                      disabled={!staffCategorySlug}
                      onChange={(e) => handleStaffProviderChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-50"
                    >
                      <option value="">
                        {staffCategorySlug ? `-- Choose Provider (${staffProvidersInCategory.length}) --` : '-- Select category first --'}
                      </option>
                      {staffProvidersInCategory.map((p) => (
                        <option key={p.userId} value={String(p.userId)}>
                          {p.businessName} ({p.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="staff-member-select" className="block text-[10px] font-bold text-slate-500 mb-1">
                      3. Staff Member
                    </label>
                    <select
                      id="staff-member-select"
                      value={selectedStaffEmail}
                      disabled={!staffProviderId}
                      onChange={(e) => handleStaffMemberChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-50"
                    >
                      <option value="">
                        {staffProviderId ? `-- Choose Staff (${staffMembersForProvider.length}) --` : '-- Select provider first --'}
                      </option>
                      {staffMembersForProvider.map((s) => (
                        <option key={s.email} value={s.email}>
                          {s.name} — {s.skills?.length ? s.skills.join(', ') : s.staffSpecialty} ({s.email})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {isRealStaffSelected && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  Custom staff selected: email auto-filled. Please enter the staff password to sign in.
                </p>
              )}
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Email Address</label>
            <div className="relative">
              <input
                id="login-email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
            <div className="relative">
              <input
                id="login-password-input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            </div>
          </div>

          <button
            id="login-submit-btn"
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-xl shadow-brand-500/25 transition-all flex items-center justify-center gap-2"
          >
            {loading ? 'Authenticating...' : 'Sign In'} <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-xs text-center text-slate-500">
          Don&apos;t have an account yet?{' '}
          <Link to="/register" className="font-bold text-brand-600 dark:text-brand-400 hover:underline">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
};
