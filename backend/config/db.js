const mongoose = require('mongoose');

let activeMode = 'json';

/**
 * Connects to MongoDB when MONGO_URI is configured; otherwise falls back to
 * local JSON file storage so the app runs out of the box without a database.
 */
async function connectDB() {
  const mongoUri = (process.env.MONGO_URI || '').trim();

  if (!mongoUri) {
    activeMode = 'json';
    console.log('[DB] MONGO_URI not set. Using local JSON storage (data/db.json).');
    return activeMode;
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 8000
    });
    activeMode = 'mongodb';
    console.log('[DB] Connected to MongoDB.');
  } catch (err) {
    activeMode = 'json';
    console.warn(`[DB] MongoDB connection failed (${err.message}). Falling back to local JSON storage.`);
  }

  return activeMode;
}

function getStorageMode() {
  return activeMode;
}

module.exports = {
  connectDB,
  getStorageMode
};
