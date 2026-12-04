import { Booking } from '../models/Booking.js';
import { Service } from '../models/Service.js';
import { Category } from '../models/Category.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { emitToUser, emitToAdmin, emitToBooking, broadcastEvent } from '../services/socketService.js';
import { sendEmail } from '../services/emailService.js';

const ACTIVE_STAFF_BOOKING_STATUSES = [
  'pending',
  'confirmed',
  'assigned',
  'on_the_way',
  'arrived',
  'in_progress',
];

// Helper: parse HH:mm to mins
const timeToMins = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

// Helper: format mins to HH:mm
const minsToTime = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

export const createBooking = asyncHandler(async (req, res) => {
  const { serviceId, date, startTime, customerNotes, serviceAddress } = req.body;

  if (!serviceId || !date || !startTime) {
    throw new ApiError(400, 'Please provide serviceId, date, and startTime');
  }

  const service = await Service.findById(serviceId);
  if (!service || !service.isActive) {
    throw new ApiError(404, 'Service not found or inactive');
  }

  const providerId = service.provider?._id || service.provider;

  const durationMins = service.duration || 60;
  const startMins = timeToMins(startTime);
  const endMins = startMins + durationMins;
  const endTime = minsToTime(endMins);

  // Concurrency Guard: Atomic check for slot overlap with active bookings
  const existingOverlaps = await Booking.find({
    provider: providerId,
    date,
    status: { $nin: ['cancelled', 'rejected'] },
  });

  const isDoubleBooked = existingOverlaps.some((b) => {
    const bStart = timeToMins(b.startTime);
    const bEnd = timeToMins(b.endTime);
    return startMins < bEnd && endMins > bStart;
  });

  if (isDoubleBooked) {
    throw new ApiError(409, 'This time slot is no longer available. Please select another slot.');
  }

  const bookingNumber = `BK-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

  let catDoc = null;
  if (service.category) {
    catDoc = await Category.findById(service.category);
  }

  const booking = await Booking.create({
    bookingNumber,
    customer: req.user._id,
    provider: providerId,
    service: service._id,
    categoryId: service.category || null,
    categoryName: catDoc ? catDoc.name : '',
    date,
    startTime,
    endTime,
    totalPrice: service.price,
    currencySymbol: service.currencySymbol || '₹',
    customerNotes: customerNotes || '',
    serviceAddress: serviceAddress || {
      addressLine: '',
      city: service.city || 'Mumbai',
      pincode: '',
      lat: 19.076,
      lng: 72.8777,
    },
    status: 'pending',
    statusHistory: [{ status: 'pending', timestamp: new Date(), note: 'Booking placed', updatedBy: req.user._id }],
    paymentStatus: 'unpaid',
  });

  const populatedBooking = await Booking.findById(booking._id)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty');

  // Notify Provider & Admins via DB Notification + Socket (Non-blocking)
  try {
    const providerNotif = await Notification.create({
      recipient: providerId,
      sender: req.user._id,
      type: 'booking_created',
      title: 'New Booking Request! 📅',
      message: `${req.user.name} booked ${service.title} for ${date} at ${startTime}.`,
      link: `/dashboard/provider?booking=${booking._id}`,
    });
    emitToUser(providerId.toString(), 'new_notification', providerNotif);

    const adminUsers = await User.find({ role: 'admin' });
    for (const adminUser of adminUsers) {
      const adminNotif = await Notification.create({
        recipient: adminUser._id,
        sender: req.user._id,
        type: 'booking_created',
        title: 'New Platform Booking! 📅',
        message: `${req.user.name} booked "${service.title}" for ${date} at ${startTime}.`,
        link: `/dashboard/admin?booking=${booking._id}`,
      });
      emitToUser(adminUser._id.toString(), 'new_notification', adminNotif);
      emitToAdmin('new_notification', adminNotif);
    }
  } catch (notifErr) {
    console.error('Failed to create booking notifications:', notifErr.message);
  }

  // Socket emissions for real-time dashboard connection
  emitToUser(providerId.toString(), 'new_booking', populatedBooking);
  emitToUser(providerId.toString(), 'booking:new', populatedBooking);
  emitToUser(req.user._id.toString(), 'new_booking', populatedBooking);
  emitToUser(req.user._id.toString(), 'booking:new', populatedBooking);
  emitToAdmin('new_booking', populatedBooking);
  emitToAdmin('booking:new', populatedBooking);
  broadcastEvent('new_booking', populatedBooking);
  broadcastEvent('booking:new', populatedBooking);

  // Email notification to provider
  const providerUser = await User.findById(providerId);
  if (providerUser) {
    await sendEmail({
      to: providerUser.email,
      subject: `New Booking Request #${bookingNumber}`,
      text: `Hello ${providerUser.name}, you have a new booking request for ${service.title} on ${date} at ${startTime}.`,
      html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h2>New Booking Request</h2>
          <p>Hello <strong>${providerUser.name}</strong>,</p>
          <p>You have received a new booking request:</p>
          <ul>
            <li><strong>Booking Ref:</strong> #${bookingNumber}</li>
            <li><strong>Service:</strong> ${service.title}</li>
            <li><strong>Customer:</strong> ${req.user.name}</li>
            <li><strong>Date & Time:</strong> ${date} at ${startTime} - ${endTime}</li>
            <li><strong>Total Price:</strong> ${service.currencySymbol || '₹'}${service.price}</li>
          </ul>
        </div>
      `,
    });
  }

  return res.status(201).json(new ApiResponse(201, populatedBooking, 'Booking created successfully'));
});

export const getCustomerBookings = asyncHandler(async (req, res) => {
  const { status, category } = req.query;
  const query = { customer: req.user._id };

  if (status) query.status = status;
  if (category) {
    if (category.match(/^[0-9a-fA-F]{24}$/)) {
      query.categoryId = category;
    } else {
      const catDoc = await Category.findOne({ slug: category });
      if (catDoc) query.categoryId = catDoc._id;
    }
  }

  const bookings = await Booking.find(query)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty')
    .sort({ createdAt: -1 });

  return res.status(200).json(new ApiResponse(200, bookings, 'Customer bookings retrieved'));
});

export const getProviderBookings = asyncHandler(async (req, res) => {
  const { status, category } = req.query;
  const query = { provider: req.user._id };

  if (status) query.status = status;
  if (category) {
    if (category.match(/^[0-9a-fA-F]{24}$/)) {
      query.categoryId = category;
    } else {
      const catDoc = await Category.findOne({ slug: category });
      if (catDoc) query.categoryId = catDoc._id;
    }
  }

  const bookings = await Booking.find(query)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('customer', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty')
    .sort({ createdAt: -1 });

  return res.status(200).json(new ApiResponse(200, bookings, 'Provider bookings retrieved'));
});

export const getAllBookings = asyncHandler(async (req, res) => {
  const { status, date, provider, category, page = 1, limit = 50 } = req.query;
  const query = {};
  if (status) query.status = status;
  if (date) query.date = date;
  if (provider) query.provider = provider;

  if (category) {
    if (category.match(/^[0-9a-fA-F]{24}$/)) {
      query.categoryId = category;
    } else {
      const catDoc = await Category.findOne({ slug: category });
      if (catDoc) query.categoryId = catDoc._id;
    }
  }

  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;

  const bookings = await Booking.find(query)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limitNum);

  const total = await Booking.countDocuments(query);

  // Per-category summary breakdown for Admin Dashboard
  const allCatDocs = await Category.find({ isActive: true });
  const categorySummary = await Promise.all(
    allCatDocs.map(async (cat) => {
      const catBookings = await Booking.find({ categoryId: cat._id });
      const count = catBookings.length;
      const totalRevenue = catBookings.reduce((sum, b) => sum + (b.totalPrice || 0), 0);
      return {
        categoryId: cat._id,
        categoryName: cat.name,
        categorySlug: cat.slug,
        categoryIcon: cat.icon,
        count,
        totalRevenue,
      };
    })
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        bookings,
        categorySummary,
        pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum) },
      },
      'All platform bookings retrieved'
    )
  );
});

export const updateBookingStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['confirmed', 'rejected', 'completed'];

  if (!status || !validStatuses.includes(status)) {
    throw new ApiError(400, 'Invalid status provided');
  }

  const booking = await Booking.findById(req.params.id);

  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  // Check authorization
  if (booking.provider.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to update this booking status');
  }

  booking.status = status;
  booking.statusHistory.push({
    status,
    timestamp: new Date(),
    note: `Status updated to ${status}`,
    updatedBy: req.user._id,
  });
  if (status === 'completed') {
    booking.liveLocation = { lat: null, lng: null, updatedAt: new Date(), isSharing: false };
  }
  await booking.save();

  const populatedBooking = await Booking.findById(booking._id)
    .populate('service', 'title category price duration images locationType city currencySymbol')
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty');

  // Notify Customer
  try {
    const notif = await Notification.create({
      recipient: booking.customer._id,
      sender: req.user._id,
      type: `booking_${status}`,
      title: `Booking Update: ${status.toUpperCase()}! 🔔`,
      message: `Your booking #${booking.bookingNumber} for ${populatedBooking.service?.title} has been marked as ${status}.`,
      link: `/dashboard/customer?booking=${booking._id}`,
    });
    emitToUser(booking.customer._id.toString(), 'new_notification', notif);
  } catch (notifErr) {
    console.error('Failed to send status update notification:', notifErr.message);
  }
  emitToUser(booking.customer._id.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.customer._id.toString(), 'booking:status', populatedBooking);
  emitToUser(booking.provider._id.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.provider._id.toString(), 'booking:status', populatedBooking);
  emitToAdmin('booking_updated', populatedBooking);
  emitToAdmin('booking:status', populatedBooking);
  broadcastEvent('booking_updated', populatedBooking);
  broadcastEvent('booking:status', populatedBooking);

  if (populatedBooking.customer?.email) {
    await sendEmail({
      to: populatedBooking.customer.email,
      subject: `Booking #${booking.bookingNumber} Status Updated: ${status}`,
      text: `Hello ${populatedBooking.customer.name}, your booking status for ${populatedBooking.service?.title} is now ${status}.`,
      html: `
        <div>
          <h3>Booking Status Updated</h3>
          <p>Hello ${populatedBooking.customer.name},</p>
          <p>Your booking <strong>#${booking.bookingNumber}</strong> for <strong>${populatedBooking.service?.title}</strong> is now <strong style="color: blue;">${status.toUpperCase()}</strong>.</p>
        </div>
      `,
    });
  }

  return res.status(200).json(new ApiResponse(200, populatedBooking, `Booking status updated to ${status}`));
});

