import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';

dotenv.config();

const shouldApply = process.argv.includes('--apply');

const run = async () => {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/smart_service_db';
  await mongoose.connect(uri);
  console.log(`Connected to MongoDB (${shouldApply ? 'APPLY' : 'DRY-RUN'})`);

  const [, services, profiles, bookings] = await Promise.all([
    Category.countDocuments(),
    Service.find({ isActive: { $ne: false } }).populate('category', 'name slug').lean(),
    ProviderProfile.find().lean(),
    Booking.find().populate('service', 'title provider categoryName').lean(),
  ]);

  const actions = [];

  // 1. Sync ProviderProfile status with isApproved & ensure active
  for (const prof of profiles) {
    const expectedStatus = prof.isApproved ? 'approved' : 'pending';
    if (prof.status !== expectedStatus) {
      actions.push({
        type: 'SYNC_PROFILE_STATUS',
        profileId: String(prof._id),
        businessName: prof.businessName,
        from: prof.status,
        to: expectedStatus,
      });
      if (shouldApply) {
        await ProviderProfile.updateOne({ _id: prof._id }, { $set: { status: expectedStatus } });
      }
    }
  }

  // 2. Ensure every service owner has role 'provider', active user, and profile linked to the service category
  for (const srv of services) {
    if (!srv.provider) continue;
    const owner = await User.findById(srv.provider);
    if (!owner) continue;

    if (owner.role !== 'provider' || owner.isActive === false) {
      actions.push({
        type: 'ACTIVATE_PROVIDER_USER',
        userId: String(owner._id),
        email: owner.email,
      });
      if (shouldApply) {
        owner.role = 'provider';
        owner.isActive = true;
        await owner.save({ validateBeforeSave: false });
      }
    }

    let prof = await ProviderProfile.findOne({ user: owner._id });
    if (!prof) {
      actions.push({
        type: 'CREATE_MISSING_PROFILE',
        userId: String(owner._id),
        email: owner.email,
        categoryId: srv.category?._id ? String(srv.category._id) : null,
      });
      if (shouldApply) {
        await ProviderProfile.create({
          user: owner._id,
          businessName: owner.name || owner.email,
          category: srv.category?._id,
          categories: srv.category?._id ? [{ category: srv.category._id, images: srv.images || [] }] : [],
          city: srv.city || 'Mumbai',
          isApproved: true,
          status: 'approved',
          isActive: true,
        });
      }
    } else if (srv.category?._id) {
      const catIdStr = String(srv.category._id);
      const hasPrimary = prof.category && String(prof.category) === catIdStr;
      const hasInList = Array.isArray(prof.categories) && prof.categories.some((c) => String(c.category) === catIdStr);
      if (!hasPrimary && !hasInList) {
        actions.push({
          type: 'LINK_SERVICE_CATEGORY_TO_PROFILE',
          profileId: String(prof._id),
          businessName: prof.businessName,
          categoryName: srv.category.name,
        });
        if (shouldApply) {
          await ProviderProfile.updateOne(
            { _id: prof._id },
            { $push: { categories: { category: srv.category._id, images: srv.images || [] } } }
          );
        }
      }
    }
  }

  // 3. Ensure every Booking.provider matches Booking.service.provider
  for (const b of bookings) {
    if (b.service?.provider && String(b.provider) !== String(b.service.provider)) {
      actions.push({
        type: 'REPAIR_BOOKING_PROVIDER',
        bookingNumber: b.bookingNumber,
        bookingId: String(b._id),
        fromProvider: String(b.provider),
        toProvider: String(b.service.provider),
      });
      if (shouldApply) {
        await Booking.updateOne({ _id: b._id }, { $set: { provider: b.service.provider } });
      }
    }
  }

  console.log(`Found ${actions.length} planned actions:`);
  if (actions.length > 0) console.table(actions);
  else console.log('All providers, services, categories, and booking chains are in sync.');

  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
