import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  FileText,
  CreditCard,
  Wallet,
  Smartphone,
  Banknote,
  CheckCircle,
  AlertCircle,
  Sparkles,
  LogIn,
  Navigation,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import API, { extractApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Stepper } from '../ui/Stepper';
import { PriceTag } from '../ui/PriceTag';
import { AddressPinMap, CITY_COORDS } from '../maps/ServiceMaps';
import { invalidateBookingQueries } from '../../lib/queryClient';

const WIZARD_STEPS = ['Date & Time', 'Address', 'Notes', 'Review & Pay', 'Confirmed'];

export const BookingModal = ({ service, isOpen, onClose, onSuccess }) => {
  if (!isOpen || !service) return null;
  return (
    <BookingModalBody
      key={`${service._id}-${isOpen}`}
      service={service}
      isOpen={isOpen}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
};

const isSlotOpen = (slot) =>
  slot?.available !== undefined ? Boolean(slot.available) : !slot?.isBooked;

const BookingModalBody = ({ service, isOpen, onClose, onSuccess }) => {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const defaultCity = service?.city || 'Mumbai';
  const defaultCoords = CITY_COORDS[defaultCity] || CITY_COORDS.Mumbai;

  const [addressLine, setAddressLine] = useState('');
  const [addressCity] = useState(defaultCity);
  const [pincode, setPincode] = useState('');
  const [pinCoords, setPinCoords] = useState({ lat: defaultCoords[0], lng: defaultCoords[1] });
  const [locating, setLocating] = useState(false);

  const [customerNotes, setCustomerNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdBooking, setCreatedBooking] = useState(null);

  useEffect(() => {
    let active = true;
    if (!service?._id || !selectedDate) return undefined;
    API.get(`/availability/service/${service._id}/available-slots?date=${selectedDate}`, {
      silentError: true,
    })
      .then((res) => {
        if (active && res.data.success) {
          const fetched = res.data.data.slots || [];
          setAvailableSlots(fetched);
          setSelectedSlot((prev) =>
            prev && fetched.some((s) => s.startTime === prev.startTime && isSlotOpen(s)) ? prev : null
          );
        }
      })
      .catch(() => {
        if (active) setAvailableSlots([]);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [service?._id, selectedDate]);

  const fetchNextAvailableSlot = async () => {
    setLoadingSlots(true);
    setErrorMsg('');
    try {
      const res = await API.get(
        `/availability/service/${service._id}/next-available-slot?startDate=${selectedDate}`
      );
      if (res.data.success && res.data.data?.nextSlot) {
        const { date, slot } = res.data.data.nextSlot;
        setSelectedDate(date);
        setSelectedSlot(slot);
      } else {
        setErrorMsg('No available slots found in the next 14 days.');
      }
    } catch (err) {
      setErrorMsg(extractApiError(err).message);
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPinCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setErrorMsg('Could not access GPS location. You can click directly on the map to pin your address.');
        setLocating(false);
      },
      { timeout: 8000 }
    );
  };

  const handleDemoCustomerLogin = async () => {
    setIsLoggingIn(true);
    setErrorMsg('');
    try {
      await login('customer@smartservice.com', 'password123');
    } catch (err) {
      setErrorMsg(extractApiError(err).message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleConfirmAndPay = async () => {
    if (!user) {
      setErrorMsg('Please sign in as a customer to complete your booking.');
      return;
    }
    if (!selectedSlot) {
      setErrorMsg('Please choose a time slot.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const bookingRes = await API.post('/bookings', {
        serviceId: service._id,
        date: selectedDate,
        startTime: selectedSlot.startTime,
        customerNotes,
        serviceAddress: {
          addressLine: addressLine.trim() || `${addressCity} Service Location`,
          city: addressCity.trim() || service.city || 'Mumbai',
          pincode: pincode.trim(),
          lat: pinCoords.lat,
          lng: pinCoords.lng,
        },
      });

      const bookingData = bookingRes.data?.data;
      if (!bookingData) throw new Error('Failed to create booking');

      if (paymentMethod !== 'cash') {
        const payRes = await API.post('/payments/checkout', {
          bookingId: bookingData._id,
          method: paymentMethod,
        });
        setCreatedBooking(payRes.data?.data?.booking || bookingData);
      } else {
        setCreatedBooking(bookingData);
      }

      invalidateBookingQueries();
      setStep(5);
      onSuccess?.(bookingData);
    } catch (err) {
      setErrorMsg(extractApiError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!service) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={service.title}
      subtitle={`${service.provider?.name || 'Verified Provider'} • ${service.duration} mins • ${service.city}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-6">
        <Stepper steps={WIZARD_STEPS} currentStep={step} />

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: DATE & TIME */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label htmlFor="booking-date" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Select Service Date
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="booking-date"
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  />
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={fetchNextAvailableSlot} loading={loadingSlots}>
                <Sparkles className="w-3.5 h-3.5 text-brand-500" /> Find Next Available Slot
              </Button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-brand-500" /> Available Time Slots
                </span>
                <span className="text-[11px] text-slate-400">
                  {availableSlots.filter(isSlotOpen).length} open
                </span>
              </div>

              {loadingSlots ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <div key={n} className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  ))}
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500">
                  No slots configured for this date. Try another day or click &ldquo;Find Next Available Slot&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
                  {availableSlots.map((slot) => {
                    const open = isSlotOpen(slot);
                    const isPicked = selectedSlot?.startTime === slot.startTime;
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        disabled={!open}
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                          !open
                            ? 'bg-slate-100 dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800 line-through cursor-not-allowed'
                            : isPicked
                            ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-brand-500'
                        }`}
                      >
                        {slot.startTime}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button
                onClick={() => {
                  if (!selectedSlot) {
                    setErrorMsg('Please select an available time slot to continue.');
                    return;
                  }
                  setErrorMsg('');
                  setStep(2);
                }}
              >
                Continue to Address <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: ADDRESS WITH MAP PIN */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="booking-address" className="block text-xs font-bold mb-1">
                  Street Address / Flat / Landmark
                </label>
                <input
                  id="booking-address"
                  type="text"
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="e.g. Flat 402, Sea Breeze Residency, Bandra West"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label htmlFor="booking-pincode" className="block text-xs font-bold mb-1">
                  PIN Code
                </label>
                <input
                  id="booking-pincode"
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="400050"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <MapPin className="w-4 h-4 text-brand-500" />
                <span>Click on the map to adjust your exact doorstep pin</span>
              </div>
              <Button variant="outline" size="xs" onClick={handleUseCurrentLocation} loading={locating}>
                <Navigation className="w-3.5 h-3.5" /> Use Current Location
              </Button>
            </div>

            <AddressPinMap
              lat={pinCoords.lat}
              lng={pinCoords.lng}
              onChange={(lat, lng) => setPinCoords({ lat, lng })}
            />

            <p className="text-[11px] text-slate-400">
              Pinned coordinates: {pinCoords.lat.toFixed(5)}, {pinCoords.lng.toFixed(5)}
            </p>

            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ChevronLeft className="w-4 h-4" /> Back
              </Button>
              <Button
                onClick={() => {
                  if (!addressLine.trim()) {
                    setErrorMsg('Please enter your street address or landmark.');
                    return;
                  }
                  setErrorMsg('');
                  setStep(3);
                }}
              >
                Continue to Notes <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: NOTES */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="booking-notes" className="block text-xs font-bold mb-1.5 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-brand-500" /> Special Instructions for the Specialist
              </label>
              <textarea
                id="booking-notes"
                rows={4}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                placeholder="Share gate entry codes, parking instructions, preferred products, or specific issue details..."
                className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(2)}>
                <ChevronLeft className="w-4 h-4" /> Back
              </Button>
              <Button onClick={() => setStep(4)}>
                Review & Pay <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 4: REVIEW & PAY */}
        {step === 4 && (
          <div className="space-y-5">
            {!user && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-amber-900 dark:text-amber-200">
                  <strong>Sign in required</strong> to confirm this booking.
                </div>
                <div className="flex items-center gap-2">
                  <Button size="xs" onClick={handleDemoCustomerLogin} loading={isLoggingIn}>
                    <LogIn className="w-3.5 h-3.5" /> Demo Customer Login
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => navigate('/login')}>
                    Sign In
                  </Button>
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Service</span>
                <span className="font-bold text-slate-900 dark:text-white">{service.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date & Time</span>
                <span className="font-semibold">
                  {selectedDate} at {selectedSlot?.startTime}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Address</span>
                <span className="font-semibold text-right max-w-xs truncate">
                  {addressLine}, {addressCity} {pincode}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm">
                <span className="font-bold">Total Payable</span>
                <PriceTag amount={service.price} className="text-brand-600 dark:text-brand-400" />
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold mb-2">Choose Payment Method</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'wallet', label: 'Wallet', icon: Wallet },
                  { id: 'cash', label: 'Pay After Service', icon: Banknote },
                ].map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`p-3 rounded-2xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        active
                          ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300'
                          : 'border-slate-200 dark:border-slate-700 hover:border-brand-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{pm.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(3)}>
                <ChevronLeft className="w-4 h-4" /> Back
              </Button>
              <Button onClick={handleConfirmAndPay} loading={isSubmitting} disabled={!user}>
                Confirm Booking (<PriceTag amount={service.price} />)
              </Button>
            </div>
          </div>
        )}

        {/* STEP 5: CONFIRMATION */}
        {step === 5 && createdBooking && (
          <div className="text-center space-y-5 py-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <CheckCircle className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                Booking Confirmed
              </span>
              <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                Ref #{createdBooking.bookingNumber}
              </h3>
              <p className="text-xs text-slate-500">
                Scheduled for <strong>{createdBooking.date}</strong> at{' '}
                <strong>{createdBooking.startTime}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  onClose?.();
                  navigate(`/track/${createdBooking._id}`);
                }}
              >
                <MapPin className="w-4 h-4" /> Track Service
              </Button>
              <Button
                onClick={() => {
                  onClose?.();
                  navigate('/dashboard/customer');
                }}
              >
                View My Bookings
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