export const cancelBooking = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const booking = await Booking.findById(req.params.id);

  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  const isCustomer = booking.customer.toString() === req.user._id.toString();
  const isProvider = booking.provider.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isCustomer && !isProvider && !isAdmin) {
    throw new ApiError(403, 'Not authorized to cancel this booking');
  }

  // 2-Hour Cancellation Rule Check for Customer
  if (isCustomer && !isAdmin) {
    const bookingTime = new Date(`${booking.date}T${booking.startTime}:00`);
    const now = new Date();
    const diffMins = (bookingTime.getTime() - now.getTime()) / (1000 * 60);

    if (diffMins < 120 && diffMins > 0) {
      throw new ApiError(
        400,
        'Bookings cannot be cancelled within 2 hours of the scheduled start time.'
      );
    }
  }

  booking.status = 'cancelled';
  booking.cancellationReason = reason || 'Cancelled by user';
  booking.statusHistory.push({
    status: 'cancelled',
    timestamp: new Date(),
    note: booking.cancellationReason,
    updatedBy: req.user._id,
  });
  booking.liveLocation = { lat: null, lng: null, updatedAt: new Date(), isSharing: false };
  if (booking.paymentStatus === 'paid') {
    booking.paymentStatus = 'refunded';
  }
  await booking.save();

  const populatedBooking = await Booking.findById(booking._id)
    .populate('service', 'title category price duration images locationType city currencySymbol')
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty');

  try {
    const recipientId = isCustomer ? booking.provider : booking.customer;
    const notif = await Notification.create({
      recipient: recipientId,
      sender: req.user._id,
      type: 'booking_cancelled',
      title: 'Booking Cancelled ❌',
      message: `Booking #${booking.bookingNumber} for ${populatedBooking.service?.title} was cancelled.`,
      link: `/dashboard/${isCustomer ? 'provider' : 'customer'}?booking=${booking._id}`,
    });
    emitToUser(recipientId.toString(), 'new_notification', notif);

    // Notify Admins
    const adminUsers = await User.find({ role: 'admin' });
    for (const adminUser of adminUsers) {
      const adminNotif = await Notification.create({
        recipient: adminUser._id,
        sender: req.user._id,
        type: 'booking_cancelled',
        title: 'Booking Cancelled ❌',
        message: `Booking #${booking.bookingNumber} for ${populatedBooking.service?.title} was cancelled.`,
        link: `/dashboard/admin?tab=bookings`,
      });
      emitToUser(adminUser._id.toString(), 'new_notification', adminNotif);
      emitToAdmin('new_notification', adminNotif);
    }
  } catch (notifErr) {
    console.error('Failed to send cancellation notification:', notifErr.message);
  }
  emitToUser(booking.customer.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.customer.toString(), 'booking:status', populatedBooking);
  emitToUser(booking.provider.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.provider.toString(), 'booking:status', populatedBooking);
  emitToAdmin('booking_updated', populatedBooking);
  emitToAdmin('booking:status', populatedBooking);
  broadcastEvent('booking_updated', populatedBooking);
  broadcastEvent('booking:status', populatedBooking);

  return res.status(200).json(new ApiResponse(200, populatedBooking, 'Booking cancelled successfully'));
});

