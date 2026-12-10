require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const { connectDB, getStorageMode } = require('./config/db');
const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/game');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3000;
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

app.use(cors());
app.use(express.json({ limit: '64kb' }));

let readyPromise = null;
function ensureReady() {
  if (!readyPromise) {
    readyPromise = connectDB();
  }
  return readyPromise;
}

app.use('/api', async (_req, _res, next) => {
  try {
    await ensureReady();
    next();
  } catch (err) {
    next(err);
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    storage: getStorageMode(),
    timestamp: new Date().toISOString()
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/game', gameRoutes);

app.use(express.static(FRONTEND_DIR));

app.get('*', (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

async function startServer() {
  await ensureReady();
  app.listen(PORT, () => {
    console.log(`[Server] Abi Games running at http://localhost:${PORT} (storage: ${getStorageMode()})`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Server] Fatal startup error:', err);
    process.exit(1);
  });
}

module.exports = {
  app,
  ensureReady
};
