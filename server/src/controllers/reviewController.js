import { Review } from '../models/Review.js';
import { Booking } from '../models/Booking.js';
import { Service } from '../models/Service.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { emitToUser } from '../services/socketService.js';

export const createReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, staffRating, comment } = req.body;

  if (!bookingId || !rating || !comment) {
    throw new ApiError(400, 'Please provide bookingId, rating, and comment');
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found');
  }

  if (booking.customer.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Only the booking customer can submit a review');
  }

  if (booking.status !== 'completed') {
    throw new ApiError(400, 'Reviews can only be submitted for completed bookings');
  }

  const existingReview = await Review.findOne({ booking: bookingId });
  if (existingReview) {
    throw new ApiError(400, 'You have already submitted a review for this booking');
  }

  const review = await Review.create({
    booking: bookingId,
    service: booking.service,
    customer: req.user._id,
    provider: booking.provider,
    staff: booking.assignedStaff || null,
    rating: Number(rating),
    staffRating: staffRating ? Number(staffRating) : null,
    comment,
  });

  // Recalculate Service Rating
  const serviceReviews = await Review.find({ service: booking.service });
  const serviceAvg =
    serviceReviews.reduce((sum, r) => sum + r.rating, 0) / serviceReviews.length;

  await Service.findByIdAndUpdate(booking.service, {
    ratingAverage: parseFloat(serviceAvg.toFixed(1)),
    ratingCount: serviceReviews.length,
  });

  // Recalculate Provider Profile Rating
  const providerReviews = await Review.find({ provider: booking.provider });
  const providerAvg =
    providerReviews.reduce((sum, r) => sum + r.rating, 0) / providerReviews.length;

  await ProviderProfile.findOneAndUpdate(
    { user: booking.provider },
    {
      ratingAverage: parseFloat(providerAvg.toFixed(1)),
      ratingCount: providerReviews.length,
    }
  );

  // Notify Provider and Assigned Staff
  try {
    const notif = await Notification.create({
      recipient: booking.provider,
      sender: req.user._id,
      type: 'review_added',
      title: 'New Customer Review!',
      message: `${req.user.name} rated your service ${rating}/5 stars.${staffRating ? ` Staff rating: ${staffRating}/5.` : ''}`,
      link: `/dashboard/provider?tab=reviews`,
    });

    emitToUser(booking.provider.toString(), 'new_notification', notif);

    if (booking.assignedStaff) {
      const staffNotif = await Notification.create({
        recipient: booking.assignedStaff,
        sender: req.user._id,
        type: 'review_added',
        title: 'You Received a Rating!',
        message: `${req.user.name} rated your service delivery ${staffRating || rating}/5 stars.`,
        link: `/dashboard/staff`,
      });
      emitToUser(booking.assignedStaff.toString(), 'new_notification', staffNotif);
    }
  } catch (notifErr) {
    console.error('Failed to create review notification:', notifErr.message);
  }

  return res.status(201).json(new ApiResponse(201, review, 'Review submitted successfully'));
});

export const getServiceReviews = asyncHandler(async (req, res) => {
  const { serviceId } = req.params;

  const reviews = await Review.find({ service: serviceId })
    .populate('customer', 'name avatar')
    .sort({ createdAt: -1 });

  return res.status(200).json(new ApiResponse(200, reviews, 'Service reviews retrieved'));
});
