import mongoose from 'mongoose';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Category } from '../models/Category.js';
import { Service } from '../models/Service.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendEmail } from '../services/emailService.js';
import { emitToAdmin, broadcastEvent } from '../services/socketService.js';
import { cleanupUploadedFiles } from '../middleware/upload.js';
import { generateServiceImagesFromMeta } from '../services/imageGeneratorService.js';
import { ensureMinimumStaffForProvider, isDemoEnvironment } from '../services/staffTopupService.js';
import { STAFF_MIN } from '../config/constants.js';

const sendTokenResponse = async (user, statusCode, res, message = 'Success') => {
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });

  const isProduction = process.env.NODE_ENV === 'production';

  res
    .cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000, // 15 mins
    })
    .cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshToken;

  return res.status(statusCode).json(
    new ApiResponse(
      statusCode,
      {
        user: userObj,
        accessToken,
      },
      message
    )
  );
};

const validateEmailSyntax = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    return 'Invalid email address';
  }
  return null;
};

const validatePasswordComplexity = (password) => {
  if (!password) {
    return 'Password is required';
  }
  const missingRules = [];
  if (password.length < 8) missingRules.push('minimum 8 characters');
  if (!/[a-zA-Z]/.test(password)) missingRules.push('at least one letter');
  if (!/[0-9]/.test(password)) missingRules.push('at least one number');
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(password)) {
    missingRules.push('at least one special character (@ # $ % !)');
  }

  if (missingRules.length > 0) {
    return `Invalid password: ${missingRules.join(', ')} required`;
  }
  return null;
};

