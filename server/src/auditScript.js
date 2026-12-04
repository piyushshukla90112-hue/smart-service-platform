import dotenv from 'dotenv';
dotenv.config();

import { connectDB, closeDB } from './config/db.js';
import { Category } from './models/Category.js';
import { Service } from './models/Service.js';
import { Booking } from './models/Booking.js';
import { User } from './models/User.js';
import { Availability } from './models/Availability.js';

const runAudit = async () => {
  try {
    await connectDB();

    console.log('=== PART 1 AUDIT REPORT DATA ===\n');

    // 1. MongoDB Categories
    const mongoCategories = await Category.find({}).sort({ createdAt: 1 });
    console.log(`1. MONGODB CATEGORIES COUNT: ${mongoCategories.length}`);
    mongoCategories.forEach((c) => {
      console.log(` - ID: ${c._id} | Name: "${c.name}" | Slug: "${c.slug}" | Icon: ${c.icon}`);
    });

    console.log('\n2. CATEGORY -> SERVICES -> PROVIDERS -> BOOKINGS AUDIT TABLE:');
    console.log('-----------------------------------------------------------------------------------------');
    console.log('Category Name | Slug | Services Count | Services with Valid Provider | Services with Valid Category | Bookings Count');
    console.log('-----------------------------------------------------------------------------------------');

    for (const cat of mongoCategories) {
      const services = await Service.find({ category: cat._id });
      let validProvidersCount = 0;
      let validCategoriesCount = 0;
      let bookingsCount = 0;

      for (const srv of services) {
        if (srv.provider) {
          const pUser = await User.findById(srv.provider);
          if (pUser) validProvidersCount++;
        }
        if (srv.category) {
          const cDoc = await Category.findById(srv.category);
          if (cDoc) validCategoriesCount++;
        }
        const bCount = await Booking.countDocuments({ service: srv._id });
        bookingsCount += bCount;
      }

      console.log(`${cat.name} | ${cat.slug} | ${services.length} | ${validProvidersCount} / ${services.length} | ${validCategoriesCount} / ${services.length} | ${bookingsCount}`);
    }

    console.log('\n3. CHECK PROVIDERS AND AVAILABILITY FOR ALL SERVICES');
    const allServices = await Service.find({}).populate('provider category');
    for (const srv of allServices) {
      if (!srv.provider) {
        console.log(`⚠️ Service "${srv.title}" (${srv._id}) has NO provider!`);
      } else {
        const avail = await Availability.findOne({ provider: srv.provider._id });
        if (!avail) {
          console.log(`⚠️ Provider ${srv.provider.name} (${srv.provider._id}) for service "${srv.title}" has NO Availability document!`);
        }
      }
    }

    const allBookings = await Booking.find({}).populate('service provider customer');
    console.log(`\nTOTAL BOOKINGS IN MONGODB: ${allBookings.length}`);
    allBookings.forEach((b) => {
      console.log(` - Booking #${b.bookingNumber} | Service: "${b.service?.title}" | Category: ${b.service?.category} | Provider: ${b.provider?.name}`);
    });

    await closeDB();
    process.exit(0);
  } catch (err) {
    console.error('Audit script failed:', err);
    process.exit(1);
  }
};

runAudit();
