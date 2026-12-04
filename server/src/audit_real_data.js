import dotenv from 'dotenv';
dotenv.config();

import { connectDB, closeDB } from './config/db.js';
import { Booking } from './models/Booking.js';
import { User } from './models/User.js';
import { Category } from './models/Category.js';

const run = async () => {
  try {
    await connectDB();
    console.log('--- DIRECT MONGODB AUDIT OF BOOKINGS ---');
    const bookings = await Booking.find({})
      .populate('customer', 'name email role')
      .populate('provider', 'name email role')
      .populate('service', 'title price category')
      .populate('categoryId', 'name slug')
      .sort({ createdAt: -1 });

    console.log(`Total Bookings in MongoDB: ${bookings.length}`);
    console.table(bookings.map(b => ({
      bookingNumber: b.bookingNumber,
      customer: b.customer?.name || 'N/A',
      provider: b.provider?.name || 'N/A',
      service: b.service?.title || 'N/A',
      category: b.categoryId?.name || b.categoryName || 'N/A',
      price: b.totalPrice,
      currency: b.currency,
      status: b.status,
      paymentStatus: b.paymentStatus,
      date: `${b.date} ${b.startTime}`,
      createdAt: b.createdAt.toISOString()
    })));

    console.log('\n--- CATEGORY BREAKDOWN IN DB ---');
    const categories = await Category.find({});
    for (const cat of categories) {
      const catBookings = await Booking.find({ categoryId: cat._id });
      const totalAll = catBookings.reduce((sum, b) => sum + (b.totalPrice || 0), 0);
      const confirmedCompleted = catBookings
        .filter(b => ['confirmed', 'completed'].includes(b.status))
        .reduce((sum, b) => sum + (b.totalPrice || 0), 0);
      console.log(`Category: ${cat.name} (${cat.slug}) -> ID: ${cat._id}`);
      console.log(`  Count: ${catBookings.length}, Total All: ₹${totalAll}, Confirmed+Completed: ₹${confirmedCompleted}`);
      catBookings.forEach(b => {
        console.log(`   - Booking #${b.bookingNumber}: Status=${b.status}, Price=₹${b.totalPrice}, Customer=${b.customer}, Date=${b.date}`);
      });
    }

    console.log('\n--- FIND USER VIVEK ---');
    const vivek = await User.findOne({ name: /vivek/i });
    console.log('Vivek user doc:', vivek);
    if (vivek) {
      const vivekBookings = await Booking.find({ customer: vivek._id });
      console.log(`Vivek bookings count: ${vivekBookings.length}`);
      console.log(vivekBookings);
    }

    await closeDB();
  } catch (err) {
    console.error('Error during audit:', err);
    process.exit(1);
  }
};

run();