export const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    phone,
    country,
    currency,
    currencySymbol,
    businessName,
    bio,
    category,
    categories,
    customCategory,
    city,
    experienceYears,
    address,
    avatar,
    logo,
    serviceTitle,
    serviceDescription,
    servicePrice,
    serviceDuration,
    serviceLocationType,
  } = req.body;

  const userRole = role && ['customer', 'provider'].includes(role) ? role : 'customer';

  // 1. Basic validation with structured errors [{ field, message }]
  const validationErrors = [];

  // Name validation: required, min 2 characters, letters and spaces only
  const trimmedName = (name || '').trim();
  if (!trimmedName) {
    validationErrors.push({ field: 'name', message: 'Full name is required' });
  } else if (trimmedName.length < 2) {
    validationErrors.push({ field: 'name', message: 'Full name must be at least 2 characters' });
  } else if (!/^[a-zA-Z\s]+$/.test(trimmedName)) {
    validationErrors.push({ field: 'name', message: 'Full name can contain only letters and spaces' });
  }

  // Email validation: required, valid email format
  const trimmedEmail = (email || '').trim().toLowerCase();
  const emailErr = validateEmailSyntax(trimmedEmail);
  if (emailErr) {
    validationErrors.push({ field: 'email', message: emailErr });
  }

  // Password validation: required, min 8 chars, letter, number, special char
  const passErr = validatePasswordComplexity(password);
  if (passErr) {
    validationErrors.push({ field: 'password', message: passErr });
  }

  // Mobile number validation (strictly enforced when phone is provided or in form)
  let cleanedPhone = (phone || '').trim();
  if (cleanedPhone) {
    const countryName = (country || 'India').trim().toLowerCase();
    const digitsOnly = cleanedPhone.replace(/\D/g, '');

    if (countryName === 'india' || countryName === 'in' || cleanedPhone.startsWith('+91') || cleanedPhone.startsWith('91')) {
      let indianDigits = digitsOnly;
      if (indianDigits.startsWith('91') && indianDigits.length === 12) {
        indianDigits = indianDigits.slice(2);
      } else if (indianDigits.startsWith('0') && indianDigits.length === 11) {
        indianDigits = indianDigits.slice(1);
      }

      if (indianDigits.length !== 10 || !/^[6-9]/.test(indianDigits)) {
        validationErrors.push({
          field: 'phone',
          message: 'Invalid mobile number: enter exactly 10 digits',
        });
      } else {
        cleanedPhone = `+91 ${indianDigits}`;
      }
    } else {
      if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        validationErrors.push({
          field: 'phone',
          message: 'Invalid mobile number for selected country',
        });
      }
    }
  }

  // Provider-only fields validation
  if (userRole === 'provider') {
    if (businessName !== undefined && !businessName.trim()) {
      validationErrors.push({ field: 'businessName', message: 'Business name is required' });
    }
    if (city !== undefined && !city.trim()) {
      validationErrors.push({ field: 'city', message: 'City is required' });
    }
    if (experienceYears !== undefined && experienceYears !== '') {
      const expNum = Number(experienceYears);
      if (isNaN(expNum) || expNum < 0 || expNum > 60) {
        validationErrors.push({ field: 'experienceYears', message: 'Years of experience must be a number between 0 and 60' });
      }
    }
  }

  if (validationErrors.length > 0) {
    cleanupUploadedFiles(req.files);
    throw new ApiError(400, validationErrors[0].message, validationErrors);
  }

  // Duplicate email check: "This email is already registered"
  const existingUser = await User.findOne({ email: trimmedEmail });
  if (existingUser) {
    cleanupUploadedFiles(req.files);
    throw new ApiError(400, 'This email is already registered', [
      { field: 'email', message: 'This email is already registered' }
    ]);
  }

  // 2. Strict file validation (mime types & file sizes)
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
  const maxBytes = (Number(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024;
  for (const file of req.files || []) {
    if (!allowedMimes.includes(file.mimetype.toLowerCase())) {
      cleanupUploadedFiles(req.files);
      throw new ApiError(
        400,
        `Invalid file type for ${file.originalname}. Only JPG, JPEG, PNG, and WEBP images are allowed.`
      );
    }
    if (file.size > maxBytes) {
      cleanupUploadedFiles(req.files);
      throw new ApiError(
        400,
        `File ${file.originalname} exceeds the maximum allowed size of ${Number(process.env.MAX_FILE_SIZE_MB) || 5}MB.`
      );
    }
  }

  let profileImagePath = '';
  let targetCategoryIds = [];
  let newlyCreatedCategories = [];

  // 3. Provider-specific requirements
  if (userRole === 'provider') {
    const profileImageFile = (req.files || []).find((f) => f.fieldname === 'profileImage');
    if (!profileImageFile) {
      cleanupUploadedFiles(req.files);
      throw new ApiError(400, 'Provider profile image is required.');
    }
    profileImagePath = `/uploads/${profileImageFile.filename}`;

    const minAllowed = Number(process.env.MIN_IMAGES) || 3;
    const maxAllowed = Number(process.env.MAX_IMAGES) || 100;

    // Determine target category/categories
    let rawCategories = [];
    if (categories) {
      try {
        rawCategories = typeof categories === 'string' ? JSON.parse(categories) : categories;
      } catch {
        rawCategories = Array.isArray(categories) ? categories : [categories];
      }
    }
    if (!Array.isArray(rawCategories)) {
      rawCategories = [rawCategories].filter(Boolean);
    }
    if (rawCategories.length === 0 && category) {
      rawCategories = [category];
    }
    if (rawCategories.length === 0 && customCategory) {
      rawCategories = [customCategory];
    }

    if (rawCategories.length === 0) {
      cleanupUploadedFiles(req.files);
      throw new ApiError(400, 'Please select at least one category.');
    }

    const categoryDocMap = new Map();

    for (const catItem of rawCategories) {
      const catStr = String(catItem).trim();
      if (!catStr) continue;

      if (catStr.match(/^[0-9a-fA-F]{24}$/)) {
        const found = await Category.findById(catStr);
        if (found) {
          targetCategoryIds.push(found._id);
          categoryDocMap.set(found._id.toString(), found);
        }
      } else if (catStr && catStr !== 'other' && catStr !== 'custom') {
        let existing = await Category.findOne({ name: { $regex: new RegExp(`^${catStr}$`, 'i') } });
        if (!existing) {
          const catSlug =
            catStr
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/(^-|-$)+/g, '') || `cat-${Date.now()}`;
          const firstCatFile = (req.files || []).find(
            (f) =>
              f.fieldname === `categoryImages_${catStr}` ||
              f.fieldname === `categoryImages_${catSlug}` ||
              f.fieldname === 'categoryImages' ||
              f.fieldname.startsWith('categoryImages')
          );
          const firstImg = firstCatFile ? `/uploads/${firstCatFile.filename}` : '/uploads/default-cat.jpg';
          existing = await Category.create({
            name: catStr,
            slug: catSlug,
            description: `Professional services for ${catStr}`,
            image: firstImg,
            coverImage: firstImg,
            heroBanner: firstImg,
            icon: 'Sparkles',
            isActive: true,
          });
          newlyCreatedCategories.push(existing);
        }
        targetCategoryIds.push(existing._id);
        categoryDocMap.set(existing._id.toString(), existing);
      } else if (customCategory && customCategory.trim()) {
        const customName = customCategory.trim();
        let existing = await Category.findOne({ name: { $regex: new RegExp(`^${customName}$`, 'i') } });
        if (!existing) {
          const catSlug =
            customName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/(^-|-$)+/g, '') || `cat-${Date.now()}`;
          const firstCatFile = (req.files || []).find(
            (f) =>
              f.fieldname === 'categoryImages_other' ||
              f.fieldname === 'categoryImages_custom' ||
              f.fieldname === 'categoryImages' ||
              f.fieldname.startsWith('categoryImages')
          );
          const firstImg = firstCatFile ? `/uploads/${firstCatFile.filename}` : '/uploads/default-cat.jpg';
          existing = await Category.create({
            name: customName,
            slug: catSlug,
            description: `Professional services for ${customName}`,
            image: firstImg,
            coverImage: firstImg,
            heroBanner: firstImg,
            icon: 'Sparkles',
            isActive: true,
          });
          newlyCreatedCategories.push(existing);
        }
        targetCategoryIds.push(existing._id);
        categoryDocMap.set(existing._id.toString(), existing);
      }
    }

    // Deduplicate targetCategoryIds
    targetCategoryIds = [...new Set(targetCategoryIds.map((id) => id.toString()))].map(
      (id) => new mongoose.Types.ObjectId(id)
    );

    if (targetCategoryIds.length === 0) {
      cleanupUploadedFiles(req.files);
      throw new ApiError(
        400,
        'Selected category does not exist. Please select a valid category or propose a new name.'
      );
    }

    // Server-side validation of category images count (min 3, max 100 per category)
    const genericCategoryFiles = (req.files || []).filter((f) => f.fieldname === 'categoryImages');
    const allCategoryFiles = (req.files || []).filter(
      (f) => f.fieldname === 'categoryImages' || f.fieldname.startsWith('categoryImages')
    );

    if (targetCategoryIds.length === 1 && genericCategoryFiles.length > 0) {
      if (genericCategoryFiles.length < minAllowed) {
        cleanupUploadedFiles(req.files);
        throw new ApiError(
          400,
          `Category images count must be between ${minAllowed} and ${maxAllowed}. Received ${genericCategoryFiles.length} image(s).`
        );
      }
      if (genericCategoryFiles.length > maxAllowed) {
        cleanupUploadedFiles(req.files);
        throw new ApiError(
          400,
          `Category images count cannot exceed ${maxAllowed}. Received ${genericCategoryFiles.length} image(s).`
        );
      }
    } else {
      for (let i = 0; i < targetCategoryIds.length; i++) {
        const catIdStr = targetCategoryIds[i].toString();
        const catDoc = categoryDocMap.get(catIdStr);
        const catName = catDoc?.name || `Category ${i + 1}`;

        let catSpecificFiles = (req.files || []).filter(
          (f) =>
            f.fieldname === `categoryImages_${catIdStr}` ||
            f.fieldname === `categoryImages_${i}` ||
            f.fieldname === `categoryImages[${catIdStr}]` ||
            f.fieldname === `categoryImages[${i}]` ||
            (catDoc && f.fieldname === `categoryImages_${catDoc.slug}`)
        );

        if (catSpecificFiles.length === 0 && targetCategoryIds.length === 1) {
          catSpecificFiles = genericCategoryFiles.length > 0 ? genericCategoryFiles : allCategoryFiles;
        }

        if (catSpecificFiles.length < minAllowed) {
          cleanupUploadedFiles(req.files);
          throw new ApiError(
            400,
            targetCategoryIds.length === 1
              ? `Category images count must be between ${minAllowed} and ${maxAllowed}. Received ${catSpecificFiles.length} image(s).`
              : `Category images count for category "${catName}" must be between ${minAllowed} and ${maxAllowed}. Received ${catSpecificFiles.length} image(s).`
          );
        }

        if (catSpecificFiles.length > maxAllowed) {
          cleanupUploadedFiles(req.files);
          throw new ApiError(
            400,
            targetCategoryIds.length === 1
              ? `Category images count cannot exceed ${maxAllowed}. Received ${catSpecificFiles.length} image(s).`
              : `Category images count for category "${catName}" cannot exceed ${maxAllowed}. Received ${catSpecificFiles.length} image(s).`
          );
        }
      }
    }
  }

  // 4. Create User and atomic entities
  let createdUser = null;
  let createdProfile = null;
  let createdService = null;

  try {
    createdUser = await User.create({
      name,
      email,
      password,
      role: userRole,
      phone: cleanedPhone || phone || '',
      avatar: profileImagePath || avatar || (userRole === 'provider' ? 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200' : ''),
      country: country || 'India',
      currency: currency || 'INR',
      currencySymbol: currencySymbol || '₹',
    });

    if (userRole === 'provider') {
      const autoApproveSetting = await SystemSetting.findOne({ key: 'autoApproveProviders' });
      const isApproved =
        autoApproveSetting !== null
          ? Boolean(autoApproveSetting.value)
          : process.env.AUTO_APPROVE_PROVIDERS !== 'false';

      const genericCategoryFiles = (req.files || []).filter((f) => f.fieldname === 'categoryImages');
      const allCategoryFiles = (req.files || []).filter(
        (f) => f.fieldname === 'categoryImages' || f.fieldname.startsWith('categoryImages')
      );

      const categoriesStructure = targetCategoryIds.map((cId, idx) => {
        const cIdStr = cId.toString();
        let catFiles = (req.files || []).filter(
          (f) =>
            f.fieldname === `categoryImages_${cIdStr}` ||
            f.fieldname === `categoryImages_${idx}` ||
            f.fieldname === `categoryImages[${cIdStr}]` ||
            f.fieldname === `categoryImages[${idx}]`
        );
        if (catFiles.length === 0) {
          catFiles = genericCategoryFiles.length > 0 ? genericCategoryFiles : allCategoryFiles;
        }
        return {
          category: cId,
          images: catFiles.map((f) => `/uploads/${f.filename}`),
        };
      });

      createdProfile = await ProviderProfile.create({
        user: createdUser._id,
        businessName: businessName || `${name}'s Services`,
        bio: bio || '',
        category: targetCategoryIds[0],
        categories: categoriesStructure,
        profileImage: profileImagePath,
        logo: logo || '',
        city: city || 'Mumbai',
        experienceYears: experienceYears || 1,
        address: address || '',
        isApproved,
        status: isApproved ? 'approved' : 'pending',
        isActive: true,
      });

      // Automatically create initial service linked to category
      const parsedPrice = parseFloat(servicePrice);
      const cleanSlug =
        (serviceTitle || `${businessName || name}-service`)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') +
        '-' +
        Date.now().toString().slice(-4);

      let initialServiceImages = [...(categoriesStructure[0]?.images || [])];
      if (initialServiceImages.length < 4) {
        const primaryCatDoc = await Category.findById(targetCategoryIds[0]).lean();
        const generated = await generateServiceImagesFromMeta({
          title: serviceTitle || `${businessName || name}'s Professional Service`,
          description: serviceDescription || bio || '',
          categoryName: primaryCatDoc?.name || customCategory || '',
          categorySlug: primaryCatDoc?.slug || '',
          count: 4 - initialServiceImages.length,
        });
        for (const u of generated.imageUrls) {
          if (!initialServiceImages.includes(u) && initialServiceImages.length < 4) {
            initialServiceImages.push(u);
          }
        }
      }

      createdService = await Service.create({
        provider: createdUser._id,
        category: targetCategoryIds[0],
        title: serviceTitle || `${businessName || name}'s Professional Service`,
        slug: cleanSlug,
        description: serviceDescription || bio || 'Professional verified service offering.',
        price: isNaN(parsedPrice) || parsedPrice <= 0 ? 499 : parsedPrice,
        duration: parseInt(serviceDuration) || 60,
        city: city || 'Mumbai',
        locationType: serviceLocationType || 'at_home',
        images: initialServiceImages,
        gallery: initialServiceImages.map((imgUrl, i) => ({
          url: imgUrl,
          caption: `${serviceTitle || 'Showcase'} - Image ${i + 1}`,
        })),
        currency: currency || 'INR',
        currencySymbol: currencySymbol || '₹',
        isActive: true,
      });

      // Auto top-up demo staff up to STAFF_MIN when in demo/dev mode
      try {
        if (isDemoEnvironment()) {
          const primaryCat = await Category.findById(targetCategoryIds[0]).lean();
          await ensureMinimumStaffForProvider(createdUser._id, primaryCat);
        }
      } catch (topupErr) {
        console.warn('Staff top-up warning on registration:', topupErr.message);
      }

      // Broadcast real-time Socket events
      try {
        broadcastEvent('provider:registered', {
          providerId: createdUser._id,
          businessName: createdProfile.businessName,
          profileImage: createdProfile.profileImage,
          categoryIds: targetCategoryIds,
        });
        broadcastEvent('category:updated', {
          categoryIds: targetCategoryIds,
        });
      } catch (broadcastErr) {
        console.warn('Real-time broadcast warning:', broadcastErr.message);
      }

      // Notify Admins
      try {
        const primaryCat = await Category.findById(targetCategoryIds[0]);
        const catDisplayName = primaryCat?.name || customCategory || 'General';
        const providerBusinessName = businessName || `${name}'s Services`;
        const adminUsers = await User.find({ role: 'admin' });
        for (const admin of adminUsers) {
          const adminNotif = await Notification.create({
            recipient: admin._id,
            sender: createdUser._id,
            type: 'provider_application',
            title: 'New Provider Application 📋',
            message: `New provider application: ${providerBusinessName}, category: ${catDisplayName}`,
            link: '/dashboard/admin?tab=providers',
          });
          emitToAdmin('new_notification', adminNotif);
        }
        emitToAdmin('provider_application', {
          user: createdUser,
          profile: createdProfile,
          service: createdService,
          category: primaryCat,
          message: `New provider application: ${providerBusinessName}, category: ${catDisplayName}`,
        });
        emitToAdmin('new_provider_application', {
          user: createdUser,
          profile: createdProfile,
          service: createdService,
        });
      } catch (notifErr) {
        console.error('Failed to send admin notification:', notifErr.message);
      }
    } else {
      // Customer registration - Notify Admins
      try {
        const adminUsers = await User.find({ role: 'admin' });
        for (const admin of adminUsers) {
          const adminNotif = await Notification.create({
            recipient: admin._id,
            sender: createdUser._id,
            type: 'customer_registered',
            title: 'New Customer Registered 👤',
            message: `New customer registered: ${name}`,
            link: '/dashboard/admin?tab=customers',
          });
          emitToAdmin('new_notification', adminNotif);
        }
        emitToAdmin('customer_registered', {
          user: createdUser,
          message: `New customer registered: ${name}`,
        });
      } catch (custNotifErr) {
        console.error('Failed to send admin customer registration notification:', custNotifErr.message);
      }
    }

    return sendTokenResponse(createdUser, 201, res, 'Registration successful');
  } catch (err) {
    cleanupUploadedFiles(req.files);
    if (createdUser) await User.findByIdAndDelete(createdUser._id);
    if (createdProfile) await ProviderProfile.findByIdAndDelete(createdProfile._id);
    if (createdService) await Service.findByIdAndDelete(createdService._id);
    for (const cat of newlyCreatedCategories) {
      await Category.findByIdAndDelete(cat._id);
    }
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(400, err.message || 'Registration failed');
  }
});

