import mongoose from 'mongoose';
import { Service } from '../models/Service.js';
import { Category } from '../models/Category.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getRecommendedServices as fetchRecommendations } from '../services/recommendationService.js';
import { emitToAdmin } from '../services/socketService.js';
import { generateServiceImagesFromMeta, isValidLocalUploadUrl } from '../services/imageGeneratorService.js';
import { getCategoryFallbackImages } from '../../seed/serviceImages.js';

export const getServices = asyncHandler(async (req, res) => {
  const {
    search,
    category,
    minPrice,
    maxPrice,
    minRating,
    locationType,
    city,
    country,
    sort,
    page = 1,
    limit = 10,
  } = req.query;

  const query = { isActive: true };

  // Category filter by ID or slug
  if (category) {
    if (category.match(/^[0-9a-fA-F]{24}$/)) {
      query.category = category;
    } else {
      const catObj = await Category.findOne({ slug: category });
      if (catObj) {
        query.category = catObj._id;
      }
    }
  }

  // Location filter
  if (locationType) {
    query.locationType = locationType;
  }
  if (city) {
    query.city = { $regex: city, $options: 'i' };
  }
  if (country) {
    query.country = { $regex: country, $options: 'i' };
  }

  // Price range
  if (minPrice || maxPrice) {
    query.price = {};
    if (minPrice) query.price.$gte = Number(minPrice);
    if (maxPrice) query.price.$lte = Number(maxPrice);
  }

  // Min rating
  if (minRating) {
    query.ratingAverage = { $gte: Number(minRating) };
  }

  // Keyword search
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { tags: { $in: [new RegExp(search, 'i')] } },
      { city: { $regex: search, $options: 'i' } },
    ];
  }

  // Sorting
  let sortOptions = { createdAt: -1 };
  if (sort === 'price_asc') sortOptions = { price: 1 };
  if (sort === 'price_desc') sortOptions = { price: -1 };
  if (sort === 'rating_desc') sortOptions = { ratingAverage: -1, ratingCount: -1 };
  if (sort === 'popular') sortOptions = { ratingCount: -1, ratingAverage: -1 };

  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;

  let services = await Service.find(query)
    .populate('category', 'name icon slug description image coverImage heroBanner')
    .populate({
      path: 'provider',
      select: 'name email avatar phone',
    })
    .sort(sortOptions)
    .skip(skip)
    .limit(limitNum);

  let total = await Service.countDocuments(query);

  // Fallback: If country/city filter resulted in 0 services for a category, fallback to all available services
  if (total === 0 && (country || city)) {
    const fallbackQuery = { ...query };
    delete fallbackQuery.country;
    delete fallbackQuery.city;

    services = await Service.find(fallbackQuery)
      .populate('category', 'name icon slug description image coverImage heroBanner')
      .populate({
        path: 'provider',
        select: 'name email avatar phone',
      })
      .sort(sortOptions)
      .skip(skip)
      .limit(limitNum);

    total = await Service.countDocuments(fallbackQuery);
  }

  // Attach provider profile info to each service
  const populatedServices = await Promise.all(
    services.map(async (srv) => {
      const srvObj = srv.toObject();
      if (srv.provider?._id) {
        const profile = await ProviderProfile.findOne({ user: srv.provider._id }).select(
          'businessName bio ratingAverage ratingCount city profileImage categories isApproved'
        );
        srvObj.providerProfile = profile;
        if (profile?.profileImage && srvObj.provider) {
          srvObj.provider.avatar = profile.profileImage;
        }
      }
      return srvObj;
    })
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        services: populatedServices,
        pagination: {
          total,
          page: pageNum,
          pages: Math.ceil(total / limitNum),
          limit: limitNum,
        },
      },
      'Services retrieved'
    )
  );
});

export const getServiceById = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id)
    .populate('category', 'name icon slug description image coverImage heroBanner')
    .populate('provider', 'name email avatar phone');

  if (!service) {
    throw new ApiError(404, 'Service not found');
  }

  const srvObj = service.toObject();
  if (service.provider?._id) {
    const profile = await ProviderProfile.findOne({ user: service.provider._id });
    srvObj.providerProfile = profile;
    if (profile?.profileImage && srvObj.provider) {
      srvObj.provider.avatar = profile.profileImage;
    }
  }

  return res.status(200).json(new ApiResponse(200, srvObj, 'Service details retrieved'));
});

