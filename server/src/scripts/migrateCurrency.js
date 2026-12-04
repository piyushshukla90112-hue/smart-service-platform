import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(process.cwd(), '.env') });

import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';
import { Payment } from '../models/Payment.js';
import { User } from '../models/User.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/smart_service_db';

const migrateToINR = async () => {
  try {
    console.log(`📡 Connecting to MongoDB at: ${MONGODB_URI}`);
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB.');

    console.log('🔄 Tagging all Service records with INR...');
    const serviceRes = await Service.updateMany(
      {},
      { $set: { currency: 'INR', currencySymbol: '₹', country: 'India' } }
    );
    console.log(`   Updated ${serviceRes.modifiedCount} services.`);

    console.log('🔄 Tagging all Booking records with INR...');
    const bookingRes = await Booking.updateMany(
      {},
      { $set: { currency: 'INR', currencySymbol: '₹' } }
    );
    console.log(`   Updated ${bookingRes.modifiedCount} bookings.`);

    console.log('🔄 Tagging all Payment records with INR...');
    const paymentRes = await Payment.updateMany(
      {},
      { $set: { currency: 'INR', currencySymbol: '₹' } }
    );
    console.log(`   Updated ${paymentRes.modifiedCount} payments.`);

    console.log('🔄 Tagging all User records with INR...');
    const userRes = await User.updateMany(
      {},
      { $set: { currency: 'INR', currencySymbol: '₹', country: 'India' } }
    );
    console.log(`   Updated ${userRes.modifiedCount} users.`);

    console.log('🎉 Currency Migration Completed Successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
};

migrateToINR();