export const upgradeToProvider = asyncHandler(async (req, res) => {
  const { businessName, bio, category, experienceYears, address, city, phone } = req.body;

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  user.role = 'provider';
  if (phone) user.phone = phone;
  await user.save();

  const autoApproveSetting = await SystemSetting.findOne({ key: 'autoApproveProviders' });
  const isApproved = autoApproveSetting ? Boolean(autoApproveSetting.value) : false;

  let profile = await ProviderProfile.findOne({ user: user._id });
  if (profile) {
    profile.businessName = businessName || profile.businessName;
    profile.bio = bio || profile.bio;
    profile.category = category || profile.category;
    profile.experienceYears = experienceYears || profile.experienceYears;
    profile.address = address || profile.address;
    profile.city = city || profile.city || 'New York';
    profile.isApproved = isApproved;
    await profile.save();
  } else {
    profile = await ProviderProfile.create({
      user: user._id,
      businessName: businessName || `${user.name}'s Services`,
      bio: bio || '',
      category: category || null,
      city: city || 'New York',
      experienceYears: experienceYears || 1,
      address: address || '',
      isApproved,
    });
  }

  // Notify Admin
  try {
    const adminUsers = await User.find({ role: 'admin' });
    for (const admin of adminUsers) {
      await Notification.create({
        recipient: admin._id,
        sender: user._id,
        type: 'provider_application',
        title: 'New Provider Application 📋',
        message: `${user.name} applied for a Provider Account (${businessName || 'Services'}).`,
        link: '/dashboard/admin',
      });
    }
    emitToAdmin('new_provider_application', { user, profile });
  } catch (notifErr) {
    console.error('Failed to send admin notification on upgradeToProvider:', notifErr.message);
  }

  return sendTokenResponse(user, 200, res, 'Account upgraded to Provider successfully');
});


