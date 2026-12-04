import { Payment } from '../models/Payment.js';
import { Booking } from '../models/Booking.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { emitToUser, emitToAdmin, broadcastEvent } from '../services/socketService.js';
import { sendEmail } from '../services/emailService.js';

export const processMockPayment = asyncHandler(async (req, res) => {
  const { bookingId, method = 'card' } = req.body;

  if (!bookingId) {
    throw new ApiError(400, 'Please provide bookingId');
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  if (booking.customer.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Not authorized to pay for this booking');
  }

  if (booking.paymentStatus === 'paid') {
    throw new ApiError(400, 'Booking is already paid');
  }

  const transactionId = `TXN-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const payment = await Payment.create({
    booking: booking._id,
    customer: req.user._id,
    amount: booking.totalPrice,
    currency: booking.currency || 'INR',
    method,
    status: 'succeeded',
    transactionId,
  });

  booking.paymentStatus = 'paid';
  if (booking.status === 'pending') {
    booking.status = 'confirmed';
  }
  await booking.save();

  const populatedBooking = await Booking.findById(booking._id)
    .populate('service', 'title category price duration images locationType city currencySymbol')
    .populate('customer', 'name email phone avatar')
    .populate('provider', 'name email phone avatar');

  // Notify Provider & Admin via DB Notification + Socket (Non-blocking)
  try {
    if (populatedBooking.provider?._id) {
      const providerNotif = await Notification.create({
        recipient: populatedBooking.provider._id,
        sender: req.user._id,
        type: 'booking_confirmed',
        title: 'Booking Confirmed & Paid! 💰',
        message: `${req.user.name} paid ${populatedBooking.service?.currencySymbol || '₹'}${booking.totalPrice} for ${populatedBooking.service?.title || 'service'}.`,
        link: `/dashboard/provider?booking=${booking._id}`,
      });
      emitToUser(populatedBooking.provider._id.toString(), 'new_notification', providerNotif);
      emitToUser(populatedBooking.provider._id.toString(), 'booking_updated', populatedBooking);
    }

    const adminUsers = await User.find({ role: 'admin' });
    for (const adminUser of adminUsers) {
      const adminNotif = await Notification.create({
        recipient: adminUser._id,
        sender: req.user._id,
        type: 'booking_confirmed',
        title: 'Booking Paid & Confirmed! 💰',
        message: `Booking #${booking.bookingNumber} (${populatedBooking.service?.title}) was paid by ${req.user.name}.`,
        link: `/dashboard/admin?booking=${booking._id}`,
      });
      emitToUser(adminUser._id.toString(), 'new_notification', adminNotif);
    }
  } catch (notifErr) {
    console.error('Failed to create payment notifications:', notifErr.message);
  }

  emitToUser(req.user._id.toString(), 'booking_updated', populatedBooking);
  emitToAdmin('booking_updated', populatedBooking);
  broadcastEvent('booking_updated', populatedBooking);

  // Send Email Notification to Provider
  if (populatedBooking.provider?.email) {
    await sendEmail({
      to: populatedBooking.provider.email,
      subject: `Payment Received for Booking #${booking.bookingNumber}`,
      text: `Hello ${populatedBooking.provider.name}, payment of ${populatedBooking.service?.currencySymbol || '₹'}${booking.totalPrice} for ${populatedBooking.service?.title} has been confirmed.`,
      html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h2>Payment Confirmed & Booking Active</h2>
          <p>Hello <strong>${populatedBooking.provider.name}</strong>,</p>
          <p>Customer <strong>${req.user.name}</strong> has successfully completed payment for booking <strong>#${booking.bookingNumber}</strong>.</p>
          <ul>
            <li><strong>Service:</strong> ${populatedBooking.service?.title}</li>
            <li><strong>Date & Time:</strong> ${booking.date} at ${booking.startTime}</li>
            <li><strong>Amount Paid:</strong> ${populatedBooking.service?.currencySymbol || '₹'}${booking.totalPrice}</li>
            <li><strong>Status:</strong> Confirmed</li>
          </ul>
        </div>
      `,
    });
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        payment,
        booking: populatedBooking,
      },
      'Payment processed successfully'
    )
  );
});

export const getBookingPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ booking: req.params.bookingId });
  if (!payment) {
    throw new ApiError(404, 'Payment record not found');
  }
  return res.status(200).json(new ApiResponse(200, payment, 'Payment record fetched'));
});

