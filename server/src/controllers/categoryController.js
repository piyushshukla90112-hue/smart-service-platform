import { Category } from '../models/Category.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { emitToAdmin, broadcastEvent } from '../services/socketService.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getCategoryFallbackImages } from '../../seed/serviceImages.js';
import { topUpAllProvidersStaff, isDemoEnvironment } from '../services/staffTopupService.js';

export const getCategories = asyncHandler(async (req, res) => {
  const categories = await Category.find({ isActive: true }).sort({ order: 1, name: 1 }).lean();

  // Attach provider count and sample provider avatars to each category
  const categoriesWithProviders = await Promise.all(
    categories.map(async (cat) => {
      const providerCount = await ProviderProfile.countDocuments({
        isActive: true,
        isApproved: true,
        $or: [{ category: cat._id }, { 'categories.category': cat._id }],
      });

      const sampleProviders = await ProviderProfile.find({
        isActive: true,
        isApproved: true,
        $or: [{ category: cat._id }, { 'categories.category': cat._id }],
      })
        .select('businessName profileImage ratingAverage ratingCount')
        .populate('user', 'name avatar')
        .limit(3)
        .lean();

      return {
        ...cat,
        providerCount,
        sampleProviders: sampleProviders.map((p) => ({
          id: p._id,
          businessName: p.businessName,
          profileImage: p.profileImage || p.user?.avatar || '',
          ratingAverage: p.ratingAverage,
        })),
      };
    })
  );

  return res
    .status(200)
    .json(new ApiResponse(200, categoriesWithProviders, 'Categories retrieved successfully'));
});

export const getCategoryBySlug = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ slug: req.params.slug, isActive: true });
  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  const providers = await ProviderProfile.find({
    isActive: true,
    isApproved: true,
    $or: [{ category: category._id }, { 'categories.category': category._id }],
  })
    .populate('user', 'name email avatar phone')
    .sort({ ratingAverage: -1, createdAt: -1 })
    .limit(20)
    .lean();

  const formattedProviders = providers.map((p) => {
    const catEntry = p.categories?.find(
      (c) => c.category && c.category.toString() === category._id.toString()
    );
    const catImages =
      catEntry?.images && catEntry.images.length > 0
        ? catEntry.images
        : p.categories?.[0]?.images || [];
    return {
      ...p,
      profileImage: p.profileImage || p.user?.avatar || '',
      categoryImages: catImages,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        ...category.toObject(),
        providerCount: formattedProviders.length,
        providers: formattedProviders,
      },
      'Category retrieved'
    )
  );
});

export const getCategoryProviders = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const { page = 1, limit = 10 } = req.query;

  const category = await Category.findOne({ slug, isActive: true });
  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  const query = {
    isActive: true,
    isApproved: true,
    $or: [{ category: category._id }, { 'categories.category': category._id }],
  };

  const pageNum = parseInt(page, 10) || 1;
  const limitNum = parseInt(limit, 10) || 10;
  const skip = (pageNum - 1) * limitNum;

  const [providers, total] = await Promise.all([
    ProviderProfile.find(query)
      .populate('user', 'name email avatar phone')
      .sort({ ratingAverage: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    ProviderProfile.countDocuments(query),
  ]);

  const formatted = providers.map((p) => {
    const catEntry = p.categories?.find(
      (c) => c.category && c.category.toString() === category._id.toString()
    );
    const catImages =
      catEntry?.images && catEntry.images.length > 0
        ? catEntry.images
        : p.categories?.[0]?.images || [];
    return {
      ...p,
      profileImage: p.profileImage || p.user?.avatar || '',
      categoryImages: catImages,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        category,
        providers: formatted,
        pagination: {
          total,
          page: pageNum,
          pages: Math.ceil(total / limitNum) || 1,
          limit: limitNum,
        },
      },
      'Category providers retrieved'
    )
  );
});

export const createCategory = asyncHandler(async (req, res) => {
  const { name, description, icon, image } = req.body;
  if (!name) {
    throw new ApiError(400, 'Category name is required');
  }

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

  const existingCategory = await Category.findOne({ $or: [{ name }, { slug }] });
  if (existingCategory) {
    throw new ApiError(400, 'Category with this name already exists');
  }

  const fallbackBanners = getCategoryFallbackImages(slug, name, name);
  const category = await Category.create({
    name,
    slug,
    description: description || '',
    icon: icon || 'Wrench',
    image: image || fallbackBanners[0],
    coverImage: fallbackBanners[1] || fallbackBanners[0],
    heroBanner: fallbackBanners[2] || fallbackBanners[0],
  });

  try {
    const adminUsers = await User.find({ role: 'admin' });
    for (const admin of adminUsers) {
      const notif = await Notification.create({
        recipient: admin._id,
        sender: req.user?._id || admin._id,
        type: 'new_category',
        title: 'New Category Added 🏷️',
        message: `New category added: "${name}"`,
        link: '/dashboard/admin?tab=categories',
      });
      emitToAdmin('new_notification', notif);
    }
    emitToAdmin('category:created', category);
    emitToAdmin('new_category', category);
    broadcastEvent('category:created', category);
  } catch (notifErr) {
    console.error('Failed to send category notification to admin:', notifErr.message);
  }

  if (isDemoEnvironment()) {
    try {
      await topUpAllProvidersStaff();
    } catch (topupErr) {
      console.warn('Staff top-up warning on category creation:', topupErr.message);
    }
  }

  return res.status(201).json(new ApiResponse(201, category, 'Category created successfully'));
});

export const updateCategory = asyncHandler(async (req, res) => {
  const { name, description, icon, image, isActive } = req.body;
  const category = await Category.findById(req.params.id);

  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  if (name && name !== category.name) {
    category.name = name;
    category.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
  }
  if (description !== undefined) category.description = description;
  if (icon !== undefined) category.icon = icon;
  if (image !== undefined) category.image = image;
  if (isActive !== undefined) category.isActive = isActive;

  await category.save();
  return res.status(200).json(new ApiResponse(200, category, 'Category updated successfully'));
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  category.isActive = false;
  await category.save();

  return res.status(200).json(new ApiResponse(200, {}, 'Category deleted (deactivated) successfully'));
});
