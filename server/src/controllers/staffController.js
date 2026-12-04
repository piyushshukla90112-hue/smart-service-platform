import { User } from '../models/User.js';
import { Booking } from '../models/Booking.js';
import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { emitToUser, emitToAdmin, emitToBooking, broadcastEvent } from '../services/socketService.js';

const timeToMins = (t = '00:00') => {
  const [h, m] = String(t).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

// Valid job transitions for assigned staff
const ALLOWED_STAFF_TRANSITIONS = {
  assigned: ['confirmed', 'declined'],
  confirmed: ['on_the_way'],
  on_the_way: ['arrived', 'in_progress'],
  arrived: ['in_progress', 'completed'],
  in_progress: ['completed'],
};

const ACTIVE_BOOKING_STATUSES = [
  'pending',
  'confirmed',
  'assigned',
  'on_the_way',
  'arrived',
  'in_progress',
];

const ACTIVE_ASSIGNED_JOB_STATUSES = [
  'confirmed',
  'assigned',
  'on_the_way',
  'arrived',
  'in_progress',
];

export const getProviderStaff = asyncHandler(async (req, res) => {
  const { date, startTime, endTime, providerId } = req.query;

  const targetProviderId =
    req.user.role === 'admin' && providerId ? providerId : req.user._id;

  const query =
    req.user.role === 'admin' && !providerId
      ? { role: 'staff', isActive: { $ne: false } }
      : { role: 'staff', employerProvider: targetProviderId, isActive: { $ne: false } };

  const staffList = await User.find(query)
    .select('name email phone avatar staffSpecialty skills isAvailableForJobs employerProvider createdAt')
    .populate('employerProvider', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  const staffIds = staffList.map((s) => s._id);
  const activeJobCounts = await Booking.aggregate([
    { $match: { assignedStaff: { $in: staffIds }, status: { $in: ACTIVE_ASSIGNED_JOB_STATUSES } } },
    { $group: { _id: '$assignedStaff', count: { $sum: 1 } } },
  ]);
  const activeJobMap = new Map(activeJobCounts.map((c) => [String(c._id), c.count]));

  let busyStaffIds = new Set();
  if (date && startTime) {
    const reqStart = timeToMins(startTime);
    const reqEnd = endTime ? timeToMins(endTime) : reqStart + 60;

    const overlappingBookings = await Booking.find({
      assignedStaff: { $in: staffIds },
      date,
      status: { $in: ACTIVE_BOOKING_STATUSES },
    }).select('assignedStaff startTime endTime');

    for (const b of overlappingBookings) {
      const bStart = timeToMins(b.startTime);
      const bEnd = timeToMins(b.endTime);
      if (reqStart < bEnd && reqEnd > bStart && b.assignedStaff) {
        busyStaffIds.add(b.assignedStaff.toString());
      }
    }
  }

  const result = staffList.map((s) => ({
    ...s,
    isBusyAtSlot: busyStaffIds.has(s._id.toString()),
    activeJobCount: activeJobMap.get(String(s._id)) || 0,
    hasActiveJob: (activeJobMap.get(String(s._id)) || 0) > 0,
  }));

  return res.status(200).json(new ApiResponse(200, result, 'Staff members retrieved'));
});

export const createStaffMember = asyncHandler(async (req, res) => {
  const { name, email, password, phone, staffSpecialty, skills, employerProviderId } = req.body;

  const trimmedName = (name || '').trim();
  if (!trimmedName || trimmedName.length < 2 || !/^[a-zA-Z\s]+$/.test(trimmedName)) {
    throw new ApiError(400, 'Staff name must be at least 2 characters and contain only letters and spaces');
  }

  const trimmedEmail = (email || '').toLowerCase().trim();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    throw new ApiError(400, 'Please enter a valid staff email address');
  }

  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
    throw new ApiError(400, 'Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9');
  }
  const normalizedPhone = `+91 ${digits}`;

  const parsedSkills = Array.isArray(skills)
    ? skills.map((s) => String(s).trim()).filter(Boolean)
    : String(skills || staffSpecialty || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  if (parsedSkills.length === 0) {
    throw new ApiError(400, 'Please provide at least one skill or specialty for the staff member');
  }

  const finalPassword = password ? String(password) : 'password123';
  if (finalPassword.length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters');
  }

  const existing = await User.findOne({ email: trimmedEmail });
  if (existing) {
    throw new ApiError(409, 'A user with this email already exists');
  }

  const employerId =
    req.user.role === 'admin' && employerProviderId ? employerProviderId : req.user._id;

  const staffUser = await User.create({
    name: trimmedName,
    email: trimmedEmail,
    password: finalPassword,
    role: 'staff',
    phone: normalizedPhone,
    staffSpecialty: (staffSpecialty || '').trim() || parsedSkills[0],
    skills: parsedSkills,
    employerProvider: employerId,
    isAvailableForJobs: true,
    isActive: true,
  });

  const safeStaff = staffUser.toObject();
  delete safeStaff.password;
  delete safeStaff.refreshToken;

  return res.status(201).json(new ApiResponse(201, safeStaff, 'Staff member created successfully'));
});

export const updateStaffMember = asyncHandler(async (req, res) => {
  const staff = await User.findOne({ _id: req.params.id, role: 'staff' });
  if (!staff) {
    throw new ApiError(404, 'Staff member not found');
  }

  if (
    req.user.role !== 'admin' &&
    staff.employerProvider?.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Not authorized to update this staff member');
  }

  const { name, phone, staffSpecialty, skills, isAvailableForJobs } = req.body;
  if (name) staff.name = name.trim();
  if (phone !== undefined) staff.phone = phone;
  if (staffSpecialty !== undefined) staff.staffSpecialty = staffSpecialty;
  if (skills !== undefined) {
    staff.skills = Array.isArray(skills)
      ? skills.map((s) => String(s).trim()).filter(Boolean)
      : String(skills).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (isAvailableForJobs !== undefined) staff.isAvailableForJobs = Boolean(isAvailableForJobs);

  await staff.save({ validateBeforeSave: false });
  return res.status(200).json(new ApiResponse(200, staff, 'Staff member updated'));
});

export const deleteStaffMember = asyncHandler(async (req, res) => {
  const staff = await User.findOne({ _id: req.params.id, role: 'staff' });
  if (!staff) {
    throw new ApiError(404, 'Staff member not found');
  }

  if (
    req.user.role !== 'admin' &&
    staff.employerProvider?.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Not authorized to remove this staff member');
  }

  const activeJobCount = await Booking.countDocuments({
    assignedStaff: staff._id,
    status: { $in: ACTIVE_ASSIGNED_JOB_STATUSES },
  });

  if (activeJobCount > 0) {
    throw new ApiError(
      409,
      `Cannot remove ${staff.name} because they have ${activeJobCount} active job(s). Please reassign their booking first.`
    );
  }

  staff.isActive = false;
  staff.isAvailableForJobs = false;
  await staff.save({ validateBeforeSave: false });

  return res.status(200).json(new ApiResponse(200, { _id: staff._id }, 'Staff member removed'));
});

export const getStaffJobs = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const query = { assignedStaff: req.user._id };
  if (status && status !== 'all') {
    query.status = status;
  }

  const jobs = await Booking.find(query)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty')
    .sort({ date: 1, startTime: 1 });

  return res.status(200).json(new ApiResponse(200, jobs, 'Assigned staff jobs retrieved'));
});

