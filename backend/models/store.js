const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { getStorageMode } = require('../config/db');

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'abi-games-data')
  : path.join(__dirname, '..', '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

const DEFAULT_STATS = () => ({
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  xWins: 0,
  oWins: 0,
  hardAiWins: 0,
  currentStreak: 0,
  bestStreak: 0,
  points: 0
});

// --- Mongoose Models (used when MongoDB is active) ---

const statsSchema = new mongoose.Schema(
  {
    gamesPlayed: { type: Number, default: 0 },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    draws: { type: Number, default: 0 },
    xWins: { type: Number, default: 0 },
    oWins: { type: Number, default: 0 },
    hardAiWins: { type: Number, default: 0 },
    currentStreak: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    points: { type: Number, default: 0 }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    usernameLower: { type: String, required: true, unique: true, lowercase: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    stats: { type: statsSchema, default: DEFAULT_STATS }
  },
  { timestamps: true }
);

const matchSchema = new mongoose.Schema(
  {
    userId: { type: String, default: null, index: true },
    username: { type: String, default: 'Guest' },
    mode: { type: String, enum: ['pvp', 'ai'], required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard', null], default: null },
    playerSymbol: { type: String, enum: ['X', 'O'], default: 'X' },
    opponentName: { type: String, default: 'Player O' },
    winner: { type: String, enum: ['X', 'O', 'DRAW'], required: true },
    winningLine: { type: [Number], default: [] },
    board: { type: [String], required: true },
    movesCount: { type: Number, required: true },
    durationMs: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
const MatchModel = mongoose.models.Match || mongoose.model('Match', matchSchema);

// --- JSON File Store (fallback when MongoDB is not configured) ---

let writeQueue = Promise.resolve();

async function ensureJsonStore() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    const initial = { users: [], matches: [] };
    await fs.writeFile(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

async function readJsonStore() {
  await ensureJsonStore();
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : []
    };
  } catch {
    return { users: [], matches: [] };
  }
}

function writeJsonStore(updater) {
  writeQueue = writeQueue.then(async () => {
    const data = await readJsonStore();
    const updated = await updater(data);
    const tmpFile = `${DATA_FILE}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(updated, null, 2), 'utf8');
    await fs.rename(tmpFile, DATA_FILE);
    return updated;
  });
  return writeQueue;
}

// --- Shared Helpers ---

function sanitizeUser(user) {
  if (!user) return null;
  const stats = { ...DEFAULT_STATS(), ...(user.stats && typeof user.stats.toObject === 'function' ? user.stats.toObject() : user.stats) };
  return {
    id: String(user._id || user.id),
    username: user.username,
    email: user.email,
    stats,
    createdAt: user.createdAt
  };
}

function sanitizeMatch(match) {
  return {
    id: String(match._id || match.id),
    userId: match.userId || null,
    username: match.username || 'Guest',
    mode: match.mode,
    difficulty: match.difficulty || null,
    playerSymbol: match.playerSymbol || 'X',
    opponentName: match.opponentName || 'Player O',
    winner: match.winner,
    winningLine: Array.isArray(match.winningLine) ? match.winningLine : [],
    board: Array.isArray(match.board) ? match.board : [],
    movesCount: match.movesCount,
    durationMs: match.durationMs || 0,
    createdAt: match.createdAt
  };
}

function applyMatchToStats(stats, match) {
  const next = { ...DEFAULT_STATS(), ...stats };
  next.gamesPlayed += 1;

  if (match.winner === 'X') next.xWins += 1;
  if (match.winner === 'O') next.oWins += 1;

  if (match.winner === 'DRAW') {
    next.draws += 1;
    next.points += 1;
    next.currentStreak = 0;
    return next;
  }

  const playerWon = match.winner === (match.playerSymbol || 'X');
  if (playerWon) {
    next.wins += 1;
    next.currentStreak += 1;
    if (next.currentStreak > next.bestStreak) {
      next.bestStreak = next.currentStreak;
    }
    if (match.mode === 'ai') {
      if (match.difficulty === 'hard') {
        next.hardAiWins += 1;
        next.points += 5;
      } else if (match.difficulty === 'medium') {
        next.points += 3;
      } else {
        next.points += 2;
      }
    } else {
      next.points += 2;
    }
  } else {
    next.losses += 1;
    next.currentStreak = 0;
  }

  return next;
}

// --- Repository API ---

async function findUserByIdentifier(identifier) {
  const normalized = String(identifier || '').trim().toLowerCase();
  if (!normalized) return null;

  if (getStorageMode() === 'mongodb') {
    return UserModel.findOne({
      $or: [{ usernameLower: normalized }, { email: normalized }]
    });
  }

  const db = await readJsonStore();
  return db.users.find(
    (u) => u.usernameLower === normalized || u.email.toLowerCase() === normalized
  ) || null;
}

async function checkUserExists(username, email) {
  const uLower = username.trim().toLowerCase();
  const eLower = email.trim().toLowerCase();

  if (getStorageMode() === 'mongodb') {
    const existing = await UserModel.findOne({
      $or: [{ usernameLower: uLower }, { email: eLower }]
    }).lean();
    if (!existing) return null;
    return existing.usernameLower === uLower ? 'username' : 'email';
  }

  const db = await readJsonStore();
  const existing = db.users.find(
    (u) => u.usernameLower === uLower || u.email.toLowerCase() === eLower
  );
  if (!existing) return null;
  return existing.usernameLower === uLower ? 'username' : 'email';
}

async function findUserById(id) {
  if (!id) return null;
  if (getStorageMode() === 'mongodb') {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return UserModel.findById(id);
  }
  const db = await readJsonStore();
  return db.users.find((u) => u.id === String(id)) || null;
}

async function createUser({ username, email, passwordHash }) {
  const cleanUsername = username.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (getStorageMode() === 'mongodb') {
    const doc = await UserModel.create({
      username: cleanUsername,
      usernameLower: cleanUsername.toLowerCase(),
      email: cleanEmail,
      passwordHash,
      stats: DEFAULT_STATS()
    });
    return sanitizeUser(doc);
  }

  const newUser = {
    id: crypto.randomUUID(),
    username: cleanUsername,
    usernameLower: cleanUsername.toLowerCase(),
    email: cleanEmail,
    passwordHash,
    stats: DEFAULT_STATS(),
    createdAt: new Date().toISOString()
  };

  await writeJsonStore((db) => {
    db.users.push(newUser);
    return db;
  });

  return sanitizeUser(newUser);
}

async function recordMatch(matchInput, userId = null) {
  if (getStorageMode() === 'mongodb') {
    let username = 'Guest';
    let updatedUser = null;

    if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      const userDoc = await UserModel.findById(userId);
      if (userDoc) {
        username = userDoc.username;
        userDoc.stats = applyMatchToStats(userDoc.stats ? userDoc.stats.toObject() : {}, matchInput);
        await userDoc.save();
        updatedUser = sanitizeUser(userDoc);
      }
    }

    const matchDoc = await MatchModel.create({
      ...matchInput,
      userId: updatedUser ? updatedUser.id : null,
      username
    });

    return {
      match: sanitizeMatch(matchDoc),
      user: updatedUser
    };
  }

  let savedMatch = null;
  let updatedUser = null;

  await writeJsonStore((db) => {
    let username = 'Guest';
    let resolvedUserId = null;

    if (userId) {
      const userIdx = db.users.findIndex((u) => u.id === String(userId));
      if (userIdx !== -1) {
        const user = db.users[userIdx];
        username = user.username;
        resolvedUserId = user.id;
        user.stats = applyMatchToStats(user.stats, matchInput);
        updatedUser = sanitizeUser(user);
      }
    }

    savedMatch = {
      id: crypto.randomUUID(),
      ...matchInput,
      userId: resolvedUserId,
      username,
      createdAt: new Date().toISOString()
    };

    db.matches.unshift(savedMatch);
    if (db.matches.length > 500) {
      db.matches = db.matches.slice(0, 500);
    }
    return db;
  });

  return {
    match: sanitizeMatch(savedMatch),
    user: updatedUser
  };
}

async function getMatches({ userId = null, limit = 25 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);

  if (getStorageMode() === 'mongodb') {
    const query = userId ? { userId: String(userId) } : {};
    const docs = await MatchModel.find(query)
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .lean();
    return docs.map(sanitizeMatch);
  }

  const db = await readJsonStore();
  const filtered = userId
    ? db.matches.filter((m) => m.userId === String(userId))
    : db.matches;

  return filtered
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, safeLimit)
    .map(sanitizeMatch);
}

async function getGlobalStats() {
  if (getStorageMode() === 'mongodb') {
    const [agg] = await MatchModel.aggregate([
      {
        $group: {
          _id: null,
          totalGames: { $sum: 1 },
          xWins: { $sum: { $cond: [{ $eq: ['$winner', 'X'] }, 1, 0] } },
          oWins: { $sum: { $cond: [{ $eq: ['$winner', 'O'] }, 1, 0] } },
          draws: { $sum: { $cond: [{ $eq: ['$winner', 'DRAW'] }, 1, 0] } }
        }
      }
    ]);
    const totalPlayers = await UserModel.countDocuments();
    return {
      totalGames: agg ? agg.totalGames : 0,
      xWins: agg ? agg.xWins : 0,
      oWins: agg ? agg.oWins : 0,
      draws: agg ? agg.draws : 0,
      totalPlayers
    };
  }

  const db = await readJsonStore();
  let xWins = 0;
  let oWins = 0;
  let draws = 0;
  for (const m of db.matches) {
    if (m.winner === 'X') xWins += 1;
    else if (m.winner === 'O') oWins += 1;
    else if (m.winner === 'DRAW') draws += 1;
  }

  return {
    totalGames: db.matches.length,
    xWins,
    oWins,
    draws,
    totalPlayers: db.users.length
  };
}

async function getLeaderboard(limit = 20) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);

  if (getStorageMode() === 'mongodb') {
    const users = await UserModel.find({})
      .sort({ 'stats.points': -1, 'stats.wins': -1, 'stats.bestStreak': -1, createdAt: 1 })
      .limit(safeLimit)
      .lean();
    return users.map(formatLeaderboardEntry);
  }

  const db = await readJsonStore();
  return db.users
    .slice()
    .sort((a, b) => {
      const sa = a.stats || DEFAULT_STATS();
      const sb = b.stats || DEFAULT_STATS();
      if (sb.points !== sa.points) return sb.points - sa.points;
      if (sb.wins !== sa.wins) return sb.wins - sa.wins;
      if (sb.bestStreak !== sa.bestStreak) return sb.bestStreak - sa.bestStreak;
      return new Date(a.createdAt) - new Date(b.createdAt);
    })
    .slice(0, safeLimit)
    .map(formatLeaderboardEntry);
}

function formatLeaderboardEntry(user, index) {
  const clean = sanitizeUser(user);
  const s = clean.stats;
  const winRate = s.gamesPlayed > 0 ? Math.round((s.wins / s.gamesPlayed) * 100) : 0;
  return {
    rank: index + 1,
    id: clean.id,
    username: clean.username,
    points: s.points,
    wins: s.wins,
    losses: s.losses,
    draws: s.draws,
    gamesPlayed: s.gamesPlayed,
    hardAiWins: s.hardAiWins,
    bestStreak: s.bestStreak,
    winRate
  };
}

async function clearUserMatches(userId) {
  if (!userId) return 0;

  if (getStorageMode() === 'mongodb') {
    const res = await MatchModel.deleteMany({ userId: String(userId) });
    return res.deletedCount || 0;
  }

  let deletedCount = 0;
  await writeJsonStore((db) => {
    const before = db.matches.length;
    db.matches = db.matches.filter((m) => m.userId !== String(userId));
    deletedCount = before - db.matches.length;
    return db;
  });
  return deletedCount;
}

module.exports = {
  sanitizeUser,
  findUserByIdentifier,
  checkUserExists,
  findUserById,
  createUser,
  recordMatch,
  getMatches,
  getGlobalStats,
  getLeaderboard,
  clearUserMatches
};
