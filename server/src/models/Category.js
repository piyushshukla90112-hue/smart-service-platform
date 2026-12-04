import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },
    description: {
      type: String,
      default: '',
    },
    icon: {
      type: String,
      default: 'Wrench',
    },
    image: {
      type: String,
      default: '/uploads/seed/home-cleaning/homeclean-1.jpg',
    },
    coverImage: {
      type: String,
      default: '/uploads/seed/home-cleaning/homeclean-2.jpg',
    },
    heroBanner: {
      type: String,
      default: '/uploads/seed/home-cleaning/homeclean-3.jpg',
    },
    order: {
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

categorySchema.index({ isActive: 1 });

export const Category = mongoose.model('Category', categorySchema);

