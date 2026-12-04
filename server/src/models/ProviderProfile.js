import mongoose from 'mongoose';

const providerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    businessName: {
      type: String,
      required: [true, 'Business name is required'],
      trim: true,
    },
    bio: {
      type: String,
      default: '',
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
    },
    customCategory: {
      type: String,
      default: '',
    },
    logo: {
      type: String,
      default: '',
    },
    profileImage: {
      type: String,
      default: '',
    },
    categories: [
      {
        category: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Category',
        },
        images: [
          {
            type: String,
          },
        ],
      },
    ],
    experienceYears: {
      type: Number,
      default: 1,
    },
    address: {
      type: String,
      default: '',
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    isApproved: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    ratingAverage: {
      type: Number,
      default: 4.8,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

providerProfileSchema.index({ category: 1 });
providerProfileSchema.index({ 'categories.category': 1 });
providerProfileSchema.index({ isApproved: 1 });
providerProfileSchema.index({ isActive: 1 });
providerProfileSchema.index({ 'categories.category': 1, isApproved: 1, isActive: 1 });
providerProfileSchema.index({ category: 1, isApproved: 1, isActive: 1 });

export const ProviderProfile = mongoose.model('ProviderProfile', providerProfileSchema);
