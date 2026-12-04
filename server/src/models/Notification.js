import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    type: {
      type: String,
      enum: [
        'customer_registered',
        'provider_application',
        'provider_approved',
        'provider_rejected',
        'service_created',
        'new_service',
        'category_created',
        'new_category',
        'booking_created',
        'booking_new',
        'booking_confirmed',
        'booking_rejected',
        'booking_completed',
        'booking_cancelled',
        'booking_rescheduled',
        'booking_status',
        'booking_updated',
        'booking_assigned',
        'booking_on_the_way',
        'booking_arrived',
        'booking_in_progress',
        'staff_assigned',
        'booking_reminder',
        'review_added',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    link: {
      type: String,
      default: '',
    },
    isRead: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

export const Notification = mongoose.model('Notification', notificationSchema);
