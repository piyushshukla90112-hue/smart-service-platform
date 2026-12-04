import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';
import { ProviderProfile } from '../models/ProviderProfile.js';

export const getRecommendedServices = async (userId = null, limit = 6) => {
  try {
    let rawServices = [];

    if (userId) {
      // Find past user bookings
      const userBookings = await Booking.find({ customer: userId })
        .populate('service', 'category')
        .limit(10);

      if (userBookings.length > 0) {
        // Extract categories booked by user
        const categoryIds = [
          ...new Set(userBookings.map((b) => b.service?.category?.toString()).filter(Boolean)),
        ];

        if (categoryIds.length > 0) {
          const personalizedServices = await Service.find({
            category: { $in: categoryIds },
            isActive: true,
          })
            .populate('category', 'name icon slug')
            .populate('provider', 'name avatar')
            .sort({ ratingAverage: -1 })
            .limit(limit);

          if (personalizedServices.length >= 3) {
            rawServices = personalizedServices;
          }
        }
      }
    }

    if (rawServices.length === 0) {
      // Default top-rated services
      rawServices = await Service.find({ isActive: true })
        .populate('category', 'name icon slug')
        .populate('provider', 'name avatar')
        .sort({ ratingAverage: -1, ratingCount: -1 })
        .limit(limit);
    }

    // Attach providerProfile with profileImage to each service
    const populated = await Promise.all(
      rawServices.map(async (srv) => {
        const srvObj = srv.toObject ? srv.toObject() : { ...srv };
        if (srv.provider?._id) {
          const profile = await ProviderProfile.findOne({ user: srv.provider._id }).select(
            'businessName profileImage ratingAverage ratingCount city categories'
          );
          srvObj.providerProfile = profile;
          if (profile?.profileImage) {
            srvObj.providerAvatar = profile.profileImage;
            if (srvObj.provider) {
              srvObj.provider.avatar = profile.profileImage;
            }
          }
        }
        return srvObj;
      })
    );

    return populated;
  } catch (error) {
    console.error('Error fetching recommendations:', error);
    return await Service.find({ isActive: true }).limit(limit);
  }
};
