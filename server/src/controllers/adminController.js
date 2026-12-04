import mongoose from 'mongoose';
import { Booking } from '../models/Booking.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Service } from '../models/Service.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateServiceImagesFromMeta, isValidLocalUploadUrl } from '../services/imageGeneratorService.js';
import { getCategoryFallbackImages, resolveCanonicalCategorySlug } from '../../seed/serviceImages.js';

export const getAdminBookings = asyncHandler(async (req, res) => {
  const {
    search,
    status,
    category,
    provider,
    startDate,
    endDate,
    page = 1,
    limit = 50,
  } = req.query;

  const query = {};

  // Status Filter
  if (status && status !== 'all') {
    query.status = status;
  }

  // Category Filter (ID or Slug)
  if (category && category !== 'all') {
    if (mongoose.Types.ObjectId.isValid(category)) {
      query.categoryId = new mongoose.Types.ObjectId(category);
    } else {
      const catDoc = await Category.findOne({ slug: category });
      if (catDoc) {
        query.categoryId = catDoc._id;
      }
    }
  }

  // Provider Filter
  if (provider && provider !== 'all') {
    if (mongoose.Types.ObjectId.isValid(provider)) {
      query.provider = new mongoose.Types.ObjectId(provider);
    }
  }

  // Date Range Filter (checks booking scheduled date)
  if (startDate || endDate) {
    if (startDate && endDate) {
      query.date = { $gte: startDate, $lte: endDate };
    } else if (startDate) {
      query.date = { $gte: startDate };
    } else if (endDate) {
      query.date = { $lte: endDate };
    }
  }

  // Keyword Search across Booking Number, Customer Name/Email, Provider Name, Service Title, Category
  if (search && search.trim()) {
    const term = search.trim();
    const [matchingUsers, matchingServices] = await Promise.all([
      User.find({
        $or: [
          { name: { $regex: term, $options: 'i' } },
          { email: { $regex: term, $options: 'i' } },
        ],
      }).select('_id'),
      Service.find({
        title: { $regex: term, $options: 'i' },
      }).select('_id'),
    ]);

    const userIds = matchingUsers.map((u) => u._id);
    const serviceIds = matchingServices.map((s) => s._id);

    query.$or = [
      { bookingNumber: { $regex: term, $options: 'i' } },
      { customer: { $in: userIds } },
      { provider: { $in: userIds } },
      { service: { $in: serviceIds } },
      { categoryName: { $regex: term, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, parseInt(limit, 10) || 50);
  const skip = (pageNum - 1) * limitNum;

  const [bookings, totalFiltered, totalSystemBookings] = await Promise.all([
    Booking.find(query)
      .populate({
        path: 'service',
        select: 'title category price duration images locationType city currencySymbol',
        populate: { path: 'category', select: 'name icon slug' },
      })
      .populate('customer', 'name email phone avatar')
      .populate('provider', 'name email phone avatar')
      .populate('assignedStaff', 'name email phone avatar staffSpecialty')
      .populate('categoryId', 'name icon slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Booking.countDocuments(query),
    Booking.countDocuments({}),
  ]);

  // LIVE MONGO DB AGGREGATION ON BOOKING COLLECTION FOR PER-CATEGORY STATS
  // Rule: Revenue = Confirmed + Completed bookings only, using the booking's price snapshot (totalPrice)
  const categoryAgg = await Booking.aggregate([
    {
      $group: {
        _id: '$categoryId',
        totalBookings: { $sum: 1 },
        confirmedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] },
        },
        completedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
        },
        cancelledCount: {
          $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
        },
        pendingCount: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
        },
        revenue: {
          $sum: {
            $cond: [{ $in: ['$status', ['confirmed', 'completed']] }, '$totalPrice', 0],
          },
        },
        allRevenue: { $sum: '$totalPrice' },
      },
    },
  ]);

  const aggMap = new Map();
  categoryAgg.forEach((agg) => {
    if (agg._id) {
      aggMap.set(agg._id.toString(), agg);
    }
  });

  const allCategories = await Category.find({ isActive: true }).sort({ name: 1 }).lean();
  const categorySummary = allCategories.map((cat) => {
    const agg = aggMap.get(cat._id.toString()) || {
      totalBookings: 0,
      revenue: 0,
      confirmedCount: 0,
      completedCount: 0,
      cancelledCount: 0,
      pendingCount: 0,
    };

    return {
      categoryId: cat._id,
      categoryName: cat.name,
      categorySlug: cat.slug,
      categoryIcon: cat.icon,
      count: agg.totalBookings,
      totalRevenue: agg.revenue, // confirmed + completed only
      confirmedCount: agg.confirmedCount,
      completedCount: agg.completedCount,
      cancelledCount: agg.cancelledCount,
      pendingCount: agg.pendingCount,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        bookings,
        categorySummary,
        revenueRule: 'Revenue = Confirmed + Completed bookings only',
        pagination: {
          total: totalFiltered,
          totalSystemBookings,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(totalFiltered / limitNum) || 1,
        },
      },
      'Admin bookings retrieved successfully'
    )
  );
});