export const getRecommendedServices = asyncHandler(async (req, res) => {
  const userId = req.user?._id || null;
  const recommendations = await fetchRecommendations(userId, 6);
  return res.status(200).json(new ApiResponse(200, recommendations, 'Recommended services retrieved'));
});

export const createService = asyncHandler(async (req, res) => {
  const { title, description, category, price, duration, locationType, city, tags, images, gallery, beforeAfter, currency, currencySymbol } = req.body;

  if (!title || !description || !category || !price || !city) {
    throw new ApiError(400, 'Please provide title, description, category, price, and city');
  }

  let categoryId = category;
  let catDoc;
  if (!mongoose.Types.ObjectId.isValid(category)) {
    // Custom category typed by provider
    catDoc = await Category.findOne({ name: { $regex: `^${category.trim()}$`, $options: 'i' } });
    if (!catDoc) {
      const catSlug = category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
      const fallbackBanners = getCategoryFallbackImages(catSlug, category.trim(), title);
      catDoc = await Category.create({
        name: category.trim(),
        slug: catSlug || `custom-${Date.now()}`,
        description: `Custom category added by provider: ${category}`,
        icon: 'Sparkles',
        image: fallbackBanners[0] || '',
        coverImage: fallbackBanners[1] || fallbackBanners[0] || '',
        heroBanner: fallbackBanners[2] || fallbackBanners[0] || '',
      });
    }
    categoryId = catDoc._id;
  } else {
    catDoc = await Category.findById(categoryId);
  }

  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

  let serviceImages = [];
  if (req.files && req.files.length > 0) {
    serviceImages = req.files.map((file) => `/uploads/${file.filename}`);
  } else if (Array.isArray(images) && images.length > 0) {
    serviceImages = images.filter(
      (img) => typeof img === 'string' && (img.startsWith('http') || isValidLocalUploadUrl(img))
    );
  } else if (typeof images === 'string' && images.trim()) {
    try {
      const parsed = JSON.parse(images);
      if (Array.isArray(parsed)) serviceImages = parsed.filter(Boolean);
    } catch {
      serviceImages = images.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  // Ensure at least 4 distinct images from title/description/category (never random unrelated photo)
  if (serviceImages.length < 4) {
    const generated = await generateServiceImagesFromMeta({
      title,
      description,
      categoryName: catDoc?.name || '',
      categorySlug: catDoc?.slug || '',
      count: 4 - serviceImages.length,
    });
    for (const url of generated.imageUrls) {
      if (!serviceImages.includes(url) && serviceImages.length < 4) {
        serviceImages.push(url);
      }
    }
    if (serviceImages.length < 4) {
      const fallback = getCategoryFallbackImages(catDoc?.slug || '', catDoc?.name || '', title);
      for (const url of fallback) {
        if (!serviceImages.includes(url) && serviceImages.length < 4) {
          serviceImages.push(url);
        }
      }
    }
  }

  const builtGallery =
    Array.isArray(gallery) && gallery.length > 0
      ? gallery
      : serviceImages.map((url, idx) => ({ url, caption: `${title} - Photo ${idx + 1}` }));

  const builtBeforeAfter =
    beforeAfter && beforeAfter.beforeUrl && beforeAfter.afterUrl
      ? beforeAfter
      : {
          beforeUrl: serviceImages[1] || serviceImages[0],
          afterUrl: serviceImages[0],
          description: `Transformation achieved with ${title}.`,
        };

  const service = await Service.create({
    provider: req.user._id,
    title,
    slug,
    description,
    category: categoryId,
    price: Number(price),
    duration: Number(duration || 60),
    images: serviceImages,
    gallery: builtGallery,
    beforeAfter: builtBeforeAfter,
    locationType: locationType || 'at_home',
    city,
    currency: currency || 'INR',
    currencySymbol: currencySymbol || '₹',
    tags: Array.isArray(tags) ? tags : (tags ? tags.split(',').map((t) => t.trim()) : []),
  });

  const populatedService = await Service.findById(service._id)
    .populate('category', 'name icon slug coverImage heroBanner')
    .populate('provider', 'name email avatar phone');

  try {
    const adminUsers = await User.find({ role: 'admin' });
    for (const admin of adminUsers) {
      const notif = await Notification.create({
        recipient: admin._id,
        sender: req.user._id,
        type: 'service_created',
        title: 'New Service Created 🛠️',
        message: `${req.user.name} listed a new service: "${title}" (${currencySymbol || '₹'}${price}).`,
        link: `/services/${service._id}`,
      });
      emitToAdmin('new_notification', notif);
    }
    emitToAdmin('new_service_submitted', populatedService);
    emitToAdmin('service:created', populatedService);
  } catch (notifErr) {
    console.error('Failed to create service notification:', notifErr.message);
  }

  return res.status(201).json(new ApiResponse(201, populatedService, 'Service created successfully'));
});

export const generateServiceImages = asyncHandler(async (req, res) => {
  const { title, categoryName, categorySlug, description, prompt, count = 4 } = req.body;

  if (!title) {
    throw new ApiError(400, 'Service title is required for AI image generation');
  }

  const result = await generateServiceImagesFromMeta({
    title,
    description: description || '',
    categoryName: categoryName || '',
    categorySlug: categorySlug || '',
    prompt: prompt || '',
    count: Math.min(6, Math.max(4, Number(count) || 4)),
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      result,
      result.isFallback
        ? 'Returned category-matched images for this service'
        : 'AI images generated and saved successfully'
    )
  );
});

export const uploadServiceImages = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    throw new ApiError(400, 'No image files uploaded');
  }

  const imageUrls = req.files.map((file) => `/uploads/${file.filename}`);
  return res.status(200).json(new ApiResponse(200, { imageUrls }, 'Images uploaded successfully'));
});

