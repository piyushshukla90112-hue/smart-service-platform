import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Service title is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: 0,
    },
    duration: {
      type: Number,
      required: [true, 'Duration in minutes is required'],
      min: 15,
      default: 60,
    },
    images: [
      {
        type: String,
      },
    ],
    gallery: [
      {
        url: { type: String, required: true },
        caption: { type: String, default: '' },
      },
    ],
    beforeAfter: {
      beforeUrl: { type: String, default: '' },
      afterUrl: { type: String, default: '' },
      description: { type: String, default: '' },
    },
    locationType: {
      type: String,
      enum: ['in_clinic', 'at_home', 'online'],
      default: 'at_home',
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    country: {
      type: String,
      default: 'India',
      trim: true,
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
    },
    currencySymbol: {
      type: String,
      default: '₹',
      trim: true,
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    ratingAverage: {
      type: Number,
      default: 5.0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

serviceSchema.index({ title: 'text', description: 'text', tags: 'text', city: 'text' });

export const Service = mongoose.model('Service', serviceSchema);