export const getAdminCustomers = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const query = { role: 'customer' };

  if (search && search.trim()) {
    const term = search.trim();
    query.$or = [
      { name: { $regex: term, $options: 'i' } },
      { email: { $regex: term, $options: 'i' } },
      { phone: { $regex: term, $options: 'i' } },
    ];
  }

  const customers = await User.find(query).sort({ createdAt: -1 }).lean();
  const customerIds = customers.map((c) => c._id);

  const bookingsAgg = await Booking.aggregate([
    { $match: { customer: { $in: customerIds } } },
    {
      $group: {
        _id: '$customer',
        totalBookings: { $sum: 1 },
        totalSpent: {
          $sum: {
            $cond: [
              { $in: ['$status', ['confirmed', 'completed']] },
              '$totalPrice',
              0,
            ],
          },
        },
      },
    },
  ]);

  const bookingStatsMap = new Map(bookingsAgg.map((b) => [b._id.toString(), b]));

  const customersWithStats = customers.map((c) => {
    const stats = bookingStatsMap.get(c._id.toString()) || { totalBookings: 0, totalSpent: 0 };
    return {
      _id: c._id,
      name: c.name,
      email: c.email,
      phone: c.phone || 'N/A',
      avatar: c.avatar || '',
      joinedDate: c.createdAt,
      bookingCount: stats.totalBookings,
      totalSpent: stats.totalSpent,
      country: c.country || 'India',
      currency: c.currency || 'INR',
      currencySymbol: c.currencySymbol || '₹',
    };
  });

  return res.status(200).json(
    new ApiResponse(200, customersWithStats, 'Admin customers list retrieved')
  );
});

export const getAdminServiceImageAudit = asyncHandler(async (req, res) => {
  const services = await Service.find({ isActive: { $ne: false } })
    .populate('category', 'name slug')
    .populate('provider', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  const urlToCategories = new Map();
  for (const srv of services) {
    const canonicalCat = resolveCanonicalCategorySlug(
      srv.category?.slug || '',
      srv.category?.name || '',
      srv.title
    );
    for (const url of srv.images || []) {
      if (!urlToCategories.has(url)) urlToCategories.set(url, new Set());
      urlToCategories.get(url).add(canonicalCat);
    }
  }

  const audited = services.map((srv) => {
    const imgs = Array.isArray(srv.images) ? srv.images : [];
    const issues = [];
    if (imgs.length < 4) issues.push(`Only ${imgs.length} images (minimum 4)`);
    if (new Set(imgs).size !== imgs.length) issues.push('Duplicate URLs in service');

    for (const url of imgs) {
      if (url.startsWith('/uploads/')) {
        if (!isValidLocalUploadUrl(url)) issues.push(`Invalid/missing local file: ${url}`);
      } else if (url.includes('unsplash.com') || url.includes('pollinations.ai')) {
        issues.push(`Unmigrated external URL: ${url}`);
      }
      const cats = urlToCategories.get(url);
      if (cats && cats.size > 1) {
        issues.push(`Shared across categories: ${[...cats].join(', ')}`);
      }
    }

    return {
      _id: srv._id,
      title: srv.title,
      slug: srv.slug,
      description: srv.description,
      category: srv.category,
      provider: srv.provider,
      images: imgs,
      imageCount: imgs.length,
      issues,
      needsReview: issues.length > 0,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        services: audited,
        summary: {
          total: audited.length,
          needsReview: audited.filter((s) => s.needsReview).length,
          healthy: audited.filter((s) => !s.needsReview).length,
        },
      },
      'Service image audit retrieved'
    )
  );
});

export const updateAdminServiceImages = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id).populate('category', 'name slug');
  if (!service) {
    throw new ApiError(404, 'Service not found');
  }

  const { images, regenerateAI, prompt } = req.body;
  let nextImages = [];

  if (req.files && req.files.length > 0) {
    nextImages = req.files.map((file) => `/uploads/${file.filename}`);
  } else if (regenerateAI === true || regenerateAI === 'true') {
    const generated = await generateServiceImagesFromMeta({
      title: service.title,
      description: service.description,
      categoryName: service.category?.name || '',
      categorySlug: service.category?.slug || '',
      prompt: prompt || '',
      count: 4,
    });
    nextImages = generated.imageUrls;
  } else if (Array.isArray(images)) {
    nextImages = images.filter(Boolean);
  } else if (typeof images === 'string' && images.trim()) {
    try {
      const parsed = JSON.parse(images);
      if (Array.isArray(parsed)) nextImages = parsed.filter(Boolean);
    } catch {
      nextImages = images.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  if (nextImages.length < 4) {
    const fallback = getCategoryFallbackImages(
      service.category?.slug || '',
      service.category?.name || '',
      service.title
    );
    for (const url of fallback) {
      if (!nextImages.includes(url) && nextImages.length < 4) {
        nextImages.push(url);
      }
    }
  }

  service.images = nextImages;
  service.gallery = nextImages.map((url, idx) => ({
    url,
    caption: `${service.title} - Showcase ${idx + 1}`,
  }));
  service.beforeAfter = {
    beforeUrl: nextImages[1] || nextImages[0],
    afterUrl: nextImages[0],
    description: `Verified showcase for ${service.title}`,
  };
  await service.save();

  return res.status(200).json(
    new ApiResponse(200, service, 'Service images updated by admin')
  );
});
