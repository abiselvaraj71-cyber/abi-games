const mongoose = require('mongoose');

let activeMode = 'json';
let connectPromise = null;

/**
 * Connects to MongoDB when MONGO_URI is configured (cached across serverless
 * invocations); otherwise falls back to local JSON storage.
 */
async function connectDB() {
  const mongoUri = (process.env.MONGO_URI || '').trim();

  if (!mongoUri) {
    activeMode = 'json';
    console.log('[DB] MONGO_URI not set. Using local JSON storage.');
    return activeMode;
  }

  if (mongoose.connection.readyState === 1) {
    activeMode = 'mongodb';
    return activeMode;
  }

  if (!connectPromise) {
    connectPromise = mongoose
      .connect(mongoUri, {
        serverSelectionTimeoutMS: 8000
      })
      .then(() => {
        activeMode = 'mongodb';
        console.log('[DB] Connected to MongoDB.');
        return activeMode;
      })
      .catch((err) => {
        connectPromise = null;
        activeMode = 'json';
        console.warn(`[DB] MongoDB connection failed (${err.message}). Falling back to local JSON storage.`);
        return activeMode;
      });
  }

  return connectPromise;
}

function getStorageMode() {
  return activeMode;
}

module.exports = {
  connectDB,
  getStorageMode
};
