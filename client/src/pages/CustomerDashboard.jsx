import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Calendar,
  Clock,
  CheckCircle,
  Star,
  MapPin,
  CreditCard,
  RefreshCw,
  XCircle,
  IndianRupee,
  LayoutDashboard,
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
import { invalidateBookingQueries } from '../lib/queryClient';
import { DashboardShell } from '../components/layout/DashboardShell';
import {
  Card,
  CardContent,
  Button,
  Modal,
  StatusBadge,
  PriceTag,
  Rating,
  ServiceImage,
  Avatar,
  DataTable,
  EmptyState,
} from '../components/ui';
import { useToast } from '../context/ToastContext';

export const CustomerDashboard = () => {
  const { showSuccess, showError } = useToast();
  const [activeNav, setActiveNav] = useState('bookings');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('10:00');

  const [reviewTarget, setReviewTarget] = useState(null);
  const [serviceRating, setServiceRating] = useState(5);
  const [staffRating, setStaffRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const { data: stats } = useQuery({
    queryKey: ['analytics', 'customer'],
    queryFn: async () => {
      const res = await API.get('/analytics/customer');
      return res.data.data;
    },
  });

  const {
    data: bookings = [],
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['bookings', 'customer', statusFilter],
    queryFn: async () => {
      const res = await API.get(`/bookings/customer${statusFilter ? `?status=${statusFilter}` : ''}`);
      return res.data.data || [];
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ id, reason }) => {
      const res = await API.put(`/bookings/${id}/cancel`, { reason });
      return res.data;
    },
    onSuccess: () => {
      showSuccess('Booking cancelled successfully');
      setCancelTarget(null);
      setCancelReason('');
      invalidateBookingQueries();
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const rescheduleMutation = useMutation({
    mutationFn: async ({ id, newDate: d, newStartTime }) => {
      const res = await API.put(`/bookings/${id}/reschedule`, { newDate: d, newStartTime });
      return res.data;
    },
    onSuccess: () => {
      showSuccess('Booking rescheduled successfully');
      setRescheduleTarget(null);
      invalidateBookingQueries();
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const payMutation = useMutation({
    mutationFn: async (bookingId) => {
      const res = await API.post('/payments/checkout', { bookingId, method: 'upi' });
      return res.data;
    },
    onSuccess: () => {
      showSuccess('Payment confirmed');
      invalidateBookingQueries();
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const reviewMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await API.post('/reviews', payload);
      return res.data;
    },
    onSuccess: () => {
      showSuccess('Thank you! Your review has been submitted.');
      setReviewTarget(null);
      setReviewComment('');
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
        b.provider?.name?.toLowerCase().includes(term)
    );
  }, [bookings, searchQuery]);

  const spendingChartData = useMemo(() => {
    const map = new Map();
    bookings.forEach((b) => {
      if (['confirmed', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'].includes(b.status)) {
        const cat = b.categoryName || b.service?.category?.name || 'Service';
        map.set(cat, (map.get(cat) || 0) + (Number(b.totalPrice) || 0));
      }
    });
    return [...map.entries()].map(([name, amount]) => ({ name, amount }));
  }, [bookings]);

  const navItems = [
    { id: 'bookings', label: 'My Bookings', icon: Calendar, badge: bookings.length },
    { id: 'analytics', label: 'Spending Insights', icon: LayoutDashboard },
  ];

  const columns = [
    {
      key: 'bookingNumber',
      label: 'Booking',
      sortable: true,
      accessor: (b) => b.bookingNumber,
      render: (b) => (
        <div className="flex items-center gap-3">
          <ServiceImage
            src={b.service?.images?.[0]}
            alt={b.service?.title}
            categorySlug={b.service?.category?.slug}
            className="w-10 h-10 rounded-xl object-cover shrink-0"
          />
          <div>
            <p className="font-bold text-slate-900 dark:text-white line-clamp-1">{b.service?.title}</p>
            <span className="font-mono text-[10px] text-slate-400">#{b.bookingNumber}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'provider',
      label: 'Provider & Staff',
      accessor: (b) => b.provider?.name || '',
      render: (b) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <Avatar user={b.provider} size="xs" />
            <span className="font-semibold text-slate-800 dark:text-slate-200">{b.provider?.name}</span>
          </div>
          {b.assignedStaff && (
            <div className="text-[11px] text-brand-600 dark:text-brand-400 font-semibold space-y-0.5">
              <p>Staff: {b.assignedStaff.name}</p>
              {b.assignedStaff.phone && (
                <a
                  href={`tel:${b.assignedStaff.phone}`}
                  className="inline-block text-[10px] text-slate-500 dark:text-slate-400 hover:text-brand-600 underline"
                >
                  {b.assignedStaff.phone}
                </a>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'date',
      label: 'Schedule',
      sortable: true,
      accessor: (b) => `${b.date} ${b.startTime}`,
      render: (b) => (
        <div>
          <p className="font-semibold text-slate-800 dark:text-slate-200">{b.date}</p>
          <p className="text-[11px] text-slate-400">{b.startTime}</p>
        </div>
      ),
    },
    {
      key: 'totalPrice',
      label: 'Amount',
      sortable: true,
      sortValue: (b) => Number(b.totalPrice) || 0,
      render: (b) => <PriceTag amount={b.totalPrice} className="text-slate-900 dark:text-white" />,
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
      render: (b) => {
        const canTrack = ['confirmed', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'].includes(b.status);
        const canModify = ['pending', 'confirmed', 'rescheduled', 'assigned'].includes(b.status);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {canTrack && (
              <Link to={`/track/${b._id}`}>
                <Button size="xs" variant="outline">
                  <MapPin className="w-3 h-3" /> Track
                </Button>
              </Link>
            )}
            {b.paymentStatus !== 'paid' && b.status !== 'cancelled' && b.status !== 'rejected' && (
              <Button
                size="xs"
                onClick={() => payMutation.mutate(b._id)}
                loading={payMutation.isPending}
              >
                <CreditCard className="w-3 h-3" /> Pay
              </Button>
            )}
            {canModify && (
              <>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setRescheduleTarget(b);
                    setNewDate(b.date);
                    setNewTime(b.startTime);
                  }}
                >
                  <RefreshCw className="w-3 h-3" />
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setCancelTarget(b)}>
                  <XCircle className="w-3 h-3 text-rose-500" />
                </Button>
              </>
            )}
            {b.status === 'completed' && (
              <Button
                size="xs"
                variant="success"
                onClick={() => {
                  setReviewTarget(b);
                  setServiceRating(5);
                  setStaffRating(5);
                  setReviewComment('');
                }}
              >
                <Star className="w-3 h-3" /> Rate
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <DashboardShell
      title="Customer Workspace"
      subtitle="Manage bookings, track live technician arrival, and rate completed services."
      roleLabel="Customer"
      navItems={navItems}
      activeNav={activeNav}
      onNavChange={setActiveNav}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search booking or service..."
      onRefresh={() => refetch()}
      refreshing={isFetching}
      headerActions={
        <Link to="/services">
          <Button size="sm">Book New Service</Button>
        </Link>
      }
    >
      {/* KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Bookings', value: stats?.totalBookings ?? bookings.length, icon: Calendar },
          {
            label: 'Active Jobs',
            value: bookings.filter((b) => ['confirmed', 'assigned', 'on_the_way', 'arrived', 'in_progress'].includes(b.status)).length,
            icon: Clock,
          },
          {
            label: 'Completed',
            value: stats?.completedBookings ?? bookings.filter((b) => b.status === 'completed').length,
            icon: CheckCircle,
          },
          {
            label: 'Total Spent',
            value: formatPrice(stats?.totalSpent || 0),
            icon: IndianRupee,
          },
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

      {activeNav === 'bookings' && (
        <Card>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Your Bookings ({filteredBookings.length})
              </h2>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter bookings by status"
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

            {isLoading ? (
              <div className="h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ) : filteredBookings.length === 0 ? (
              <EmptyState
                title="No bookings yet"
                description="Explore verified home, salon, automotive, and pet services to place your first booking."
                actionText="Explore Services"
                onAction={() => (window.location.href = '/services')}
              />
            ) : (
              <DataTable
                columns={columns}
                data={filteredBookings}
                searchable={false}
                pageSize={8}
              />
            )}
          </CardContent>
        </Card>
      )}

      {activeNav === 'analytics' && (
        <Card>
          <CardContent className="space-y-4">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
              Spending Breakdown by Category (₹ INR)
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={spendingChartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => formatPrice(v)} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => formatPrice(value)} />
                  <Bar dataKey="amount" fill="#4338ca" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* CANCEL MODAL */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Booking"
        subtitle={`Booking #${cancelTarget?.bookingNumber || ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelTarget(null)}>
              Keep Booking
            </Button>
            <Button
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate({ id: cancelTarget._id, reason: cancelReason })}
            >
              Confirm Cancellation
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <label htmlFor="cancel-reason" className="block text-xs font-bold">
            Reason for cancellation (optional)
          </label>
          <textarea
            id="cancel-reason"
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Let the provider know why you are cancelling..."
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>
      </Modal>

      {/* RESCHEDULE MODAL */}
      <Modal
        isOpen={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Booking"
        subtitle={`Booking #${rescheduleTarget?.bookingNumber || ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRescheduleTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={rescheduleMutation.isPending}
              onClick={() =>
                rescheduleMutation.mutate({
                  id: rescheduleTarget._id,
                  newDate,
                  newStartTime: newTime,
                })
              }
            >
              Save New Slot
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="resched-date" className="block text-xs font-bold mb-1">
              New Date
            </label>
            <input
              id="resched-date"
              type="date"
              min={new Date().toISOString().split('T')[0]}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
          <div>
            <label htmlFor="resched-time" className="block text-xs font-bold mb-1">
              New Start Time
            </label>
            <input
              id="resched-time"
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
        </div>
      </Modal>

      {/* RATING MODAL (SERVICE + STAFF) */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title="Rate Your Experience"
        subtitle={reviewTarget?.service?.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewTarget(null)}>
              Later
            </Button>
            <Button
              loading={reviewMutation.isPending}
              onClick={() =>
                reviewMutation.mutate({
                  bookingId: reviewTarget._id,
                  rating: serviceRating,
                  staffRating: reviewTarget?.assignedStaff ? staffRating : undefined,
                  comment: reviewComment.trim() || 'Great professional service!',
                })
              }
            >
              Submit Rating
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-bold">Service Quality</span>
            <Rating interactive value={serviceRating} onChange={setServiceRating} size="lg" />
          </div>

          {reviewTarget?.assignedStaff && (
            <div className="space-y-1.5">
              <span className="block text-xs font-bold">
                Technician Rating ({reviewTarget.assignedStaff.name})
              </span>
              <Rating interactive value={staffRating} onChange={setStaffRating} size="lg" />
            </div>
          )}

          <div>
            <label htmlFor="review-comment" className="block text-xs font-bold mb-1">
              Written Review
            </label>
            <textarea
              id="review-comment"
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share how the service and technician performed..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
        </div>
      </Modal>
    </DashboardShell>
  );
};
