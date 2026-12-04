import { Booking } from '../models/Booking.js';
import { User } from '../models/User.js';
import { Service } from '../models/Service.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ensureMinimumStaffForProvider, isDemoEnvironment } from '../services/staffTopupService.js';

export const getCustomerStats = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const totalBookings = await Booking.countDocuments({ customer: userId });
  const pendingCount = await Booking.countDocuments({ customer: userId, status: 'pending' });
  const confirmedCount = await Booking.countDocuments({ customer: userId, status: 'confirmed' });
  const completedCount = await Booking.countDocuments({ customer: userId, status: 'completed' });
  const cancelledCount = await Booking.countDocuments({ customer: userId, status: 'cancelled' });

  const completedBookings = await Booking.find({ customer: userId, paymentStatus: 'paid' });
  const totalSpent = completedBookings.reduce((sum, b) => sum + b.totalPrice, 0);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        totalBookings,
        pendingCount,
        confirmedCount,
        completedCount,
        cancelledCount,
        totalSpent,
      },
      'Customer stats retrieved'
    )
  );
});

export const getProviderStats = asyncHandler(async (req, res) => {
  const providerId = req.user._id;

  const totalBookings = await Booking.countDocuments({ provider: providerId });
  const pendingCount = await Booking.countDocuments({ provider: providerId, status: 'pending' });
  const confirmedCount = await Booking.countDocuments({ provider: providerId, status: 'confirmed' });
  const completedCount = await Booking.countDocuments({ provider: providerId, status: 'completed' });
  const cancelledCount = await Booking.countDocuments({ provider: providerId, status: 'cancelled' });

  const paidBookings = await Booking.find({ provider: providerId, paymentStatus: 'paid' });
  const totalEarnings = paidBookings.reduce((sum, b) => sum + b.totalPrice, 0);

  const providerProfile = await ProviderProfile.findOne({ user: providerId });

  // Monthly earnings data mock/aggregation
  const monthlyEarnings = [
    { month: 'Jan', earnings: Math.round(totalEarnings * 0.1) },
    { month: 'Feb', earnings: Math.round(totalEarnings * 0.15) },
    { month: 'Mar', earnings: Math.round(totalEarnings * 0.2) },
    { month: 'Apr', earnings: Math.round(totalEarnings * 0.25) },
    { month: 'May', earnings: Math.round(totalEarnings * 0.3) },
  ];

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        totalEarnings,
        totalBookings,
        pendingCount,
        confirmedCount,
        completedCount,
        cancelledCount,
        ratingAverage: providerProfile?.ratingAverage || 5.0,
        ratingCount: providerProfile?.ratingCount || 0,
        monthlyEarnings,
      },
      'Provider stats retrieved'
    )
  );
});

export const getAdminStats = asyncHandler(async (req, res) => {
  const totalCustomers = await User.countDocuments({ role: 'customer' });
  const totalProviders = await User.countDocuments({ role: 'provider' });
  const totalAdmins = await User.countDocuments({ role: 'admin' });

  const totalBookings = await Booking.countDocuments();
  const completedBookings = await Booking.find({ paymentStatus: 'paid' });
  const totalPlatformRevenue = completedBookings.reduce((sum, b) => sum + b.totalPrice, 0);

  const totalServices = await Service.countDocuments({ isActive: true });
  const pendingProvidersCount = await ProviderProfile.countDocuments({ isApproved: false });

  const bookingStatusBreakdown = [
    { status: 'Pending', count: await Booking.countDocuments({ status: 'pending' }) },
    { status: 'Confirmed', count: await Booking.countDocuments({ status: 'confirmed' }) },
    { status: 'Completed', count: await Booking.countDocuments({ status: 'completed' }) },
    { status: 'Cancelled', count: await Booking.countDocuments({ status: 'cancelled' }) },
  ];

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        totalCustomers,
        totalProviders,
        totalAdmins,
        totalBookings,
        totalServices,
        totalPlatformRevenue,
        pendingProvidersCount,
        bookingStatusBreakdown,
      },
      'Admin analytics stats retrieved'
    )
  );
});

export const getAdminProviders = asyncHandler(async (req, res) => {
  const [providers, serviceCounts] = await Promise.all([
    ProviderProfile.find()
      .populate('user', 'name email phone avatar isActive createdAt')
      .populate('category', 'name slug')
      .populate('categories.category', 'name slug')
      .sort({ createdAt: -1 })
      .lean(),
    Service.aggregate([
      { $match: { isActive: { $ne: false } } },
      { $group: { _id: '$provider', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(serviceCounts.map((s) => [String(s._id), s.count]));
  const enriched = providers.map((p) => {
    const catNames = [];
    if (p.category?.name) catNames.push(p.category.name);
    if (Array.isArray(p.categories)) {
      for (const item of p.categories) {
        if (item?.category?.name && !catNames.includes(item.category.name)) {
          catNames.push(item.category.name);
        }
      }
    }
    return {
      ...p,
      categoryNames: catNames,
      serviceCount: countMap.get(String(p.user?._id || p.user)) || 0,
    };
  });

  return res.status(200).json(new ApiResponse(200, enriched, 'Admin providers list retrieved'));
});

export const approveOrSuspendProvider = asyncHandler(async (req, res) => {
  const { providerProfileId } = req.params;
  const { isApproved, isActive } = req.body;

  const profile = await ProviderProfile.findById(providerProfileId);
  if (!profile) {
    throw new ApiError(404, 'Provider profile not found');
  }

  if (isApproved !== undefined) {
    profile.isApproved = Boolean(isApproved);
    profile.status = profile.isApproved ? 'approved' : 'pending';
    await profile.save();

    if (profile.isApproved && isDemoEnvironment()) {
      try {
        await ensureMinimumStaffForProvider(profile.user);
      } catch (topupErr) {
        console.warn('Staff top-up warning on approval:', topupErr.message);
      }
    }
  }

  if (isActive !== undefined) {
    await User.findByIdAndUpdate(profile.user, { isActive });
  }

  return res.status(200).json(new ApiResponse(200, profile, 'Provider approval/status updated'));
});

export const getSystemSettings = asyncHandler(async (req, res) => {
  let autoApproveSetting = await SystemSetting.findOne({ key: 'autoApproveProviders' });
  if (!autoApproveSetting) {
    autoApproveSetting = await SystemSetting.create({
      key: 'autoApproveProviders',
      value: false,
      description: 'Automatically approve newly registered or upgraded providers',
    });
  }
  return res.status(200).json(
    new ApiResponse(200, { autoApproveProviders: autoApproveSetting.value }, 'System settings retrieved')
  );
});

export const updateSystemSettings = asyncHandler(async (req, res) => {
  const { autoApproveProviders } = req.body;
  if (autoApproveProviders !== undefined) {
    await SystemSetting.findOneAndUpdate(
      { key: 'autoApproveProviders' },
      { value: Boolean(autoApproveProviders) },
      { upsert: true, new: true }
    );
  }
  return res.status(200).json(new ApiResponse(200, { autoApproveProviders }, 'System settings updated successfully'));
});

