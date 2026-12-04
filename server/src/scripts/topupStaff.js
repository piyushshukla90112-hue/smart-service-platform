import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { topUpAllProvidersStaff } from '../services/staffTopupService.js';
import { STAFF_MIN } from '../config/constants.js';

dotenv.config();

const run = async () => {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/smart_service_db';
  await mongoose.connect(uri);
  console.log(`Connected to MongoDB. Ensuring STAFF_MIN=${STAFF_MIN} for every provider...`);

  const result = await topUpAllProvidersStaff({ minCount: STAFF_MIN, allowOutsideDemo: true });
  console.log(`Processed ${result.providersProcessed} providers; created ${result.totalCreated} new staff members.`);
  console.table(result.details);

  await mongoose.disconnect();
};

run().catch((err) => {
  console.error('Staff top-up failed:', err);
  process.exit(1);
});