export const updateStaffJobStatus = asyncHandler(async (req, res) => {
  const { status, notes, reason } = req.body;
  const booking = await Booking.findById(req.params.bookingId);

  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  if (
    booking.assignedStaff?.toString() !== req.user._id.toString() &&
    req.user.role !== 'admin'
  ) {
    throw new ApiError(403, 'Only the assigned staff member can update this job status');
  }

  const allowedNext = ALLOWED_STAFF_TRANSITIONS[booking.status] || [];
  if (!status || !allowedNext.includes(status)) {
    throw new ApiError(
      400,
      `Invalid status transition from "${booking.status}" to "${status || 'unknown'}". Allowed: ${
        allowedNext.join(', ') || 'none'
      }`
    );
  }

  const isDecline = status === 'declined';
  const declineReason = (reason || notes || '').trim();

  if (isDecline) {
    if (declineReason.length < 3) {
      throw new ApiError(400, 'Please provide a brief reason before declining this assignment');
    }
    booking.assignedStaff = null;
    booking.assignedAt = null;
    booking.status = 'confirmed';
    booking.statusHistory.push({
      status: 'declined_by_staff',
      timestamp: new Date(),
      note: `${req.user.name} declined: ${declineReason}`,
      updatedBy: req.user._id,
    });
  } else {
    booking.status = status;
    booking.statusHistory.push({
      status,
      timestamp: new Date(),
      note: notes || '',
      updatedBy: req.user._id,
    });

    if (notes) {
      booking.completionNotes = notes;
    }
    if (req.file) {
      booking.completionProofImage = `/uploads/${req.file.filename}`;
    }

    // Automatically stop live location sharing once job is completed
    if (status === 'completed') {
      booking.liveLocation = {
        lat: null,
        lng: null,
        updatedAt: new Date(),
        isSharing: false,
      };
    } else if (status === 'on_the_way') {
      booking.liveLocation = {
        ...(booking.liveLocation || {}),
        isSharing: true,
        updatedAt: new Date(),
      };
    }
  }

  await booking.save();

  const populatedBooking = await Booking.findById(booking._id)
    .populate({
      path: 'service',
      select: 'title category price duration images locationType city currencySymbol',
      populate: { path: 'category', select: 'name icon slug' },
    })
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar')
    .populate('assignedStaff', 'name email phone avatar staffSpecialty skills');

  const statusLabel = isDecline ? 'DECLINED BY STAFF' : status.replace(/_/g, ' ').toUpperCase();

  try {
    const providerNotif = await Notification.create({
      recipient: booking.provider,
      sender: req.user._id,
      type: 'booking_updated',
      title: isDecline ? `Assignment Declined: #${booking.bookingNumber}` : `Job Update: ${statusLabel}`,
      message: isDecline
        ? `${req.user.name} declined #${booking.bookingNumber} (${declineReason}). Please reassign another technician.`
        : `${req.user.name} marked booking #${booking.bookingNumber} (${populatedBooking.service?.title}) as ${statusLabel}.`,
      link: `/dashboard/provider?booking=${booking._id}`,
    });
    emitToUser(booking.provider.toString(), 'new_notification', providerNotif);

    if (!isDecline && booking.customer) {
      const custNotif = await Notification.create({
        recipient: booking.customer,
        sender: req.user._id,
        type: status === 'completed' ? 'booking_completed' : 'booking_updated',
        title: `Job Update: ${statusLabel}`,
        message: `${req.user.name} marked booking #${booking.bookingNumber} (${populatedBooking.service?.title}) as ${statusLabel}.${
          status === 'completed' ? ' Please rate your experience!' : ''
        }`,
        link: `/track/${booking._id}`,
      });
      emitToUser(booking.customer.toString(), 'new_notification', custNotif);
    }

    const admins = await User.find({ role: 'admin' }).select('_id');
    for (const admin of admins) {
      const adminNotif = await Notification.create({
        recipient: admin._id,
        sender: req.user._id,
        type: status === 'completed' ? 'booking_completed' : 'booking_updated',
        title: `Job Update: ${statusLabel}`,
        message: `Staff ${req.user.name} updated #${booking.bookingNumber}: ${statusLabel}.`,
        link: `/track/${booking._id}`,
      });
      emitToUser(admin._id.toString(), 'new_notification', adminNotif);
    }
  } catch (err) {
    console.error('Staff job status notification error:', err.message);
  }

  if (isDecline) {
    emitToUser(booking.provider.toString(), 'staff:declined', populatedBooking);
  }
  emitToBooking(booking._id.toString(), 'booking:status', populatedBooking);
  emitToUser(booking.customer._id.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.customer._id.toString(), 'booking:status', populatedBooking);
  emitToUser(booking.provider._id.toString(), 'booking_updated', populatedBooking);
  emitToUser(booking.provider._id.toString(), 'booking:status', populatedBooking);
  emitToAdmin('booking_updated', populatedBooking);
  emitToAdmin('booking:status', populatedBooking);
  broadcastEvent('booking_updated', populatedBooking);

  if (status === 'completed') {
    emitToBooking(booking._id.toString(), 'booking:location_stopped', {
      bookingId: booking._id.toString(),
    });
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        populatedBooking,
        isDecline ? 'Job declined and returned to provider for reassignment' : `Job marked as ${status}`
      )
    );
});