export const rescheduleBooking = asyncHandler(async (req, res) => {
  const { newDate, newStartTime } = req.body;

  if (!newDate || !newStartTime) {
    throw new ApiError(400, 'Please provide newDate and newStartTime');
  }

  const booking = await Booking.findById(req.params.id).populate('service');
  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  const isCustomer = booking.customer.toString() === req.user._id.toString();
  const isProvider = booking.provider.toString() === req.user._id.toString();

  if (!isCustomer && !isProvider && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to reschedule this booking');
  }

  const durationMins = booking.service?.duration || 60;
  const startMins = timeToMins(newStartTime);
  const endMins = startMins + durationMins;
  const newEndTime = minsToTime(endMins);

  // Check overlap for new slot
  const overlaps = await Booking.find({
    _id: { $ne: booking._id },
    provider: booking.provider,
    date: newDate,
    status: { $nin: ['cancelled', 'rejected'] },
  });

  const isOverlap = overlaps.some((b) => {
    const bStart = timeToMins(b.startTime);
    const bEnd = timeToMins(b.endTime);
    return startMins < bEnd && endMins > bStart;
  });

  if (isOverlap) {
    throw new ApiError(409, 'The requested reschedule time slot is unavailable.');
  }

  booking.rescheduleHistory.push({
    previousDate: booking.date,
    previousStartTime: booking.startTime,
    rescheduledAt: new Date(),
  });

  booking.date = newDate;
  booking.startTime = newStartTime;
  booking.endTime = newEndTime;
  booking.status = 'rescheduled';
  await booking.save();

  const populatedBooking = await Booking.findById(booking._id)
    .populate('service', 'title category price duration images locationType city currencySymbol')
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar');

  try {
    const recipientId = isCustomer ? booking.provider : booking.customer;
    const notif = await Notification.create({
      recipient: recipientId,
      sender: req.user._id,
      type: 'booking_rescheduled',
      title: 'Booking Rescheduled 📅',
      message: `Booking #${booking.bookingNumber} rescheduled to ${newDate} at ${newStartTime}.`,
      link: `/dashboard/${isCustomer ? 'provider' : 'customer'}?booking=${booking._id}`,
    });
    emitToUser(recipientId.toString(), 'new_notification', notif);
  } catch (notifErr) {
    console.error('Failed to send reschedule notification:', notifErr.message);
  }
  emitToUser(booking.customer.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.provider.toString(), 'booking_updated', populatedBooking);
  emitToAdmin('booking_updated', populatedBooking);
  broadcastEvent('booking_updated', populatedBooking);

  return res.status(200).json(new ApiResponse(200, populatedBooking, 'Booking rescheduled successfully'));
});

