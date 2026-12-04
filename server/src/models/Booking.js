import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    bookingNumber: {
      type: String,
      required: true,
      unique: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
    },
    categoryName: {
      type: String,
      default: '',
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
    },
    startTime: {
      type: String, // e.g. "10:00"
      required: true,
    },
    endTime: {
      type: String, // e.g. "11:00"
      required: true,
    },
    status: {
      type: String,
      enum: [
        'pending',
        'confirmed',
        'assigned',
        'on_the_way',
        'arrived',
        'in_progress',
        'rejected',
        'completed',
        'cancelled',
        'rescheduled',
      ],
      default: 'pending',
    },
    assignedStaff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    serviceAddress: {
      addressLine: { type: String, default: '' },
      city: { type: String, default: '' },
      pincode: { type: String, default: '' },
      lat: { type: Number, default: 19.076 },
      lng: { type: Number, default: 72.8777 },
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        note: { type: String, default: '' },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    completionNotes: {
      type: String,
      default: '',
    },
    completionProofImage: {
      type: String,
      default: '',
    },
    liveLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      updatedAt: { type: Date, default: null },
      isSharing: { type: Boolean, default: false },
    },
    totalPrice: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    currencySymbol: {
      type: String,
      default: '₹',
    },
    customerNotes: {
      type: String,
      default: '',
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    rescheduleHistory: [
      {
        previousDate: String,
        previousStartTime: String,
        rescheduledAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'paid', 'refunded', 'pending'],
      default: 'unpaid',
    },
  },
  { timestamps: true }
);

bookingSchema.index({ provider: 1 });
bookingSchema.index({ customer: 1 });
bookingSchema.index({ categoryId: 1 });
bookingSchema.index({ status: 1 });
bookingSchema.index({ provider: 1, date: 1, startTime: 1, status: 1 });
bookingSchema.index({ customer: 1, status: 1 });
bookingSchema.index({ assignedStaff: 1, date: 1, status: 1 });

export const Booking = mongoose.model('Booking', bookingSchema);

