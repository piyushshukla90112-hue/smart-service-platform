import path from 'path';
import fs from 'fs';
import { User } from '../models/User.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { upload, MAX_FILE_SIZE_MB } from '../middleware/upload.js';

export const uploadAvatarMiddleware = (req, res, next) => {
  upload.single('avatar')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res
          .status(400)
          .json(new ApiResponse(400, null, `File size exceeds the ${MAX_FILE_SIZE_MB}MB limit. Please upload a smaller image.`));
      }
      return res.status(400).json(new ApiResponse(400, null, err.message || 'Avatar upload failed'));
    }
    next();
  });
};

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, businessName, bio, city, address, logo } = req.body;
  const user = await User.findById(req.user._id);

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  // Validate name
  if (name !== undefined) {
    const trimmed = (name || '').trim();
    if (!trimmed || trimmed.length < 2) {
      throw new ApiError(400, 'Full name must be at least 2 characters');
    }
    if (!/^[a-zA-Z\s]+$/.test(trimmed)) {
      throw new ApiError(400, 'Full name can contain only letters and spaces');
    }
    user.name = trimmed;
  }

  // Validate Indian mobile number (strictly 10 digits)
  if (phone !== undefined) {
    let cleanedPhone = (phone || '').trim();
    if (cleanedPhone) {
      const digitsOnly = cleanedPhone.replace(/\D/g, '');
      let indianDigits = digitsOnly;
      if (indianDigits.startsWith('91') && indianDigits.length === 12) {
        indianDigits = indianDigits.slice(2);
      } else if (indianDigits.startsWith('0') && indianDigits.length === 11) {
        indianDigits = indianDigits.slice(1);
      }

      if (indianDigits.length !== 10 || !/^[6-9]/.test(indianDigits)) {
        throw new ApiError(400, 'Invalid mobile number: enter exactly 10 digits');
      }
      cleanedPhone = `+91 ${indianDigits}`;
      user.phone = cleanedPhone;
    } else {
      user.phone = '';
    }
  }

  await user.save();

  let providerProfile = null;
  if (user.role === 'provider') {
    const updateData = {};
    if (businessName !== undefined && businessName.trim()) updateData.businessName = businessName.trim();
    if (bio !== undefined) updateData.bio = bio;
    if (city !== undefined && city.trim()) updateData.city = city.trim();
    if (address !== undefined) updateData.address = address;
    if (logo !== undefined) updateData.logo = logo;

    providerProfile = await ProviderProfile.findOneAndUpdate(
      { user: user._id },
      { $set: updateData },
      { new: true }
    );
  }

  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshToken;

  return res.status(200).json(
    new ApiResponse(200, { user: userObj, providerProfile }, 'Profile updated successfully')
  );
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please select an image file to upload (JPEG, PNG, or WEBP, max 5MB)');
  }

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  // Delete old local avatar file if stored in /uploads
  if (user.avatar && user.avatar.startsWith('/uploads/')) {
    const oldPath = path.join(process.cwd(), user.avatar);
    try {
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    } catch (e) {
      console.warn('Failed to delete old avatar file:', e.message);
    }
  }

  const avatarUrl = `/uploads/${req.file.filename}`;
  user.avatar = avatarUrl;
  await user.save();

  // If user is a provider, keep ProviderProfile.profileImage in sync
  let providerProfile = null;
  if (user.role === 'provider') {
    providerProfile = await ProviderProfile.findOneAndUpdate(
      { user: user._id },
      { profileImage: avatarUrl },
      { new: true }
    );
  }

  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshToken;

  return res.status(200).json(
    new ApiResponse(200, { avatar: avatarUrl, user: userObj, providerProfile }, 'Avatar uploaded successfully')
  );
});

export const removeAvatar = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  if (user.avatar && user.avatar.startsWith('/uploads/')) {
    const oldPath = path.join(process.cwd(), user.avatar);
    try {
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    } catch (e) {
      console.warn('Failed to delete old avatar file:', e.message);
    }
  }

  user.avatar = '';
  await user.save();

  let providerProfile = null;
  if (user.role === 'provider') {
    providerProfile = await ProviderProfile.findOneAndUpdate(
      { user: user._id },
      { profileImage: '' },
      { new: true }
    );
  }

  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshToken;

  return res.status(200).json(
    new ApiResponse(200, { avatar: '', user: userObj, providerProfile }, 'Avatar removed successfully')
  );
});