export const updateService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);

  if (!service) {
    throw new ApiError(404, 'Service not found');
  }

  if (service.provider.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to update this service');
  }

  const { title, description, category, price, duration, locationType, city, tags, isActive, images, currency, currencySymbol } = req.body;

  if (title) {
    service.title = title;
    service.slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
  }
  if (description) service.description = description;
  if (category) service.category = category;
  if (price !== undefined) service.price = Number(price);
  if (duration !== undefined) service.duration = Number(duration);
  if (locationType) service.locationType = locationType;
  if (city) service.city = city;
  if (currency) service.currency = currency;
  if (currencySymbol) service.currencySymbol = currencySymbol;
  if (tags) service.tags = Array.isArray(tags) ? tags : tags.split(',').map((t) => t.trim());
  if (isActive !== undefined) service.isActive = isActive;
  if (images !== undefined || (req.files && req.files.length > 0)) {
    let nextImages = [];
    if (req.files && req.files.length > 0) {
      nextImages = req.files.map((file) => `/uploads/${file.filename}`);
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
      const catDoc = await Category.findById(service.category);
      const fallback = getCategoryFallbackImages(catDoc?.slug || '', catDoc?.name || '', service.title);
      for (const url of fallback) {
        if (!nextImages.includes(url) && nextImages.length < 4) {
          nextImages.push(url);
        }
      }
    }
    service.images = nextImages;
    service.gallery = nextImages.map((url, idx) => ({
      url,
      caption: `${service.title} - Photo ${idx + 1}`,
    }));
  }

  await service.save();

  const updated = await Service.findById(service._id)
    .populate('category', 'name icon slug coverImage heroBanner')
    .populate('provider', 'name email avatar phone');

  return res.status(200).json(new ApiResponse(200, updated, 'Service updated successfully'));
});

export const deleteService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);

  if (!service) {
    throw new ApiError(404, 'Service not found');
  }

  if (service.provider.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to delete this service');
  }

  service.isActive = false;
  await service.save();

  return res.status(200).json(new ApiResponse(200, {}, 'Service deleted (deactivated) successfully'));
});

export const getProviderServices = asyncHandler(async (req, res) => {
  const services = await Service.find({ provider: req.user._id })
    .populate('category', 'name icon slug')
    .sort({ createdAt: -1 });

  return res.status(200).json(new ApiResponse(200, services, 'Provider services retrieved'));
});

