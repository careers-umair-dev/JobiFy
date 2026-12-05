const mongoose = require("mongoose");
const { ensureDefaultJobs } = require("../scripts/seedDemoJobs");

// Cache the connection so serverless invocations (Vercel) reuse it
// instead of opening a new MongoDB connection on every request.
let cached = global._mongooseCache;
if (!cached) {
  cached = global._mongooseCache = { conn: null, promise: null };
}

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    return null;
  }
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(process.env.MONGO_URI)
      .then(async (m) => {
        console.log("MongoDB Connected");
        if (!global._defaultJobsSeeded) {
          try {
            await ensureDefaultJobs();
            global._defaultJobsSeeded = true;
          } catch (error) {
            console.error("Default job bootstrap failed:", error.message);
          }
        }
        return m;
      })
      .catch((err) => {
        cached.promise = null; // allow retry on next request
        throw err;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
};

module.exports = connectDB;