export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new ApiError(400, 'Please provide email and password');
  }

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const isPasswordMatch = await user.comparePassword(password);
  if (!isPasswordMatch) {
    throw new ApiError(401, 'Invalid credentials');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Please contact support.');
  }

  return sendTokenResponse(user, 200, res, 'Login successful');
});

export const refreshToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies?.refreshToken || req.body.refreshToken;

  if (!incomingRefreshToken) {
    throw new ApiError(401, 'Refresh token missing');
  }

  try {
    const decodedToken = jwt.verify(
      incomingRefreshToken,
      process.env.JWT_REFRESH_SECRET || 'smart_service_refresh_secret_key_67890!'
    );

    const user = await User.findById(decodedToken?._id).select('+refreshToken');
    if (!user || user.refreshToken !== incomingRefreshToken) {
      throw new ApiError(401, 'Refresh token is expired or invalid');
    }

    return sendTokenResponse(user, 200, res, 'Token refreshed successfully');
  } catch (error) {
    throw new ApiError(401, error?.message || 'Invalid refresh token');
  }
});

export const logout = asyncHandler(async (req, res) => {
  if (req.user?._id) {
    await User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } });
  }

  res
    .clearCookie('accessToken')
    .clearCookie('refreshToken')
    .status(200)
    .json(new ApiResponse(200, {}, 'Logged out successfully'));
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  let providerProfile = null;
  if (user.role === 'provider') {
    providerProfile = await ProviderProfile.findOne({ user: user._id }).populate('category');
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        user,
        providerProfile,
      },
      'User profile fetched'
    )
  );
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) {
    throw new ApiError(400, 'Please provide an email');
  }

  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(404, 'User with this email not found');
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  user.resetPasswordExpires = Date.now() + 30 * 60 * 1000; // 30 mins

  await user.save({ validateBeforeSave: false });

  const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/reset-password/${resetToken}`;

  await sendEmail({
    to: user.email,
    subject: 'Password Reset Request',
    text: `You requested a password reset. Reset here: ${resetUrl}`,
    html: `
      <div>
        <h3>Password Reset Request</h3>
        <p>Click the link below to reset your password (valid for 30 minutes):</p>
        <a href="${resetUrl}">${resetUrl}</a>
      </div>
    `,
  });

  return res.status(200).json(new ApiResponse(200, {}, 'Password reset email sent'));
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;

  if (!password) {
    throw new ApiError(400, 'Please provide new password');
  }

  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: Date.now() },
  });

  if (!user) {
    throw new ApiError(400, 'Token is invalid or has expired');
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  return res.status(200).json(new ApiResponse(200, {}, 'Password updated successfully. You can now login.'));
});

export const getDemoAccounts = asyncHandler(async (req, res) => {
  const isDemoAllowed = process.env.DEMO_MODE === 'true' || process.env.NODE_ENV !== 'production';

  if (!isDemoAllowed) {
    return res.status(200).json(
      new ApiResponse(
        200,
        {
          enabled: false,
          admins: [],
          customers: [],
          providers: [],
          categoryCount: 0,
          activeCategoriesCount: 0,
        },
        'Demo accounts are disabled in production'
      )
    );
  }

  const [demoUsers, activeCategories, providerProfiles, activeServices, activeStaffUsers] = await Promise.all([
    User.find({ email: { $regex: '@smartservice\\.com$' } })
      .select('name email role avatar')
      .lean(),
    Category.find({ isActive: true })
      .select('name slug icon order')
      .sort({ order: 1, name: 1 })
      .lean(),
    ProviderProfile.find({ isActive: { $ne: false } })
      .populate('category', 'name slug icon isActive order')
      .populate('categories.category', 'name slug icon isActive order')
      .populate('user', 'name email role avatar isActive')
      .lean(),
    Service.find({ isActive: { $ne: false } })
      .populate('category', 'name slug icon isActive order')
      .populate('provider', 'name email role avatar isActive')
      .select('title category provider')
      .lean(),
    User.find({ role: 'staff', isActive: { $ne: false } })
      .select('name email phone staffSpecialty skills employerProvider')
      .sort({ name: 1 })
      .lean(),
  ]);

  const profileByUserId = new Map();
  for (const prof of providerProfiles) {
    if (prof.user?._id) {
      profileByUserId.set(prof.user._id.toString(), prof);
    }
  }

  const serviceCountMap = new Map();
  for (const srv of activeServices) {
    if (!srv.provider?._id) continue;
    const uid = srv.provider._id.toString();
    serviceCountMap.set(uid, (serviceCountMap.get(uid) || 0) + 1);
  }

  const providerEntriesMap = new Map();
  const activeCategorySet = new Set();

  const registerProviderCategory = (userDoc, prof, catDoc) => {
    if (!userDoc?._id || !userDoc.email || userDoc.isActive === false) return;
    if (!catDoc) return;

    const uid = userDoc._id.toString();
    const catKey = catDoc._id ? catDoc._id.toString() : catDoc.slug || catDoc.name;
    if (!catKey) return;

    activeCategorySet.add(catKey);
    const dedupeKey = `${uid}_${catKey}`;
    if (providerEntriesMap.has(dedupeKey)) return;

    const isDemo = /@smartservice\.com$/i.test(userDoc.email);
    const profId = prof?._id ? prof._id.toString() : uid;

    providerEntriesMap.set(dedupeKey, {
      id: `${profId}_${catKey}`,
      providerProfileId: prof?._id || null,
      userId: userDoc._id,
      name: userDoc.name || prof?.businessName || userDoc.email,
      email: userDoc.email,
      businessName: prof?.businessName || userDoc.name || userDoc.email,
      categoryId: catDoc._id || null,
      categoryName: catDoc.name,
      categorySlug: catDoc.slug,
      categoryIcon: catDoc.icon || 'Sparkles',
      categoryOrder: typeof catDoc.order === 'number' ? catDoc.order : 999,
      serviceCount: serviceCountMap.get(uid) || 0,
      isApproved: prof ? Boolean(prof.isApproved) : true,
      status: prof?.status || (prof?.isApproved ? 'approved' : 'approved'),
      isDemo,
      password: isDemo ? 'password123' : undefined,
    });
  };

  // 1. Include every provider owning at least one active service (guaranteed parity with Services page)
  for (const srv of activeServices) {
    if (!srv.provider?._id || !srv.category) continue;
    const prof = profileByUserId.get(srv.provider._id.toString()) || null;
    registerProviderCategory(srv.provider, prof, srv.category);
  }

  // 2. Include every active provider profile across all its linked categories
  for (const prof of providerProfiles) {
    if (!prof.user || !prof.user.email) continue;

    const associatedCats = [];
    if (prof.category && prof.category.isActive !== false) {
      associatedCats.push(prof.category);
    }
    if (Array.isArray(prof.categories)) {
      for (const item of prof.categories) {
        if (item?.category && item.category.isActive !== false) {
          if (!associatedCats.some((c) => c._id?.toString() === item.category._id?.toString())) {
            associatedCats.push(item.category);
          }
        }
      }
    }

    if (associatedCats.length === 0 && prof.customCategory) {
      associatedCats.push({
        _id: prof._id,
        name: prof.customCategory,
        slug: prof.customCategory.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        icon: 'Sparkles',
        order: 999,
      });
    }

    for (const cat of associatedCats) {
      registerProviderCategory(prof.user, prof, cat);
    }
  }

  const providers = Array.from(providerEntriesMap.values()).sort((a, b) => {
    const orderDiff = (a.categoryOrder ?? 999) - (b.categoryOrder ?? 999);
    if (orderDiff !== 0) return orderDiff;
    const catCmp = (a.categoryName || '').localeCompare(b.categoryName || '');
    if (catCmp !== 0) return catCmp;
    return (a.businessName || '').localeCompare(b.businessName || '');
  });

  const categoryCount = Math.max(activeCategorySet.size, activeCategories.length);

  const customers = demoUsers
    .filter((u) => u.role === 'customer')
    .map((u) => ({
      name: u.name,
      email: u.email,
      role: 'customer',
      password: 'password123',
    }));

  const admins = demoUsers
    .filter((u) => u.role === 'admin')
    .map((u) => ({
      name: u.name,
      email: u.email,
      role: 'admin',
      password: 'password123',
    }));

  const staff = activeStaffUsers.map((u) => {
    const isDemo = /@smartservice\.com$/i.test(u.email);
    const empProf = u.employerProvider ? profileByUserId.get(String(u.employerProvider)) : null;
    return {
      _id: u._id,
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      role: 'staff',
      employerProvider: u.employerProvider ? String(u.employerProvider) : null,
      providerBusinessName: empProf?.businessName || empProf?.user?.name || '',
      categorySlug: empProf?.category?.slug || '',
      categoryName: empProf?.category?.name || '',
      staffSpecialty: u.staffSpecialty || '',
      skills: u.skills || [],
      isDemo,
      password: isDemo ? 'password123' : undefined,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        enabled: true,
        staffMin: STAFF_MIN,
        admins,
        customers,
        providers,
        staff,
        categories: activeCategories,
        categoryCount,
        activeCategoriesCount: categoryCount,
        totalProvidersCount: new Set(providers.map((p) => String(p.userId))).size,
      },
      'Demo accounts retrieved successfully'
    )
  );
});
