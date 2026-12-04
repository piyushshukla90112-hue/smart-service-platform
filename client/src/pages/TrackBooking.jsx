import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  MapPin,
  Phone,
  Shield,
  Clock,
  CheckCircle2,
  Navigation,
  ArrowLeft,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import API, { extractApiError } from '../services/api';
import { useSocket } from '../context/SocketContext';
import {
  Card,
  CardContent,
  StatusBadge,
  PriceTag,
  Avatar,
  Button,
} from '../components/ui';
import { LiveTrackingMap, calculateHaversineKm } from '../components/maps/ServiceMaps';

const TIMELINE_STEPS = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'assigned', label: 'Staff Assigned' },
  { key: 'on_the_way', label: 'On the Way' },
  { key: 'arrived', label: 'Arrived' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
];

export const TrackBooking = () => {
  const { id } = useParams();
  const { socket } = useSocket();
  const [socketCoords, setSocketCoords] = useState(null);
  const [sharingStopped, setSharingStopped] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['booking-tracking', id],
    queryFn: async () => {
      const res = await API.get(`/bookings/${id}/tracking`, { silentError: true });
      return res.data.data;
    },
    refetchInterval: 30000,
  });

  const liveCoords =
    sharingStopped
      ? null
      : socketCoords ||
        (data?.isLiveSharingActive && data?.liveLocation?.lat && data?.liveLocation?.lng
          ? { lat: data.liveLocation.lat, lng: data.liveLocation.lng, updatedAt: data.liveLocation.updatedAt }
          : null);

  useEffect(() => {
    if (!socket || !id) return undefined;

    socket.emit('join_booking_room', id);

    const onLocation = (payload) => {
      if (payload?.bookingId === id) {
        setSocketCoords({ lat: payload.lat, lng: payload.lng, updatedAt: payload.updatedAt });
        setSharingStopped(false);
      }
    };

    const onStopped = (payload) => {
      if (payload?.bookingId === id) {
        setSocketCoords(null);
        setSharingStopped(true);
        refetch();
      }
    };

    const onStatus = (updated) => {
      if (updated?._id === id) {
        refetch();
      }
    };

    socket.on('booking:location', onLocation);
    socket.on('booking:location_stopped', onStopped);
    socket.on('booking:status', onStatus);
    socket.on('staff:assigned', onStatus);

    return () => {
      socket.emit('leave_booking_room', id);
      socket.off('booking:location', onLocation);
      socket.off('booking:location_stopped', onStopped);
      socket.off('booking:status', onStatus);
      socket.off('staff:assigned', onStatus);
    };
  }, [socket, id, refetch]);

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-4">
        <div className="h-10 w-64 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (error || !data?.booking) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h1 className="font-display text-xl font-bold">Unable to load tracking</h1>
        <p className="text-sm text-slate-500">{extractApiError(error).message}</p>
        <Link to="/">
          <Button variant="outline">Back to Home</Button>
        </Link>
      </div>
    );
  }

  const { booking, serviceAddress, statusHistory } = data;
  const staff = booking.assignedStaff;
  const activeStatuses = ['on_the_way', 'arrived', 'in_progress'];
  const isTrackingActive = activeStatuses.includes(booking.status);

  const distKm =
    liveCoords && serviceAddress?.lat && serviceAddress?.lng
      ? calculateHaversineKm(liveCoords.lat, liveCoords.lng, serviceAddress.lat, serviceAddress.lng)
      : null;
  const etaMins = distKm !== null ? Math.max(2, Math.round((distKm / 25) * 60)) : null;

  const historyMap = new Map(
    (statusHistory || []).map((item) => [item.status, item.timestamp])
  );
  const currentIdx = TIMELINE_STEPS.findIndex((s) => s.key === booking.status);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to={-1}
            onClick={(e) => {
              e.preventDefault();
              window.history.back();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </Link>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-3">
            <span>Track Booking #{booking.bookingNumber}</span>
            <StatusBadge status={booking.status} />
          </h1>
          <p className="text-xs text-slate-500">
            {booking.service?.title} • {booking.date} at {booking.startTime} •{' '}
            <PriceTag amount={booking.totalPrice} />
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Location is shared only during your active job.</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* MAP & LIVE TELEMETRY */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardContent className="p-4 sm:p-5 space-y-4">
              {isTrackingActive && liveCoords ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                  <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-200">
                    <Navigation className="w-4 h-4 animate-pulse" />
                    <span>Live GPS Tracking Active</span>
                  </div>
                  <div className="flex items-center gap-4 text-emerald-900 dark:text-emerald-100 font-semibold">
                    {distKm !== null && <span>Distance: {distKm.toFixed(1)} km</span>}
                    {etaMins !== null && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> ETA ~{etaMins} mins
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-xs text-slate-600 dark:text-slate-300">
                  <MapPin className="w-4 h-4 text-brand-500 shrink-0" />
                  <span>
                    {booking.status === 'completed' || booking.status === 'cancelled' || sharingStopped
                      ? 'Job finished — live location sharing has stopped automatically.'
                      : 'Status-only tracking active. Live GPS map updates appear when the technician taps "On the way" with location enabled.'}
                  </span>
                </div>
              )}

              <LiveTrackingMap
                customerCoords={serviceAddress}
                staffCoords={liveCoords}
                staffName={staff?.name}
                addressLabel={serviceAddress?.addressLine || booking.service?.city}
              />

              <div className="flex items-start gap-2.5 text-xs text-slate-500 pt-1">
                <MapPin className="w-4 h-4 text-brand-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Service Address: </span>
                  {serviceAddress?.addressLine || 'Doorstep Service'}, {serviceAddress?.city || booking.service?.city}{' '}
                  {serviceAddress?.pincode}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* STAFF DETAILS & TIMELINE */}
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4">
              <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-brand-500" /> Assigned Specialist
              </h2>

              {staff ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <Avatar user={staff} size="lg" />
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white">{staff.name}</p>
                      <p className="text-xs text-slate-500">{staff.staffSpecialty || 'Verified Technician'}</p>
                    </div>
                  </div>
                  {staff.phone && (
                    <a
                      href={`tel:${staff.phone}`}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-colors"
                    >
                      <Phone className="w-4 h-4" /> Call {staff.name.split(' ')[0]} ({staff.phone})
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Provider has not assigned a technician yet. You will be notified as soon as staff is dispatched.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4">
              <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                Live Status Timeline
              </h2>
              <ol className="space-y-3.5">
                {TIMELINE_STEPS.map((st, idx) => {
                  const ts = historyMap.get(st.key);
                  const reached = Boolean(ts) || (currentIdx >= idx && currentIdx !== -1);
                  return (
                    <li key={st.key} className="flex items-start gap-3">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                          reached
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-bold ${
                            reached ? 'text-slate-900 dark:text-white' : 'text-slate-400'
                          }`}
                        >
                          {st.label}
                        </p>
                        {ts && (
                          <p className="text-[11px] text-slate-400">
                            {new Date(ts).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