export const assignStaffToBooking = asyncHandler(async (req, res) => {
  const { staffId, autoAssign } = req.body;
  const booking = await Booking.findById(req.params.id).populate('service', 'title');

  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  if (
    booking.provider.toString() !== req.user._id.toString() &&
    req.user.role !== 'admin'
  ) {
    throw new ApiError(403, 'Not authorized to assign staff to this booking');
  }

  if (['cancelled', 'rejected', 'completed'].includes(booking.status)) {
    throw new ApiError(400, `Cannot assign staff to a ${booking.status} booking`);
  }

  const startMins = timeToMins(booking.startTime);
  const endMins = timeToMins(booking.endTime);

  const isStaffBusy = async (candidateId) => {
    const overlapping = await Booking.find({
      _id: { $ne: booking._id },
      assignedStaff: candidateId,
      date: booking.date,
      status: { $in: ACTIVE_STAFF_BOOKING_STATUSES },
    }).select('startTime endTime');

    return overlapping.some((b) => {
      const bStart = timeToMins(b.startTime);
      const bEnd = timeToMins(b.endTime);
      return startMins < bEnd && endMins > bStart;
    });
  };

  let chosenStaff;

  if (autoAssign) {
    const team = await User.find({
      role: 'staff',
      employerProvider: booking.provider,
      isActive: { $ne: false },
      isAvailableForJobs: { $ne: false },
    }).select('_id name email phone avatar staffSpecialty');

    if (team.length === 0) {
      throw new ApiError(404, 'No active staff members found for this provider');
    }

    const candidates = [];
    for (const member of team) {
      const busy = await isStaffBusy(member._id);
      if (!busy) {
        const dayLoad = await Booking.countDocuments({
          assignedStaff: member._id,
          date: booking.date,
          status: { $in: ACTIVE_STAFF_BOOKING_STATUSES },
        });
        candidates.push({ member, dayLoad });
      }
    }

    if (candidates.length === 0) {
      throw new ApiError(409, 'All staff members are busy at this time slot');
    }

    candidates.sort((a, b) => a.dayLoad - b.dayLoad);
    chosenStaff = candidates[0].member;
  } else {
    if (!staffId) {
      throw new ApiError(400, 'Please provide staffId or set autoAssign: true');
    }

    const staffUser = await User.findOne({ _id: staffId, role: 'staff', isActive: { $ne: false } });
    if (!staffUser) {
      throw new ApiError(404, 'Staff member not found');
    }

    if (
      req.user.role !== 'admin' &&
      staffUser.employerProvider?.toString() !== booking.provider.toString()
    ) {
      throw new ApiError(403, 'Staff member does not belong to your organization');
    }

    const busy = await isStaffBusy(staffUser._id);
    if (busy) {
      throw new ApiError(
        409,
        `${staffUser.name} is already assigned to another job at ${booking.startTime} on ${booking.date}`
      );
    }

    chosenStaff = staffUser;
  }

  booking.assignedStaff = chosenStaff._id;
  booking.assignedAt = new Date();
  if (['pending', 'confirmed', 'rescheduled', 'assigned'].includes(booking.status)) {
    booking.status = 'assigned';
  }
  booking.statusHistory.push({
    status: 'assigned',
    timestamp: new Date(),
    note: `Assigned to ${chosenStaff.name}`,
    updatedBy: req.user._id,
  });

  await booking.save();

  const populatedBooking = await Booking.findById(booking._id)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty');

  try {
    const staffNotif = await Notification.create({
      recipient: chosenStaff._id,
      sender: req.user._id,
      type: 'staff_assigned',
      title: 'New Job Assigned',
      message: `You have been assigned booking #${booking.bookingNumber} (${booking.service?.title}) on ${booking.date} at ${booking.startTime}.`,
      link: `/dashboard/staff`,
    });
    emitToUser(chosenStaff._id.toString(), 'new_notification', staffNotif);

    const custNotif = await Notification.create({
      recipient: booking.customer,
      sender: req.user._id,
      type: 'staff_assigned',
      title: 'Technician Assigned',
      message: `${chosenStaff.name} has been assigned to your booking #${booking.bookingNumber}. Track live once they are on the way!`,
      link: `/track/${booking._id}`,
    });
    emitToUser(booking.customer.toString(), 'new_notification', custNotif);
  } catch (err) {
    console.error('Staff assignment notification error:', err.message);
  }

  emitToBooking(booking._id.toString(), 'staff:assigned', populatedBooking);
  emitToUser(chosenStaff._id.toString(), 'staff:assigned', populatedBooking);
  emitToUser(booking.customer.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.provider.toString(), 'booking_updated', populatedBooking);
  emitToAdmin('booking_updated', populatedBooking);
  broadcastEvent('booking_updated', populatedBooking);

  return res.status(200).json(new ApiResponse(200, populatedBooking, 'Staff assigned successfully'));
});

