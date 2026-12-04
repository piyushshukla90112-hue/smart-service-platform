import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Briefcase,
  CheckCircle2,
  MapPin,
  Navigation,
  Play,
  Shield,
  Truck,
  Upload,
  AlertTriangle,
  Clock,
  Phone,
  XCircle,
} from 'lucide-react';
import API, { extractApiError } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { invalidateBookingQueries } from '../lib/queryClient';
import { DashboardShell } from '../components/layout/DashboardShell';
import {
  Card,
  CardContent,
  Button,
  Modal,
  StatusBadge,
  PriceTag,
  Avatar,
  EmptyState,
} from '../components/ui';

const ACTIVE_GPS_STATUSES = ['on_the_way', 'arrived', 'in_progress'];

export const StaffDashboard = () => {
  const { socket } = useSocket();
  const { showSuccess, showError } = useToast();
  const [activeNav, setActiveNav] = useState('jobs');
  const [searchQuery, setSearchQuery] = useState('');

  const [geoStatus, setGeoStatus] = useState('idle'); // 'idle' | 'sharing' | 'denied' | 'unavailable'
  const [lastCoords, setLastCoords] = useState(null);
  const watchIdRef = useRef(null);
  const intervalRef = useRef(null);

  const [completeTarget, setCompleteTarget] = useState(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [declineTarget, setDeclineTarget] = useState(null);
  const [declineReason, setDeclineReason] = useState('');

  const {
    data: jobs = [],
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['staff', 'jobs'],
    queryFn: async () => {
      const res = await API.get('/staff/jobs');
      return res.data.data || [];
    },
  });

  const activeTrackingJob = useMemo(
    () => jobs.find((j) => ACTIVE_GPS_STATUSES.includes(j.status)),
    [jobs]
  );

  // Manage live geolocation sharing automatically while job is active (every 12 seconds)
  useEffect(() => {
    const cleanupTracking = (bookingIdToStop) => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      if (bookingIdToStop && socket) {
        socket.emit('stop_location_sharing', { bookingId: bookingIdToStop });
      }
    };

    if (!activeTrackingJob) {
      cleanupTracking(null);
      return undefined;
    }

    if (!navigator.geolocation) {
      const t = setTimeout(() => setGeoStatus('unavailable'), 0);
      return () => clearTimeout(t);
    }

    const sendCoords = (lat, lng) => {
      setLastCoords({ lat, lng });
      setGeoStatus('sharing');
      if (socket) {
        socket.emit('staff_location_update', {
          bookingId: activeTrackingJob._id,
          lat,
          lng,
        });
      }
    };

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => sendCoords(pos.coords.latitude, pos.coords.longitude),
      (err) => {
        if (err.code === 1) setGeoStatus('denied');
        else setGeoStatus('unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    intervalRef.current = setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendCoords(pos.coords.latitude, pos.coords.longitude),
        () => {},
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }, 12000);

    return () => {
      cleanupTracking(activeTrackingJob._id);
      setGeoStatus('idle');
      setLastCoords(null);
    };
  }, [activeTrackingJob?._id, activeTrackingJob?.status, socket]);

  const statusMutation = useMutation({
    mutationFn: async ({ bookingId, status, notes, reason, file }) => {
      const fd = new FormData();
      fd.append('status', status);
      if (notes) fd.append('notes', notes);
      if (reason) fd.append('reason', reason);
      if (file) fd.append('proofImage', file);
      const res = await API.patch(`/staff/jobs/${bookingId}/status`, fd);
      return res.data;
    },
    onSuccess: (_, vars) => {
      showSuccess(
        vars.status === 'declined'
          ? 'Job declined and returned to provider for reassignment'
          : `Job updated to "${vars.status.replace(/_/g, ' ')}"`
      );
      setCompleteTarget(null);
      setCompletionNotes('');
      setProofFile(null);
      setDeclineTarget(null);
      setDeclineReason('');
      invalidateBookingQueries();
    },
    onError: (err) => showError(extractApiError(err).message),
  });

  const filteredJobs = useMemo(() => {
    if (!searchQuery.trim()) return jobs;
    const term = searchQuery.toLowerCase();
    return jobs.filter(
      (j) =>
        j.bookingNumber?.toLowerCase().includes(term) ||
        j.service?.title?.toLowerCase().includes(term) ||
        j.customer?.name?.toLowerCase().includes(term)
    );
  }, [jobs, searchQuery]);

  const navItems = [
    { id: 'jobs', label: 'Assigned Jobs', icon: Briefcase, badge: jobs.length },
  ];

  return (
    <DashboardShell
      title="Technician Job Console"
      subtitle="Accept assignments, update arrival milestones, and share live location during active jobs."
      roleLabel="Staff"
      navItems={navItems}
      activeNav={activeNav}
      onNavChange={setActiveNav}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search job # or customer..."
      onRefresh={() => refetch()}
      refreshing={isFetching}
    >
      {/* PRIVACY & GPS STATUS BANNER */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Location is shared only during your active job and stops automatically upon completion or cancellation.
            </span>
          </div>

          {activeTrackingJob && (
            <div className="flex items-center gap-2 text-xs font-bold shrink-0">
              {geoStatus === 'sharing' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Navigation className="w-3.5 h-3.5 animate-pulse" />
                  Live GPS Active ({lastCoords?.lat.toFixed(3)}, {lastCoords?.lng.toFixed(3)})
                </span>
              )}
              {(geoStatus === 'denied' || geoStatus === 'unavailable') && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Location unavailable — status-only mode active
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* KPI SUMMARY */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-semibold uppercase">Total Assigned</p>
              <p className="font-display text-lg font-extrabold">{jobs.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-semibold uppercase">Active Now</p>
              <p className="font-display text-lg font-extrabold">
                {jobs.filter((j) => !['completed', 'cancelled', 'rejected'].includes(j.status)).length}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-semibold uppercase">Completed</p>
              <p className="font-display text-lg font-extrabold">
                {jobs.filter((j) => j.status === 'completed').length}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* JOBS LIST */}
      {isLoading ? (
        <div className="h-48 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      ) : filteredJobs.length === 0 ? (
        <EmptyState
          title="No assigned jobs yet"
          description="When your provider assigns a booking to you, it will appear here with step-by-step controls."
        />
      ) : (
        <div className="space-y-4">
          {filteredJobs.map((job) => (
            <Card key={job._id}>
              <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-500">#{job.bookingNumber}</span>
                    <StatusBadge status={job.status} />
                    <PriceTag amount={job.totalPrice} className="text-xs text-brand-600" />
                  </div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {job.service?.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                      <Avatar user={job.customer} size="xs" /> {job.customer?.name}
                    </span>
                    {job.customer?.phone && (
                      <a
                        href={`tel:${job.customer.phone}`}
                        className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" /> {job.customer.phone}
                      </a>
                    )}
                    <span>
                      {job.date} at <strong>{job.startTime}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-brand-500" />
                      {[job.serviceAddress?.addressLine, job.serviceAddress?.city, job.serviceAddress?.pincode]
                        .filter(Boolean)
                        .join(', ') || job.service?.city}
                    </span>
                  </div>
                  {job.customerNotes && (
                    <p className="text-xs text-slate-400 italic">&ldquo;{job.customerNotes}&rdquo;</p>
                  )}
                </div>

                {/* STRICT STEP-ORDER WORKFLOW BUTTONS */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {job.status === 'assigned' && (
                    <>
                      <Button
                        size="sm"
                        loading={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ bookingId: job._id, status: 'confirmed' })}
                      >
                        <CheckCircle2 className="w-4 h-4" /> Accept Job
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          setDeclineTarget(job);
                          setDeclineReason('');
                        }}
                      >
                        <XCircle className="w-4 h-4" /> Decline
                      </Button>
                    </>
                  )}
                  {job.status === 'confirmed' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ bookingId: job._id, status: 'on_the_way' })}
                    >
                      <Truck className="w-4 h-4" /> On the Way
                    </Button>
                  )}
                  {(job.status === 'on_the_way' || job.status === 'arrived') && (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ bookingId: job._id, status: 'in_progress' })}
                    >
                      <Play className="w-4 h-4" /> Start Job
                    </Button>
                  )}
                  {job.status === 'in_progress' && (
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setCompleteTarget(job);
                        setCompletionNotes('');
                        setProofFile(null);
                      }}
                    >
                      <CheckCircle2 className="w-4 h-4" /> Mark Completed
                    </Button>
                  )}
                  <Link to={`/track/${job._id}`}>
                    <Button size="sm" variant="ghost">
                      View Map
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* DECLINE JOB WITH REASON MODAL */}
      <Modal
        isOpen={Boolean(declineTarget)}
        onClose={() => setDeclineTarget(null)}
        title="Decline Assigned Job"
        subtitle={`Booking #${declineTarget?.bookingNumber || ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeclineTarget(null)}>
              Cancel
            </Button>
            <Button
              id="confirm-decline-job-btn"
              variant="danger"
              loading={statusMutation.isPending}
              disabled={declineReason.trim().length < 3}
              onClick={() =>
                statusMutation.mutate({
                  bookingId: declineTarget._id,
                  status: 'declined',
                  reason: declineReason.trim(),
                })
              }
            >
              Confirm Decline
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            Provide a reason so your provider can assign another technician to this booking.
          </p>
          <textarea
            id="decline-reason-input"
            rows={3}
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            placeholder="e.g. Unavailable in that zone at this hour"
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>
      </Modal>

      {/* COMPLETION MODAL WITH OPTIONAL NOTES & PROOF PHOTO */}
      <Modal
        isOpen={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title="Complete Service Job"
        subtitle={`Booking #${completeTarget?.bookingNumber || ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCompleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="success"
              loading={statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate({
                  bookingId: completeTarget._id,
                  status: 'completed',
                  notes: completionNotes,
                  file: proofFile,
                })
              }
            >
              Confirm Completion
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="completion-notes" className="block text-xs font-bold mb-1">
              Completion Notes (optional)
            </label>
            <textarea
              id="completion-notes"
              rows={3}
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              placeholder="Summarize work performed or parts replaced..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">Proof of Completion Photo (optional)</label>
            <label className="flex items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <Upload className="w-4 h-4 text-brand-500" />
              <span>{proofFile ? proofFile.name : 'Choose proof photo (JPG, PNG, WEBP)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
        </div>
      </Modal>
    </DashboardShell>
  );
};
