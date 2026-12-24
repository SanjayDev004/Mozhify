import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * Connects to MongoDB using the configured MONGODB_URI.
 */
export const connectDB = async () => {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  mongoose.set('strictQuery', true);

  const connection = await mongoose.connect(env.mongodbUri);
  console.log(`MongoDB connected: ${connection.connection.host}`);
  return connection;
};

/**
 * Closes the active Mongoose connection gracefully.
 */
export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
