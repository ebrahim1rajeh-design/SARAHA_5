import mongoose from "mongoose";

/**
 * Connects to MongoDB using the configured MONGO_URI.
 */
export const connectDB = async () => {
  const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/saraha_5";
  await mongoose.connect(uri);
  console.log(`Connected to MongoDB: ${mongoose.connection.name}`);
};