export const getBookingTracking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty');

  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  const uid = req.user._id.toString();
  const isOwnerCustomer = booking.customer?._id?.toString() === uid;
  const isOwnerProvider = booking.provider?._id?.toString() === uid;
  const isAssignedStaff = booking.assignedStaff?._id?.toString() === uid;
  const isAdmin = req.user.role === 'admin';

  if (!isOwnerCustomer && !isOwnerProvider && !isAssignedStaff && !isAdmin) {
    throw new ApiError(403, 'Not authorized to track this booking');
  }

  const activeTrackingStatuses = ['on_the_way', 'arrived', 'in_progress'];
  const isLiveSharingActive =
    activeTrackingStatuses.includes(booking.status) && Boolean(booking.liveLocation?.isSharing);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        booking,
        liveLocation: isLiveSharingActive ? booking.liveLocation : null,
        isLiveSharingActive,
        serviceAddress: booking.serviceAddress,
        statusHistory: booking.statusHistory || [],
      },
      'Booking tracking details retrieved'
    )
  );
});

export const updateBookingLocation = asyncHandler(async (req, res) => {
  const { lat, lng } = req.body;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    throw new ApiError(400, 'Numeric lat and lng coordinates are required');
  }

  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  const isAssignedStaff = booking.assignedStaff?.toString() === req.user._id.toString();
  if (!isAssignedStaff && req.user.role !== 'admin') {
    throw new ApiError(403, 'Only assigned staff can update job location');
  }

  const activeTrackingStatuses = ['on_the_way', 'arrived', 'in_progress'];
  if (!activeTrackingStatuses.includes(booking.status)) {
    throw new ApiError(400, 'Location sharing is only permitted while the job is active');
  }

  booking.liveLocation = {
    lat,
    lng,
    updatedAt: new Date(),
    isSharing: true,
  };
  await booking.save();

  const payload = {
    bookingId: booking._id.toString(),
    lat,
    lng,
    updatedAt: booking.liveLocation.updatedAt,
    isSharing: true,
    status: booking.status,
  };

  emitToBooking(booking._id.toString(), 'booking:location', payload);
  emitToUser(booking.customer.toString(), 'booking:location', payload);
  emitToUser(booking.provider.toString(), 'booking:location', payload);
  emitToAdmin('booking:location', payload);

  return res.status(200).json(new ApiResponse(200, payload, 'Live location updated'));
});

