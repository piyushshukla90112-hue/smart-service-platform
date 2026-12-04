import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Users,
  Briefcase,
  IndianRupee,
  Calendar,
  Layers,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Upload,
  Check,
  X,
  Plus,
  MapPin,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import API, { extractApiError } from '../services/api';
import { formatPrice } from '../utils/currencyFormatter';
import { invalidateBookingQueries, queryClient } from '../lib/queryClient';
import { DashboardShell } from '../components/layout/DashboardShell';
import {
  Card,
  CardContent,
  Button,
  Badge,
  StatusBadge,
  PriceTag,
  Avatar,
  DataTable,
  ServiceImage,
} from '../components/ui';
import { useToast } from '../context/ToastContext';

export const AdminDashboard = () => {
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'bookings';
  const [activeNav, setActiveNav] = useState(initialTab);
  const [searchQuery, setSearchQuery] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showAddCat, setShowAddCat] = useState(false);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const handleNavChange = (tabId) => {
    setActiveNav(tabId);
    setSearchParams({ tab: tabId });
  };

  const { data: stats } = useQuery({
    queryKey: ['analytics', 'admin'],
    queryFn: async () => (await API.get('/analytics/admin')).data.data,
  });

  const { data: providers = [] } = useQuery({
    queryKey: ['admin', 'providers'],
    queryFn: async () => (await API.get('/analytics/admin/providers')).data.data || [],
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await API.get('/categories')).data.data || [],
  });

  const { data: bookingsData, refetch: refetchBookings, isFetching } = useQuery({
    queryKey: ['admin', 'bookings', categoryFilter, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '100' });
      if (categoryFilter) params.set('category', categoryFilter);
      if (statusFilter) params.set('status', statusFilter);
      return (await API.get(`/admin/bookings?${params.toString()}`)).data.data;
    },
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['admin', 'customers'],
    queryFn: async () => (await API.get('/admin/customers')).data.data || [],
  });

  const { data: imageAuditData } = useQuery({
    queryKey: ['admin', 'image-audit'],
    queryFn: async () => (await API.get('/admin/services/image-audit')).data.data,
  });

  const bookings = bookingsData?.bookings || [];
  const categorySummary = bookingsData?.categorySummary || [];
  const imageAuditServices = imageAuditData?.services || [];
  const imageAuditSummary = imageAuditData?.summary || { total: 0, needsReview: 0, healthy: 0 };

  const approveProviderMutation = useMutation({
    mutationFn: async ({ id, isApproved }) =>
      (await API.put(`/analytics/admin/providers/${id}/approve`, { isApproved })).data,
    onSuccess: () => {
      showSuccess('Provider status updated');
      queryClient.invalidateQueries({ queryKey: ['admin', 'providers'] });
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const createCategoryMutation = useMutation({
    mutationFn: async (payload) => (await API.post('/categories', payload)).data,
    onSuccess: () => {
      showSuccess('Category created');
      setShowAddCat(false);
      setCatName('');
      setCatDesc('');
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const replaceImagesMutation = useMutation({
    mutationFn: async ({ serviceId, formData, regenerateAI }) =>
      formData
        ? (await API.put(`/admin/services/${serviceId}/images`, formData)).data
        : (await API.put(`/admin/services/${serviceId}/images`, { regenerateAI })).data,
    onSuccess: () => {
      showSuccess('Service images updated');
      queryClient.invalidateQueries({ queryKey: ['admin', 'image-audit'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      invalidateBookingQueries();
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const filteredBookings = useMemo(() => {
    if (!searchQuery.trim()) return bookings;
    const term = searchQuery.toLowerCase();
    return bookings.filter(
      (b) =>
        b.bookingNumber?.toLowerCase().includes(term) ||
        b.service?.title?.toLowerCase().includes(term) ||
        b.customer?.name?.toLowerCase().includes(term) ||
        b.provider?.name?.toLowerCase().includes(term)
    );
  }, [bookings, searchQuery]);

  const pendingProvidersCount = providers.filter((p) => !p.isApproved).length;

  const navItems = [
    { id: 'bookings', label: 'System Bookings', icon: Calendar, badge: bookings.length },
    { id: 'providers', label: 'Providers', icon: Briefcase, badge: pendingProvidersCount || providers.length },
    { id: 'categories', label: 'Categories', icon: Layers, badge: categories.length },
    { id: 'customers', label: 'Customers', icon: Users, badge: customers.length },
    {
      id: 'image-review',
      label: 'Image Review',
      icon: ImageIcon,
      badge: imageAuditSummary.needsReview > 0 ? imageAuditSummary.needsReview : undefined,
    },
  ];

  const bookingColumns = [
    {
      key: 'bookingNumber',
      label: 'Ref #',
      sortable: true,
      accessor: (b) => b.bookingNumber,
      render: (b) => <span className="font-mono font-bold">#{b.bookingNumber}</span>,
    },
    {
      key: 'service',
      label: 'Service',
      accessor: (b) => b.service?.title || '',
      render: (b) => (
        <div className="flex items-center gap-2.5">
          <ServiceImage
            src={b.service?.images?.[0]}
            alt={b.service?.title}
            categorySlug={b.service?.category?.slug}
            className="w-8 h-8 rounded-lg object-cover shrink-0"
          />
          <span className="font-semibold line-clamp-1">{b.service?.title}</span>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      accessor: (b) => b.customer?.name || '',
      render: (b) => (
        <div className="flex items-center gap-2">
          <Avatar user={b.customer} size="xs" />
          <span>{b.customer?.name}</span>
        </div>
      ),
    },
    {
      key: 'provider',
      label: 'Provider & Staff',
      accessor: (b) => b.provider?.name || '',
      render: (b) => (
        <div>
          <p className="font-semibold">{b.provider?.name}</p>
          {b.assignedStaff && (
            <p className="text-[11px] text-brand-600 dark:text-brand-400">Staff: {b.assignedStaff.name}</p>
          )}
        </div>
      ),
    },
    {
      key: 'totalPrice',
      label: 'Amount',
      sortable: true,
      sortValue: (b) => Number(b.totalPrice) || 0,
      render: (b) => <PriceTag amount={b.totalPrice} />,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      accessor: (b) => b.status,
      render: (b) => <StatusBadge status={b.status} />,
    },
    {
      key: 'track',
      label: 'Track',
      render: (b) => (
        <Link to={`/track/${b._id}`}>
          <Button size="xs" variant="outline">
            <MapPin className="w-3 h-3" /> View
          </Button>
        </Link>
      ),
    },
  ];

  const customerColumns = [
    {
      key: 'name',
      label: 'Customer',
      sortable: true,
      accessor: (c) => `${c.name} ${c.email}`,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <Avatar user={c} size="sm" />
          <div>
            <p className="font-bold">{c.name}</p>
            <p className="text-[11px] text-slate-400">{c.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'phone', label: 'Phone', accessor: (c) => c.phone || 'N/A' },
    { key: 'bookingCount', label: 'Bookings', sortable: true, sortValue: (c) => c.bookingCount || 0 },
    {
      key: 'totalSpent',
      label: 'Total Spent',
      sortable: true,
      sortValue: (c) => c.totalSpent || 0,
      render: (c) => <PriceTag amount={c.totalSpent || 0} className="text-emerald-600" />,
    },
  ];

  return (
    <DashboardShell
      title="Admin Control Center"
      subtitle="Platform-wide MongoDB booking analytics, provider verification, live tracking, and image review."
      roleLabel="Admin"
      navItems={navItems}
      activeNav={activeNav}
      onNavChange={handleNavChange}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search booking, customer, provider..."
      onRefresh={() => refetchBookings()}
      refreshing={isFetching}
    >
      {/* KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Platform Revenue', value: formatPrice(stats?.totalPlatformRevenue || 0), icon: IndianRupee },
          { label: 'Total Bookings', value: bookingsData?.pagination?.totalSystemBookings ?? bookings.length, icon: Calendar },
          { label: 'Providers', value: stats?.totalProviders ?? providers.length, icon: Briefcase },
          { label: 'Customers', value: stats?.totalCustomers ?? customers.length, icon: Users },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase">{kpi.label}</p>
                  <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    {kpi.value}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* CATEGORY REVENUE CHART */}
      {categorySummary.length > 0 && activeNav === 'bookings' && (
        <Card>
          <CardContent className="space-y-4">
            <h2 className="font-display font-bold text-base">Revenue by Category (₹ INR)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categorySummary}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="categoryName" tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => formatPrice(v)} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatPrice(val)} />
                  <Bar dataKey="totalRevenue" fill="#4338ca" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB: BOOKINGS */}
      {activeNav === 'bookings' && (
        <Card>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base">System Bookings ({filteredBookings.length})</h2>
              <div className="flex flex-wrap gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <option value="">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="assigned">Assigned</option>
                  <option value="on_the_way">On the Way</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
            <DataTable columns={bookingColumns} data={filteredBookings} searchable={false} pageSize={10} />
          </CardContent>
        </Card>
      )}

      {/* TAB: PROVIDERS */}
      {activeNav === 'providers' && (
        <Card>
          <CardContent className="space-y-4">
            <h2 className="font-display font-bold text-base">Provider Directory ({providers.length})</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {providers.map((p) => (
                <Card key={p._id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar user={p.user} size="md" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{p.businessName || p.user?.name}</p>
                      <p className="text-xs text-slate-500 truncate">{p.user?.email}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <Badge tone={p.isApproved ? 'success' : 'warning'}>
                          {p.isApproved ? 'Approved' : 'Pending Review'}
                        </Badge>
                        {(p.categoryNames?.length
                          ? p.categoryNames
                          : [p.category?.name || p.customCategory || 'General']
                        ).map((catLabel) => (
                          <Badge key={catLabel} tone="brand">
                            {catLabel}
                          </Badge>
                        ))}
                        <span className="text-[11px] text-slate-400 font-semibold">
                          • {p.serviceCount ?? 0} services
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!p.isApproved ? (
                      <Button
                        size="xs"
                        variant="success"
                        onClick={() => approveProviderMutation.mutate({ id: p._id, isApproved: true })}
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </Button>
                    ) : (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => approveProviderMutation.mutate({ id: p._id, isApproved: false })}
                      >
                        <X className="w-3.5 h-3.5" /> Revoke
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB: CATEGORIES */}
      {activeNav === 'categories' && (
        <Card>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base">Categories ({categories.length})</h2>
              <Button size="sm" onClick={() => setShowAddCat((v) => !v)}>
                <Plus className="w-4 h-4" /> Add Category
              </Button>
            </div>
            {showAddCat && (
              <form
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  createCategoryMutation.mutate({ name: catName, description: catDesc });
                }}
              >
                <input
                  type="text"
                  required
                  placeholder="Category name"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="Description"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <Button size="sm" type="submit" loading={createCategoryMutation.isPending}>
                  Create Category
                </Button>
              </form>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {categories.map((c) => (
                <Card key={c._id} className="overflow-hidden">
                  <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800">
                    <ServiceImage
                      src={c.image || c.coverImage}
                      alt={c.name}
                      categorySlug={c.slug}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <CardContent className="p-4">
                    <h3 className="font-bold text-sm">{c.name}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-1">{c.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB: CUSTOMERS */}
      {activeNav === 'customers' && (
        <Card>
          <CardContent className="space-y-4">
            <h2 className="font-display font-bold text-base">Registered Customers ({customers.length})</h2>
            <DataTable columns={customerColumns} data={customers} searchPlaceholder="Search customers..." />
          </CardContent>
        </Card>
      )}

      {/* TAB: ADMIN IMAGE REVIEW */}
      {activeNav === 'image-review' && (
        <Card>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-brand-500" /> Admin Service Image Review
                </h2>
                <p className="text-xs text-slate-500">
                  Healthy: <strong className="text-emerald-600">{imageAuditSummary.healthy}</strong> • Flagged:{' '}
                  <strong className="text-rose-600">{imageAuditSummary.needsReview}</strong>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {imageAuditServices.map((srv) => (
                <Card key={srv._id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm">{srv.title}</h3>
                      <p className="text-xs text-slate-500">
                        {srv.category?.name || 'Uncategorized'} • {srv.imageCount} images
                      </p>
                    </div>
                    <Badge tone={srv.needsReview ? 'danger' : 'success'}>
                      {srv.needsReview ? 'Needs Review' : 'Verified'}
                    </Badge>
                  </div>

                  {srv.issues?.length > 0 && (
                    <ul className="text-xs text-rose-600 list-disc pl-4 space-y-0.5">
                      {srv.issues.map((iss, i) => (
                        <li key={i}>{iss}</li>
                      ))}
                    </ul>
                  )}

                  <div className="grid grid-cols-4 gap-2">
                    {(srv.images || []).slice(0, 4).map((url, idx) => (
                      <ServiceImage
                        key={url + idx}
                        src={url}
                        alt={`${srv.title} ${idx + 1}`}
                        categorySlug={srv.category?.slug}
                        className="w-full h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="xs"
                      loading={replaceImagesMutation.isPending}
                      onClick={() => replaceImagesMutation.mutate({ serviceId: srv._id, regenerateAI: true })}
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Replace via AI
                    </Button>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer hover:bg-slate-200">
                      <Upload className="w-3.5 h-3.5" /> Upload New
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const files = e.target.files;
                          if (!files || files.length === 0) return;
                          const fd = new FormData();
                          for (let i = 0; i < files.length; i++) fd.append('images', files[i]);
                          replaceImagesMutation.mutate({ serviceId: srv._id, formData: fd });
                        }}
                      />
                    </label>
                  </div>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </DashboardShell>
  );
};
