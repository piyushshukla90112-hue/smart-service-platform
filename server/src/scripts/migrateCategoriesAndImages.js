import dotenv from 'dotenv';
dotenv.config();

import { connectDB, closeDB } from '../config/db.js';
import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';

// Category-based fallback high-res stock image libraries
const CATEGORY_IMAGES = {
  'salon-wellness': [
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&q=80&w=800',
  ],
  'plumbing-repairs': [
    'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1507652313519-d4e9174996dd?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800',
  ],
  'home-cleaning': [
    'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=800',
  ],
  'electrical-wiring': [
    'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?auto=format&fit=crop&q=80&w=800',
  ],
  'tutoring-coaching': [
    'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&q=80&w=800',
  ],
  'appliance-repair': [
    'https://images.unsplash.com/photo-1584269600464-37b1b58a9fe7?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&q=80&w=800',
  ],
  'automotive-carcare': [
    'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1507136566006-cfc505b114fc?auto=format&fit=crop&q=80&w=800',
  ],
  'gardening-landscaping': [
    'https://images.unsplash.com/photo-1558904541-efa843a96f01?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1592417817098-8f3d6eb23659?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&q=80&w=800',
  ],
  'event-services': [
    'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&q=80&w=800',
  ],
  'pet-care': [
    'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=800',
  ],
};

const runMigration = async () => {
  const isApply = process.argv.includes('--apply');
  console.log(`\n======================================================`);
  console.log(`🚀 DATA MIGRATION SCRIPT (${isApply ? 'APPLY MODE' : 'DRY-RUN MODE'})`);
  console.log(`======================================================\n`);

  try {
    await connectDB();

    const report = {
      servicesInspected: 0,
      servicesWithAddedImages: 0,
      bookingsInspected: 0,
      bookingsBackfilled: 0,
      orphanedServicesFixed: 0,
    };

    // 1. Backfill Bookings Category Snapshot Fields
    const bookings = await Booking.find({});
    report.bookingsInspected = bookings.length;

    for (const b of bookings) {
      if (!b.categoryId || !b.categoryName) {
        const srv = await Service.findById(b.service).populate('category');
        if (srv && srv.category) {
          const catId = srv.category._id || srv.category;
          const catName = srv.category.name || 'General';
          report.bookingsBackfilled++;
          console.log(`[BOOKING FIX] #${b.bookingNumber} -> set categoryId=${catId}, categoryName="${catName}"`);

          if (isApply) {
            b.categoryId = catId;
            b.categoryName = catName;
            await b.save();
          }
        }
      }
    }

    // 2. Backfill Services Multi-Images & Gallery
    const services = await Service.find({}).populate('category provider');
    report.servicesInspected = services.length;

    for (const srv of services) {
      let updatedNeeded = false;
      const catSlug = srv.category?.slug || 'salon-wellness';
      const defaultPool = CATEGORY_IMAGES[catSlug] || CATEGORY_IMAGES['salon-wellness'];

      // Ensure images array has at least 4 distinct images
      const existingImages = [...(srv.images || [])];
      if (existingImages.length < 4) {
        for (const imgUrl of defaultPool) {
          if (!existingImages.includes(imgUrl) && existingImages.length < 4) {
            existingImages.push(imgUrl);
          }
        }
        updatedNeeded = true;
      }

      // Ensure gallery array is populated
      let gallery = srv.gallery || [];
      if (gallery.length === 0) {
        gallery = existingImages.map((url, idx) => ({
          url,
          caption: `${srv.title} - Showcase Photo ${idx + 1}`,
        }));
        updatedNeeded = true;
      }

      // Ensure beforeAfter is populated
      let beforeAfter = srv.beforeAfter || {};
      if (!beforeAfter.beforeUrl || !beforeAfter.afterUrl) {
        beforeAfter = {
          beforeUrl: existingImages[1] || existingImages[0],
          afterUrl: existingImages[0],
          description: `Before & after results for ${srv.title}`,
        };
        updatedNeeded = true;
      }

      if (updatedNeeded) {
        report.servicesWithAddedImages++;
        console.log(`[SERVICE FIX] "${srv.title}" -> Expanding images from ${srv.images?.length || 0} to ${existingImages.length}, populating gallery & beforeAfter.`);

        if (isApply) {
          srv.images = existingImages;
          srv.gallery = gallery;
          srv.beforeAfter = beforeAfter;
          await srv.save();
        }
      }
    }

    console.log(`\n------------------------------------------------------`);
    console.log(`📊 MIGRATION DRY-RUN SUMMARY REPORT:`);
    console.log(`------------------------------------------------------`);
    console.log(`Total Bookings Inspected:    ${report.bookingsInspected}`);
    console.log(`Bookings Needing Snapshot:   ${report.bookingsBackfilled}`);
    console.log(`Total Services Inspected:    ${report.servicesInspected}`);
    console.log(`Services Image Upgrades:     ${report.servicesWithAddedImages}`);
    console.log(`Orphaned Refs Fixed:         ${report.orphanedServicesFixed}`);
    console.log(`------------------------------------------------------`);

    if (!isApply) {
      console.log(`\n💡 To execute and commit these changes, run:\n   node src/scripts/migrateCategoriesAndImages.js --apply\n`);
    } else {
      console.log(`\n✅ MIGRATION SUCCESSFULLY APPLIED TO MONGODB!\n`);
    }

    await closeDB();
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
};

runMigration();
