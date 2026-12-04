import mongoose from 'mongoose';

let memServer = null;

export const connectTestDB = async (dbName = 'smart_service_jest_suite') => {
  const uri = process.env.MONGODB_URI_TEST || `mongodb://127.0.0.1:27017/${dbName}`;
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
  } catch {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memServer = await MongoMemoryServer.create();
    await mongoose.connect(memServer.getUri());
  }
};

export const disconnectTestDB = async () => {
  await mongoose.disconnect();
  if (memServer) {
    await memServer.stop();
    memServer = null;
  }
};
