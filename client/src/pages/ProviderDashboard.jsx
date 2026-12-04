import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  IndianRupee,
  Calendar,
  CheckCircle,
  Plus,
  Edit,
  Check,
  X,
  Sliders,
  Sparkles,
  Upload,
  Image as ImageIcon,
  Users,
  MapPin,
  Briefcase,
  Zap,
  AlertTriangle,
  Trash2,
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
  Modal,
  StatusBadge,
  PriceTag,
  ServiceImage,
  Avatar,
  DataTable,
  EmptyState,
} from '../components/ui';
import { useToast } from '../context/ToastContext';

export const ProviderDashboard = () => {
  const { showSuccess, showError } = useToast();
  const [activeNav, setActiveNav] = useState('bookings');
  const [searchQuery, setSearchQuery] = useState('');

  // Staff assignment modal
  const [assignBooking, setAssignBooking] = useState(null);
  const [selectedStaffId, setSelectedStaffId] = useState('');

  // Add & Remove Staff modal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [removeStaffTarget, setRemoveStaffTarget] = useState(null);
  const [staffFormErrors, setStaffFormErrors] = useState({});
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    password: 'password123',
    phone: '',
    skills: '',
  });

  // Add/Edit Service form
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [serviceForm, setServiceForm] = useState({
    title: '',
    description: '',
    category: '',
    price: '',
    duration: '60',
    locationType: 'at_home',
    city: 'Mumbai',
    tags: '',
  });
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiImageOptions, setAiImageOptions] = useState([]);
  const [selectedImages, setSelectedImages] = useState([]);
  const [imageTab, setImageTab] = useState('ai');
  const [uploadingImage, setUploadingImage] = useState(false);

  const { data: stats } = useQuery({
    queryKey: ['analytics', 'provider'],
    queryFn: async () => (await API.get('/analytics/provider')).data.data,
  });

  const { data: bookings = [], refetch: refetchBookings, isFetching } = useQuery({
    queryKey: ['bookings', 'provider'],
    queryFn: async () => (await API.get('/bookings/provider')).data.data || [],
  });

  const { data: myServices = [] } = useQuery({
    queryKey: ['services', 'provider', 'me'],
    queryFn: async () => (await API.get('/services/provider/me')).data.data || [],
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await API.get('/categories')).data.data || [],
  });

  const { data: availability, refetch: refetchAvailability } = useQuery({
    queryKey: ['availability', 'me'],
    queryFn: async () => (await API.get('/availability/me')).data.data,
  });

  const [scheduleDraft, setScheduleDraft] = useState(null);
  const activeSchedule = scheduleDraft || availability?.weeklySchedule || [];

  const { data: staffList = [] } = useQuery({
    queryKey: ['staff', 'provider'],
    queryFn: async () => (await API.get('/staff')).data.data || [],
  });

  const { data: demoConfig } = useQuery({
    queryKey: ['auth', 'demo-meta'],
    queryFn: async () => {
      try {
        return (await API.get('/auth/demo-accounts', { silentError: true })).data.data;
      } catch {
        return { enabled: false, staffMin: 3 };
      }
    },
    staleTime: 60000,
  });

  const staffMin = demoConfig?.staffMin || 3;
  const isProductionEnv = import.meta.env.PROD || demoConfig?.enabled === false;

  // Fetch slot-aware staff availability when assigning
  const { data: slotStaffList = [] } = useQuery({
    queryKey: ['staff', 'slot-check', assignBooking?._id],
    enabled: Boolean(assignBooking),
    queryFn: async () => {
      const params = new URLSearchParams({
        date: assignBooking.date,
        startTime: assignBooking.startTime,
        endTime: assignBooking.endTime,
      });
      return (await API.get(`/staff?${params.toString()}`)).data.data || [];
    },
  });

  const bookingStatusMutation = useMutation({
    mutationFn: async ({ id, status }) => (await API.put(`/bookings/${id}/status`, { status })).data,
    onSuccess: () => {
      showSuccess('Booking status updated');
      invalidateBookingQueries();
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const assignStaffMutation = useMutation({
    mutationFn: async ({ bookingId, staffId, autoAssign }) =>
      (await API.patch(`/bookings/${bookingId}/assign-staff`, { staffId, autoAssign })).data,
    onSuccess: () => {
      showSuccess('Staff assigned to booking');
      setAssignBooking(null);
      setSelectedStaffId('');
      invalidateBookingQueries();
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const createStaffMutation = useMutation({
    mutationFn: async (payload) => (await API.post('/staff', payload)).data,
    onSuccess: () => {
      showSuccess('Staff member added to your team');
      setShowAddStaff(false);
      setStaffFormErrors({});
      setStaffForm({ name: '', email: '', password: 'password123', phone: '', skills: '' });
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const deleteStaffMutation = useMutation({
    mutationFn: async (staffId) => (await API.delete(`/staff/${staffId}`)).data,
    onSuccess: () => {
      showSuccess('Staff member removed from active roster');
      setRemoveStaffTarget(null);
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
    onError: (err) => {
      setRemoveStaffTarget(null);
      showError(extractApiError(err).message);
    },
  });

  const validateAndSubmitStaff = (e) => {
    e.preventDefault();
    const errs = {};
    const cleanName = staffForm.name.trim();
    if (!cleanName || cleanName.length < 2 || !/^[a-zA-Z\s]+$/.test(cleanName)) {
      errs.name = 'Name must be at least 2 characters (letters and spaces only)';
    }
    const digits = staffForm.phone.replace(/\D/g, '');
    if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
      errs.phone = 'Enter a valid 10-digit mobile number starting with 6-9';
    }
    if (!staffForm.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(staffForm.email.trim())) {
      errs.email = 'Enter a valid email address';
    }
    if (!staffForm.skills.trim()) {
      errs.skills = 'Enter at least one skill (comma-separated)';
    }
    if (!staffForm.password || staffForm.password.length < 6) {
      errs.password = 'Password must be at least 6 characters';
    }
    setStaffFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    createStaffMutation.mutate({
      name: cleanName,
      email: staffForm.email.trim().toLowerCase(),
      phone: digits,
      skills: staffForm.skills,
      staffSpecialty: staffForm.skills.split(',')[0].trim(),
      password: staffForm.password,
    });
  };

  const saveServiceMutation = useMutation({
    mutationFn: async ({ id, payload }) =>
      id ? (await API.put(`/services/${id}`, payload)).data : (await API.post('/services', payload)).data,
    onSuccess: (_, vars) => {
      showSuccess(vars.id ? 'Service updated successfully' : 'Service published successfully');
      setShowServiceModal(false);
      setEditingServiceId(null);
      queryClient.invalidateQueries({ queryKey: ['services'] });
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const saveScheduleMutation = useMutation({
    mutationFn: async (weeklySchedule) =>
      (await API.put('/availability/me', { weeklySchedule, bufferTime: availability?.bufferTime || 15 })).data,
    onSuccess: () => {
      showSuccess('Weekly schedule saved');
      setScheduleDraft(null);
      refetchAvailability();
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const handleGenerateAiImages = async () => {
    if (!serviceForm.title.trim()) {
      showError('Please enter a service title first.');
      return;
    }
    setAiGenerating(true);
    try {
      const selectedCat = categories.find((c) => c._id === serviceForm.category);
      const res = await API.post('/services/generate-image', {
        title: serviceForm.title,
        description: serviceForm.description,
        categoryName: isCustomCategory ? customCategoryName : selectedCat?.name || '',
        categorySlug: selectedCat?.slug || '',
        count: 4,
      });
      const urls = res.data?.data?.imageUrls || [];
      setAiImageOptions(urls);
      setSelectedImages((prev) => {
        const merged = [...prev];
        urls.forEach((u) => {
          if (!merged.includes(u) && merged.length < 6) merged.push(u);
        });
        return merged;
      });
    } catch {
      // handled by interceptor
    } finally {
      setAiGenerating(false);
    }
  };

  const handleFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fd = new FormData();
    for (let i = 0; i < files.length; i++) fd.append('images', files[i]);
    setUploadingImage(true);
    try {
      const res = await API.post('/services/upload-image', fd);
      const urls = res.data?.data?.imageUrls || [];
      setSelectedImages((prev) => [...urls, ...prev.filter((u) => !urls.includes(u))].slice(0, 6));
    } finally {
      setUploadingImage(false);
    }
  };

  const openAddService = () => {
    setEditingServiceId(null);
    setIsCustomCategory(false);
    setCustomCategoryName('');
    setServiceForm({
      title: '',
      description: '',
      category: categories[0]?._id || '',
      price: '',
      duration: '60',
      locationType: 'at_home',
      city: 'Mumbai',
      tags: '',
    });
    setSelectedImages([]);
    setAiImageOptions([]);
    setShowServiceModal(true);
  };

  const openEditService = (srv) => {
    setEditingServiceId(srv._id);
    setIsCustomCategory(false);
    setCustomCategoryName('');
    setServiceForm({
      title: srv.title || '',
      description: srv.description || '',
      category: srv.category?._id || srv.category || '',
      price: String(srv.price || ''),
      duration: String(srv.duration || '60'),
      locationType: srv.locationType || 'at_home',
      city: srv.city || 'Mumbai',
      tags: Array.isArray(srv.tags) ? srv.tags.join(', ') : '',
    });
    setSelectedImages(srv.images || []);
    setAiImageOptions([]);
    setShowServiceModal(true);
  };

  const filteredBookings = useMemo(() => {
    if (!searchQuery.trim()) return bookings;
    const term = searchQuery.toLowerCase();
    return bookings.filter(
      (b) =>
        b.bookingNumber?.toLowerCase().includes(term) ||
        b.service?.title?.toLowerCase().includes(term) ||
        b.customer?.name?.toLowerCase().includes(term)
    );
  }, [bookings, searchQuery]);

  const revenueChartData = useMemo(() => {
    const map = new Map();
    bookings.forEach((b) => {
      if (['confirmed', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'].includes(b.status)) {
        const label = b.date || 'Today';
        map.set(label, (map.get(label) || 0) + (Number(b.totalPrice) || 0));
      }
    });
    return [...map.entries()].slice(-7).map(([date, revenue]) => ({ date, revenue }));
  }, [bookings]);

  const navItems = [
    { id: 'bookings', label: 'Bookings & Dispatch', icon: Calendar, badge: bookings.length },
    { id: 'staff', label: 'Staff Team', icon: Users, badge: staffList.length },
    { id: 'services', label: 'My Services', icon: Briefcase, badge: myServices.length },
    { id: 'analytics', label: 'Revenue Analytics', icon: IndianRupee },
    { id: 'availability', label: 'Weekly Schedule', icon: Sliders },
  ];

  const bookingColumns = [
    {
      key: 'bookingNumber',
      label: 'Booking',
      sortable: true,
      accessor: (b) => b.bookingNumber,
      render: (b) => (
        <div>
          <p className="font-bold text-slate-900 dark:text-white line-clamp-1">{b.service?.title}</p>
          <span className="font-mono text-[10px] text-slate-400">#{b.bookingNumber}</span>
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
          <span className="font-semibold">{b.customer?.name}</span>
        </div>
      ),
    },
    {
      key: 'date',
      label: 'Date / Time',
      sortable: true,
      accessor: (b) => `${b.date} ${b.startTime}`,
      render: (b) => (
        <div>
          <p className="font-semibold">{b.date}</p>
          <p className="text-[11px] text-slate-400">{b.startTime}</p>
        </div>
      ),
    },
    {
      key: 'assignedStaff',
      label: 'Assigned Staff',
      accessor: (b) => b.assignedStaff?.name || 'Unassigned',
      render: (b) =>
        b.assignedStaff ? (
          <div className="flex items-center gap-1.5">
            <Avatar user={b.assignedStaff} size="xs" />
            <span className="font-semibold text-brand-600 dark:text-brand-400">
              {b.assignedStaff.name}
            </span>
          </div>
        ) : (
          <span className="text-slate-400 italic">Unassigned</span>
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
      key: 'actions',
      label: 'Actions',
      render: (b) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {b.status === 'pending' && (
            <>
              <Button
                size="xs"
                variant="success"
                onClick={() => bookingStatusMutation.mutate({ id: b._id, status: 'confirmed' })}
              >
                <Check className="w-3 h-3" /> Accept
              </Button>
              <Button
                size="xs"
                variant="danger"
                onClick={() => bookingStatusMutation.mutate({ id: b._id, status: 'rejected' })}
              >
                <X className="w-3 h-3" />
              </Button>
            </>
          )}
          {['pending', 'confirmed', 'assigned', 'rescheduled'].includes(b.status) && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                setAssignBooking(b);
                setSelectedStaffId(b.assignedStaff?._id || '');
              }}
            >
              <Users className="w-3 h-3" /> {b.assignedStaff ? 'Reassign' : 'Assign Staff'}
            </Button>
          )}
          {['assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'].includes(b.status) && (
            <Link to={`/track/${b._id}`}>
              <Button size="xs" variant="ghost">
                <MapPin className="w-3 h-3" /> Track
              </Button>
            </Link>
          )}
        </div>
      ),
    },
  ];

  return (
    <DashboardShell
      title="Provider Operations"
      subtitle="Dispatch technicians, manage service listings with AI/photo previews, and monitor revenue in ₹."
      roleLabel="Provider"
      navItems={navItems}
      activeNav={activeNav}
      onNavChange={setActiveNav}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search booking or customer..."
      onRefresh={() => refetchBookings()}
      refreshing={isFetching}
      headerActions={
        <Button size="sm" onClick={openAddService}>
          <Plus className="w-4 h-4" /> Add Service
        </Button>
      }
    >
      {/* KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Revenue (₹)', value: formatPrice(stats?.totalRevenue || 0), icon: IndianRupee },
          { label: 'Total Bookings', value: stats?.totalBookings ?? bookings.length, icon: Calendar },
          { label: 'Team Staff', value: staffList.length, icon: Users },
          { label: 'Active Services', value: myServices.length, icon: CheckCircle },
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

      {/* TAB: BOOKINGS & STAFF DISPATCH */}
      {activeNav === 'bookings' && (
        <Card>
          <CardContent className="space-y-4">
            <h2 className="font-display font-bold text-base">Incoming Bookings &amp; Staff Dispatch</h2>
            <DataTable columns={bookingColumns} data={filteredBookings} searchable={false} pageSize={8} />
          </CardContent>
        </Card>
      )}

      {/* TAB: STAFF TEAM */}
      {activeNav === 'staff' && (
        <Card>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-display font-bold text-base">Field Staff Team ({staffList.length})</h2>
                <p className="text-xs text-slate-500">Add technicians so you can assign them to customer bookings.</p>
              </div>
              <Button id="open-add-staff-btn" size="sm" onClick={() => setShowAddStaff(true)}>
                <Plus className="w-4 h-4" /> Add Staff
              </Button>
            </div>

            {(isProductionEnv || staffList.length < staffMin) && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Add staff to reach the minimum of {staffMin} ({staffList.length}/{staffMin} active).
                </span>
                <Button size="xs" variant="outline" onClick={() => setShowAddStaff(true)}>
                  Add Staff
                </Button>
              </div>
            )}

            {staffList.length === 0 ? (
              <EmptyState
                title="No staff members yet"
                description="Add your technicians to enable staff dispatch and live customer tracking."
                actionText="Add First Staff Member"
                onAction={() => setShowAddStaff(true)}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {staffList.map((st) => (
                  <Card key={st._id} className="p-4 flex flex-col justify-between space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar user={st} size="md" />
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate">{st.name}</p>
                            <p className="text-xs text-slate-500 truncate">{st.staffSpecialty || 'Field Specialist'}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRemoveStaffTarget(st)}
                          aria-label={`Remove ${st.name}`}
                          className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                          title="Remove staff member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {Array.isArray(st.skills) && st.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {st.skills.slice(0, 3).map((sk) => (
                            <span
                              key={sk}
                              className="px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 text-[10px] font-semibold"
                            >
                              {sk}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-xs text-slate-400 truncate">{st.email}</p>
                      <div className="flex items-center justify-between text-xs">
                        {st.phone && <span className="font-semibold text-slate-600 dark:text-slate-300">{st.phone}</span>}
                        {st.hasActiveJob && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            On Active Job ({st.activeJobCount})
                          </span>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB: MY SERVICES */}
      {activeNav === 'services' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {myServices.map((srv) => (
            <Card key={srv._id} hover className="overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800">
                <ServiceImage
                  src={srv.images?.[0]}
                  alt={srv.title}
                  categorySlug={srv.category?.slug}
                  categoryName={srv.category?.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">{srv.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {srv.duration} mins • {srv.city} • {srv.images?.length || 0} photos
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <PriceTag amount={srv.price} />
                  <Button size="xs" variant="outline" onClick={() => openEditService(srv)}>
                    <Edit className="w-3.5 h-3.5" /> Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* TAB: ANALYTICS */}
      {activeNav === 'analytics' && (
        <Card>
          <CardContent className="space-y-4">
            <h2 className="font-display font-bold text-base">Revenue Trend (₹ INR)</h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueChartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => formatPrice(v)} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatPrice(val)} />
                  <Bar dataKey="revenue" fill="#4338ca" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB: WEEKLY AVAILABILITY */}
      {activeNav === 'availability' && (
        <Card>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base">Weekly Availability Schedule</h2>
              <Button
                size="sm"
                loading={saveScheduleMutation.isPending}
                onClick={() => saveScheduleMutation.mutate(activeSchedule)}
              >
                Save Schedule
              </Button>
            </div>
            <div className="space-y-2.5">
              {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, idx) => {
                const cfg = activeSchedule.find((w) => w.dayOfWeek === idx) || {
                  dayOfWeek: idx,
                  isAvailable: true,
                  startTime: '09:00',
                  endTime: '18:00',
                };
                const patchDay = (patch) => {
                  const next = activeSchedule.map((w) => (w.dayOfWeek === idx ? { ...w, ...patch } : w));
                  setScheduleDraft(next);
                };
                return (
                  <div
                    key={day}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-bold w-28">{day}</span>
                    <label className="flex items-center gap-2 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.isAvailable}
                        onChange={(e) => patchDay({ isAvailable: e.target.checked })}
                      />
                      {cfg.isAvailable ? 'Open' : 'Closed'}
                    </label>
                    {cfg.isAvailable && (
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={cfg.startTime}
                          onChange={(e) => patchDay({ startTime: e.target.value })}
                          className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800"
                        />
                        <span>to</span>
                        <input
                          type="time"
                          value={cfg.endTime}
                          onChange={(e) => patchDay({ endTime: e.target.value })}
                          className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ASSIGN STAFF MODAL */}
      <Modal
        isOpen={Boolean(assignBooking)}
        onClose={() => setAssignBooking(null)}
        title="Assign Technician to Booking"
        subtitle={`#${assignBooking?.bookingNumber || ''} • ${assignBooking?.date || ''} at ${assignBooking?.startTime || ''}`}
      >
        <div className="space-y-4">
          <Button
            className="w-full"
            variant="secondary"
            loading={assignStaffMutation.isPending}
            onClick={() => assignStaffMutation.mutate({ bookingId: assignBooking._id, autoAssign: true })}
          >
            <Zap className="w-4 h-4 text-amber-400" /> Auto-Assign Best Available Staff
          </Button>

          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              Or pick a specific staff member:
            </span>
            {slotStaffList.length === 0 ? (
              <p className="text-xs text-slate-500">
                No staff members found. Add staff under the &ldquo;Staff Team&rdquo; tab first.
              </p>
            ) : (
              slotStaffList.map((st) => (
                <button
                  key={st._id}
                  type="button"
                  disabled={st.isBusyAtSlot}
                  onClick={() => setSelectedStaffId(st._id)}
                  className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-3 text-xs transition-all ${
                    st.isBusyAtSlot
                      ? 'opacity-55 bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 cursor-not-allowed'
                      : selectedStaffId === st._id
                      ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:border-brand-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar user={st} size="sm" />
                    <div>
                      <p className="font-bold">{st.name}</p>
                      <p className="text-[11px] text-slate-400">{st.staffSpecialty}</p>
                    </div>
                  </div>
                  {st.isBusyAtSlot ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600">
                      <AlertTriangle className="w-3.5 h-3.5" /> Busy at this time
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-emerald-600">Available</span>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setAssignBooking(null)}>
              Cancel
            </Button>
            <Button
              disabled={!selectedStaffId}
              loading={assignStaffMutation.isPending}
              onClick={() =>
                assignStaffMutation.mutate({ bookingId: assignBooking._id, staffId: selectedStaffId })
              }
            >
              Assign Selected Staff
            </Button>
          </div>
        </div>
      </Modal>

      {/* ADD STAFF MODAL */}
      <Modal
        isOpen={showAddStaff}
        onClose={() => {
          setShowAddStaff(false);
          setStaffFormErrors({});
        }}
        title="Add Technician / Staff Member"
      >
        <form className="space-y-4" onSubmit={validateAndSubmitStaff} noValidate>
          <div>
            <label htmlFor="add-staff-name" className="block text-xs font-bold mb-1">Full Name *</label>
            <input
              id="add-staff-name"
              type="text"
              placeholder="e.g. Ramesh Kulkarni"
              value={staffForm.name}
              onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            {staffFormErrors.name && <p className="text-[11px] text-rose-500 mt-1">{staffFormErrors.name}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-staff-email" className="block text-xs font-bold mb-1">Email *</label>
              <input
                id="add-staff-email"
                type="email"
                placeholder="tech@smartservice.com"
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              {staffFormErrors.email && <p className="text-[11px] text-rose-500 mt-1">{staffFormErrors.email}</p>}
            </div>
            <div>
              <label htmlFor="add-staff-phone" className="block text-xs font-bold mb-1">10-Digit Mobile *</label>
              <input
                id="add-staff-phone"
                type="tel"
                maxLength={10}
                placeholder="9876543210"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              {staffFormErrors.phone && <p className="text-[11px] text-rose-500 mt-1">{staffFormErrors.phone}</p>}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-staff-skills" className="block text-xs font-bold mb-1">Skills *</label>
              <input
                id="add-staff-skills"
                type="text"
                placeholder="e.g. Foam Wash, Detailing"
                value={staffForm.skills}
                onChange={(e) => setStaffForm({ ...staffForm, skills: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              {staffFormErrors.skills && <p className="text-[11px] text-rose-500 mt-1">{staffFormErrors.skills}</p>}
            </div>
            <div>
              <label htmlFor="add-staff-password" className="block text-xs font-bold mb-1">Login Password *</label>
              <input
                id="add-staff-password"
                type="password"
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              {staffFormErrors.password && <p className="text-[11px] text-rose-500 mt-1">{staffFormErrors.password}</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowAddStaff(false)}>
              Cancel
            </Button>
            <Button id="create-staff-submit-btn" type="submit" loading={createStaffMutation.isPending}>
              Create Staff Account
            </Button>
          </div>
        </form>
      </Modal>

      {/* CONFIRM REMOVE STAFF MODAL */}
      <Modal
        isOpen={Boolean(removeStaffTarget)}
        onClose={() => setRemoveStaffTarget(null)}
        title="Remove Staff Member"
        subtitle={removeStaffTarget?.email || ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoveStaffTarget(null)}>
              Cancel
            </Button>
            <Button
              id="confirm-remove-staff-btn"
              variant="danger"
              loading={deleteStaffMutation.isPending}
              onClick={() => {
                if (removeStaffTarget?.hasActiveJob) {
                  showError(
                    `Cannot remove ${removeStaffTarget.name} because they have ${removeStaffTarget.activeJobCount} active job(s). Please reassign their booking first.`
                  );
                  setRemoveStaffTarget(null);
                  return;
                }
                deleteStaffMutation.mutate(removeStaffTarget._id);
              }}
            >
              Confirm Remove
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {removeStaffTarget?.hasActiveJob && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {removeStaffTarget.name} currently has {removeStaffTarget.activeJobCount} active job(s). Please reassign their booking first.
              </span>
            </div>
          )}
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Are you sure you want to deactivate <strong>{removeStaffTarget?.name}</strong>? Historical bookings will remain intact. If they have any active jobs, please reassign those bookings first.
          </p>
        </div>
      </Modal>

      {/* ADD / EDIT SERVICE MODAL WITH PREVIEW BEFORE SAVING */}
      <Modal
        isOpen={showServiceModal}
        onClose={() => setShowServiceModal(false)}
        title={editingServiceId ? 'Edit Service & Preview Images' : 'Create New Service'}
        maxWidth="max-w-2xl"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const finalCategory = isCustomCategory ? customCategoryName : serviceForm.category;
            saveServiceMutation.mutate({
              id: editingServiceId,
              payload: {
                ...serviceForm,
                category: finalCategory,
                images: selectedImages,
                currency: 'INR',
                currencySymbol: '₹',
              },
            });
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Service Title</label>
              <input
                type="text"
                required
                value={serviceForm.title}
                onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Category</label>
              <select
                required={!isCustomCategory}
                value={isCustomCategory ? 'custom' : serviceForm.category}
                onChange={(e) => {
                  if (e.target.value === 'custom') {
                    setIsCustomCategory(true);
                  } else {
                    setIsCustomCategory(false);
                    setServiceForm({ ...serviceForm, category: e.target.value });
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
                <option value="custom">+ Custom Category</option>
              </select>
              {isCustomCategory && (
                <input
                  type="text"
                  required
                  placeholder="Enter custom category..."
                  value={customCategoryName}
                  onChange={(e) => setCustomCategoryName(e.target.value)}
                  className="w-full mt-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Description</label>
            <textarea
              required
              rows={3}
              value={serviceForm.description}
              onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Price (₹ INR)</label>
              <input
                type="number"
                required
                min="1"
                value={serviceForm.price}
                onChange={(e) => setServiceForm({ ...serviceForm, price: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Duration (mins)</label>
              <input
                type="number"
                required
                value={serviceForm.duration}
                onChange={(e) => setServiceForm({ ...serviceForm, duration: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">City</label>
              <input
                type="text"
                required
                value={serviceForm.city}
                onChange={(e) => setServiceForm({ ...serviceForm, city: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          {/* IMAGE SOURCE & PREVIEW */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-brand-500" /> Service Images (4+ required)
              </span>
              <div className="flex gap-2">
                <Button
                  size="xs"
                  variant={imageTab === 'ai' ? 'primary' : 'outline'}
                  onClick={() => setImageTab('ai')}
                >
                  <Sparkles className="w-3.5 h-3.5" /> AI Generate
                </Button>
                <Button
                  size="xs"
                  variant={imageTab === 'upload' ? 'primary' : 'outline'}
                  onClick={() => setImageTab('upload')}
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Files
                </Button>
              </div>
            </div>

            {imageTab === 'ai' && (
              <div className="space-y-3">
                <Button size="sm" onClick={handleGenerateAiImages} loading={aiGenerating}>
                  <Sparkles className="w-3.5 h-3.5" /> Generate From Title &amp; Description
                </Button>
                {aiImageOptions.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {aiImageOptions.map((url) => {
                      const active = selectedImages.includes(url);
                      return (
                        <button
                          key={url}
                          type="button"
                          onClick={() =>
                            setSelectedImages((prev) =>
                              prev.includes(url) ? prev.filter((x) => x !== url) : [...prev, url].slice(0, 6)
                            )
                          }
                          className={`relative rounded-xl overflow-hidden border-2 ${
                            active ? 'border-brand-600' : 'border-transparent opacity-70'
                          }`}
                        >
                          <img src={url} alt="" className="w-full h-20 object-cover" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {imageTab === 'upload' && (
              <div>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="text-xs"
                />
                {uploadingImage && <p className="text-[11px] text-brand-600 mt-1">Uploading...</p>}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-xs font-semibold">
                Preview Before Saving ({selectedImages.length} selected)
              </p>
              {selectedImages.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {selectedImages.map((url, idx) => (
                    <div key={url + idx} className="relative rounded-xl overflow-hidden">
                      <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-16 object-cover" />
                      <button
                        type="button"
                        onClick={() => setSelectedImages((prev) => prev.filter((x) => x !== url))}
                        className="absolute top-1 right-1 p-0.5 rounded-full bg-slate-900/75 text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowServiceModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveServiceMutation.isPending}>
              {editingServiceId ? 'Save Changes' : 'Publish Service'}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
};
